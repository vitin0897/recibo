-- V2 de estudo: os orçamentos podem ser lidos, salvos e excluídos sem login.
-- Na V3, remover as políticas/grants de anon antes de usar dados reais.

create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 160),
  cliente_nome text check (char_length(cliente_nome) <= 160),
  cliente_documento text check (char_length(cliente_documento) <= 18),
  obra_endereco text check (char_length(obra_endereco) <= 300),
  data_emissao date not null default current_date,
  validade date check (validade is null or validade >= data_emissao),
  prazo_execucao text check (char_length(prazo_execucao) <= 160),
  condicoes_pagamento text check (char_length(condicoes_pagamento) <= 1000),
  observacoes text check (char_length(observacoes) <= 2000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.orcamento_itens (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.orcamentos(id) on delete cascade,
  ordem integer not null check (ordem between 1 and 100),
  categoria text not null check (categoria in ('servico', 'material', 'mao_de_obra')),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 300),
  unidade text not null check (char_length(btrim(unidade)) between 1 and 20),
  quantidade numeric(12,3) not null check (quantidade > 0),
  valor_unitario numeric(14,2) not null check (valor_unitario >= 0),
  unique (orcamento_id, ordem)
);

create index orcamento_itens_orcamento_id_idx on public.orcamento_itens(orcamento_id);

alter table public.orcamentos enable row level security;
alter table public.orcamento_itens enable row level security;

revoke all on public.orcamentos, public.orcamento_itens from anon, authenticated;
grant select, delete on public.orcamentos to anon;
grant select on public.orcamento_itens to anon;

create policy "Leitura publica de orcamentos"
  on public.orcamentos for select to anon using (true);
create policy "Exclusao publica de orcamentos"
  on public.orcamentos for delete to anon using (true);
create policy "Leitura publica de itens"
  on public.orcamento_itens for select to anon using (true);

-- Uma chamada RPC salva o cabeçalho e substitui os itens na mesma transação.
create function public.salvar_orcamento(p_orcamento jsonb, p_itens jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_titulo text;
  v_emissao date;
  v_validade date;
  v_item jsonb;
begin
  if jsonb_typeof(p_orcamento) is distinct from 'object'
    or jsonb_typeof(p_itens) is distinct from 'array'
    or jsonb_array_length(p_itens) not between 1 and 100 then
    raise exception 'Orcamento e itens invalidos';
  end if;

  v_titulo := btrim(coalesce(p_orcamento->>'titulo', ''));
  if char_length(v_titulo) not between 1 and 160 then
    raise exception 'Titulo invalido';
  end if;

  v_emissao := (p_orcamento->>'data_emissao')::date;
  v_validade := nullif(p_orcamento->>'validade', '')::date;
  if v_emissao is null or (v_validade is not null and v_validade < v_emissao) then
    raise exception 'Datas invalidas';
  end if;

  for v_item in select value from jsonb_array_elements(p_itens) loop
    if char_length(btrim(coalesce(v_item->>'descricao', ''))) not between 1 and 300
      or char_length(btrim(coalesce(v_item->>'unidade', ''))) not between 1 and 20
      or (v_item->>'categoria') not in ('servico', 'material', 'mao_de_obra')
      or coalesce((v_item->>'quantidade')::numeric, 0) <= 0
      or coalesce((v_item->>'valor_unitario')::numeric, -1) < 0 then
      raise exception 'Item invalido';
    end if;
  end loop;

  v_id := nullif(p_orcamento->>'id', '')::uuid;
  if v_id is null then
    insert into public.orcamentos (
      titulo, cliente_nome, cliente_documento, obra_endereco, data_emissao,
      validade, prazo_execucao, condicoes_pagamento, observacoes
    ) values (
      v_titulo, p_orcamento->>'cliente_nome', p_orcamento->>'cliente_documento',
      p_orcamento->>'obra_endereco', v_emissao, v_validade,
      p_orcamento->>'prazo_execucao', p_orcamento->>'condicoes_pagamento',
      p_orcamento->>'observacoes'
    ) returning id into v_id;
  else
    update public.orcamentos set
      titulo = v_titulo,
      cliente_nome = p_orcamento->>'cliente_nome',
      cliente_documento = p_orcamento->>'cliente_documento',
      obra_endereco = p_orcamento->>'obra_endereco',
      data_emissao = v_emissao,
      validade = v_validade,
      prazo_execucao = p_orcamento->>'prazo_execucao',
      condicoes_pagamento = p_orcamento->>'condicoes_pagamento',
      observacoes = p_orcamento->>'observacoes',
      atualizado_em = now()
    where id = v_id;
    if not found then raise exception 'Orcamento nao encontrado'; end if;
    delete from public.orcamento_itens where orcamento_id = v_id;
  end if;

  insert into public.orcamento_itens (
    orcamento_id, ordem, categoria, descricao, unidade, quantidade, valor_unitario
  )
  select v_id, ordinality::integer, value->>'categoria', btrim(value->>'descricao'),
    btrim(value->>'unidade'), (value->>'quantidade')::numeric,
    (value->>'valor_unitario')::numeric
  from jsonb_array_elements(p_itens) with ordinality;

  return v_id;
end;
$$;

revoke all on function public.salvar_orcamento(jsonb, jsonb) from public;
grant execute on function public.salvar_orcamento(jsonb, jsonb) to anon;
