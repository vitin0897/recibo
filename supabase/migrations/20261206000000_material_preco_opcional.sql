-- Materiais podem ser cotados pelo cliente; serviços continuam com preço obrigatório.
alter table public.orcamento_itens
  alter column valor_unitario drop not null;

alter table public.orcamento_itens
  add constraint orcamento_itens_servico_com_preco
  check (categoria = 'material' or valor_unitario is not null);

create or replace function public.salvar_orcamento(p_orcamento jsonb, p_itens jsonb)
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
  v_categoria text;
  v_preco numeric;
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
    v_categoria := v_item->>'categoria';
    v_preco := nullif(v_item->>'valor_unitario', '')::numeric;
    if char_length(btrim(coalesce(v_item->>'descricao', ''))) not between 1 and 300
      or char_length(btrim(coalesce(v_item->>'unidade', ''))) not between 1 and 20
      or v_categoria is null or v_categoria not in ('servico', 'material', 'mao_de_obra')
      or coalesce((v_item->>'quantidade')::numeric, 0) <= 0 then
      raise exception 'Item invalido';
    end if;
    if (v_categoria = 'material' and v_preco < 0)
      or (v_categoria <> 'material' and coalesce(v_preco, 0) <= 0) then
      raise exception 'Preco invalido para o item';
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
    nullif(value->>'valor_unitario', '')::numeric
  from jsonb_array_elements(p_itens) with ordinality;

  return v_id;
end;
$$;
