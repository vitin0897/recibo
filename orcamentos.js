(() => {
  'use strict';

  const el = id => document.getElementById(id);
  const money = value => Number(value).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
  const lineTotal = item => Math.round(Number(item.quantidade) * Number(item.valor_unitario) * 100) / 100;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
  const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const dateText = iso => {
    if (!iso) return '';
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('pt-BR');
  };
  const numberText = number => `ORC-${String(number).padStart(6, '0')}`;

  let db = null;
  let records = [];
  let current = null;
  let receiptWasVisible = false;
  let itemSerial = 0;

  function showTab(area) {
    const budget = area === 'orcamentos';
    if (!el('p-novo').classList.contains('hidden')) receiptWasVisible = !el('preview').classList.contains('hidden');
    el('tab-recibos').setAttribute('aria-selected', String(!budget));
    el('tab-orcamentos').setAttribute('aria-selected', String(budget));
    el('p-novo').classList.toggle('hidden', budget);
    el('preview').classList.toggle('hidden', budget || !receiptWasVisible);
    el('orcamentos').classList.toggle('hidden', !budget);
    if (budget) loadList();
  }

  function showBudgetPage(page) {
    el('orc-lista').classList.toggle('hidden', page !== 'lista');
    el('orc-editor').classList.toggle('hidden', page !== 'editor');
    el('orc-visualizacao').classList.toggle('hidden', page !== 'visualizacao');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }

  function message(id, text) { el(id).textContent = text; }

  function addItem(item = {}) {
    if (el('orc-itens').children.length >= 100) {
      message('orc-editor-msg', 'O limite é de 100 itens por orçamento.');
      return;
    }
    const row = document.createElement('div');
    row.className = 'orc-item';
    const serial = ++itemSerial;
    row.innerHTML = `
      <div><label for="orc-categoria-${serial}">Tipo</label><select id="orc-categoria-${serial}" class="orc-categoria"><option value="servico">Serviço</option><option value="material">Material</option><option value="mao_de_obra">Mão de obra</option></select></div>
      <div class="orc-descricao"><label for="orc-descricao-${serial}">Descrição *</label><input id="orc-descricao-${serial}" class="orc-item-descricao" maxlength="300" required></div>
      <div><label for="orc-unidade-${serial}">Unidade *</label><input id="orc-unidade-${serial}" class="orc-unidade" maxlength="20" required></div>
      <div><label for="orc-quantidade-${serial}">Quantidade *</label><input id="orc-quantidade-${serial}" class="orc-quantidade" inputmode="decimal" required placeholder="1"></div>
      <div><label for="orc-preco-${serial}">Valor unitário *</label><input id="orc-preco-${serial}" class="orc-preco" inputmode="decimal" required placeholder="0,00"></div>
      <button type="button" class="btn orc-remover" aria-label="Remover item">Remover</button>`;
    row.querySelector('.orc-categoria').value = item.categoria || 'servico';
    row.querySelector('.orc-item-descricao').value = item.descricao || '';
    row.querySelector('.orc-unidade').value = item.unidade || 'un';
    row.querySelector('.orc-quantidade').value = item.quantidade == null ? '1' : String(item.quantidade).replace('.', ',');
    row.querySelector('.orc-preco').value = item.valor_unitario == null ? '' : Number(item.valor_unitario).toFixed(2).replace('.', ',');
    row.querySelector('.orc-remover').onclick = () => {
      row.remove();
      updateTotal();
    };
    row.addEventListener('input', updateTotal);
    el('orc-itens').append(row);
    updateTotal();
  }

  function itemRows() { return [...el('orc-itens').querySelectorAll('.orc-item')]; }

  function updateTotal() {
    let total = 0;
    for (const row of itemRows()) {
      const quantity = parseBR(row.querySelector('.orc-quantidade').value);
      const price = parseBR(row.querySelector('.orc-preco').value);
      if (Number.isFinite(quantity) && quantity > 0 && Number.isFinite(price) && price >= 0) total += lineTotal({quantidade: quantity, valor_unitario: price});
    }
    el('orc-total').textContent = money(Math.round(total * 100) / 100);
  }

  function collectItems() {
    const rows = itemRows();
    if (!rows.length) throw new Error('Adicione pelo menos um item.');
    return rows.map((row, index) => {
      const description = row.querySelector('.orc-item-descricao').value.trim();
      const unit = row.querySelector('.orc-unidade').value.trim();
      const quantity = parseBR(row.querySelector('.orc-quantidade').value);
      const price = parseBR(row.querySelector('.orc-preco').value);
      if (!description || !unit || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price) || price < 0) {
        throw new Error(`Confira descrição, unidade, quantidade e valor do item ${index + 1}.`);
      }
      if (Number(quantity.toFixed(3)) !== quantity || Number(price.toFixed(2)) !== price) {
        throw new Error(`Use até 3 casas decimais na quantidade e 2 no valor do item ${index + 1}.`);
      }
      if (quantity > 999999999 || price > 999999999999) throw new Error(`Valor acima do limite no item ${index + 1}.`);
      return {ordem: index + 1, categoria: row.querySelector('.orc-categoria').value, descricao: description, unidade: unit, quantidade: quantity, valor_unitario: price};
    });
  }

  function openEditor(record = null, duplicate = false) {
    current = duplicate ? null : record;
    const value = id => record?.[id] || '';
    el('orc-form').reset();
    el('orc-titulo').value = duplicate ? `Cópia de ${value('titulo')}` : value('titulo');
    el('orc-cliente').value = value('cliente_nome');
    el('orc-cliente-documento').value = value('cliente_documento');
    el('orc-endereco').value = value('obra_endereco');
    el('orc-emissao').value = duplicate ? today() : value('data_emissao') || today();
    el('orc-validade').value = duplicate ? '' : value('validade');
    el('orc-prazo').value = value('prazo_execucao');
    el('orc-pagamento').value = value('condicoes_pagamento');
    el('orc-observacoes').value = value('observacoes');
    el('orc-itens').replaceChildren();
    const items = record?.orcamento_itens?.slice().sort((a, b) => a.ordem - b.ordem) || [];
    if (items.length) items.forEach(addItem); else addItem();
    el('orc-editor-titulo').textContent = current ? 'Editar orçamento' : 'Novo orçamento';
    el('orc-numero').textContent = current ? numberText(current.numero) : 'O número será criado ao salvar.';
    message('orc-editor-msg', '');
    showBudgetPage('editor');
  }

  function totalOf(items) {
    return Math.round((items || []).reduce((sum, item) => sum + lineTotal(item), 0) * 100) / 100;
  }

  function renderList() {
    const search = el('orc-busca').value.trim().toLocaleLowerCase('pt-BR');
    const filtered = records.filter(record => `${numberText(record.numero)} ${record.titulo} ${record.cliente_nome || ''}`.toLocaleLowerCase('pt-BR').includes(search));
    if (!filtered.length) {
      el('orc-registros').innerHTML = `<p class="orc-empty">${search ? 'Nenhum orçamento encontrado.' : 'Nenhum orçamento salvo ainda.'}</p>`;
      return;
    }
    el('orc-registros').innerHTML = filtered.map(record => `
      <article class="orc-card">
        <div><h3>${escapeHtml(record.titulo)}</h3><p>${numberText(record.numero)} · ${escapeHtml(record.cliente_nome || 'Cliente não informado')} · ${dateText(record.data_emissao)}</p></div>
        <strong>${money(totalOf(record.orcamento_itens))}</strong>
        <button type="button" class="btn alt" data-id="${record.id}">Abrir</button>
      </article>`).join('');
  }

  async function loadList() {
    showBudgetPage('lista');
    if (!db) {
      message('orc-lista-msg', 'Confira a configuração do Supabase no config.json e a conexão com a internet.');
      return;
    }
    message('orc-lista-msg', 'Carregando orçamentos…');
    try {
      const {data, error} = await db.from('orcamentos').select('id,numero,titulo,cliente_nome,data_emissao,orcamento_itens(quantidade,valor_unitario)').order('numero', {ascending: false});
      if (error) throw error;
      records = data || [];
      message('orc-lista-msg', '');
      renderList();
    } catch (_) {
      records = [];
      el('orc-registros').replaceChildren();
      message('orc-lista-msg', 'Não foi possível carregar os orçamentos. Confira a conexão e a migração do banco.');
    }
  }

  async function fetchBudget(id) {
    const {data, error} = await db.from('orcamentos').select('*,orcamento_itens(*)').eq('id', id).single();
    if (error) throw error;
    data.orcamento_itens.sort((a, b) => a.ordem - b.ordem);
    return data;
  }

  function renderDocument(record) {
    const items = record.orcamento_itens || [];
    const company = `<header>${emp.logo ? `<img alt="" src="${escapeHtml(emp.logo)}">` : ''}<div class="emp">${escapeHtml(emp.nome || 'Empresa')}${emp.cnpj ? `<small>CNPJ ${escapeHtml(emp.cnpj)}</small>` : ''}</div></header>`;
    const meta = `<div class="orc-meta"><span>${numberText(record.numero)}</span><span>Emissão: ${dateText(record.data_emissao)}</span>${record.validade ? `<span>Validade: ${dateText(record.validade)}</span>` : ''}</div>`;
    const client = record.cliente_nome || record.cliente_documento || record.obra_endereco
      ? `<section class="orc-bloco"><h3>Cliente e obra</h3>${record.cliente_nome ? `<p>${escapeHtml(record.cliente_nome)}</p>` : ''}${record.cliente_documento ? `<p>CPF/CNPJ: ${escapeHtml(record.cliente_documento)}</p>` : ''}${record.obra_endereco ? `<p>Endereço: ${escapeHtml(record.obra_endereco)}</p>` : ''}</section>` : '';
    const rows = items.map(item => `<tr><td>${escapeHtml(item.descricao)}<br><small>${escapeHtml({'servico': 'Serviço', 'material': 'Material', 'mao_de_obra': 'Mão de obra'}[item.categoria] || '')}</small></td><td>${escapeHtml(item.unidade)}</td><td>${Number(item.quantidade).toLocaleString('pt-BR')}</td><td>${money(item.valor_unitario)}</td><td>${money(lineTotal(item))}</td></tr>`).join('');
    const block = (title, value) => value ? `<section class="orc-bloco"><h3>${title}</h3><p>${escapeHtml(value)}</p></section>` : '';
    el('orc-documento').innerHTML = company + `<h2>Orçamento de obra</h2><p>${escapeHtml(record.titulo)}</p>` + meta + client +
      `<table><thead><tr><th>Descrição</th><th>Un.</th><th>Qtd.</th><th>Valor unit.</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>` +
      `<p class="orc-soma">Total: ${money(totalOf(items))}</p>` +
      block('Prazo de execução', record.prazo_execucao) + block('Condições de pagamento', record.condicoes_pagamento) + block('Observações', record.observacoes) +
      `<div class="orc-assin">${escapeHtml(emp.nome || 'Assinatura')}</div>`;
  }

  async function openPreview(id) {
    try {
      current = await fetchBudget(id);
      renderDocument(current);
      message('orc-preview-msg', '');
      showBudgetPage('visualizacao');
      return true;
    } catch (_) {
      message('orc-lista-msg', 'Não foi possível abrir o orçamento.');
      showBudgetPage('lista');
      return false;
    }
  }

  async function saveBudget(event) {
    event.preventDefault();
    if (!db) { message('orc-editor-msg', 'Configure o Supabase no config.json antes de salvar.'); return; }
    const button = el('orc-salvar');
    try {
      const items = collectItems();
      const issue = el('orc-emissao').value;
      const validity = el('orc-validade').value || null;
      if (validity && validity < issue) throw new Error('A validade não pode ser anterior à emissão.');
      const payload = {
        id: current?.id || null,
        titulo: el('orc-titulo').value.trim(),
        cliente_nome: el('orc-cliente').value.trim(),
        cliente_documento: el('orc-cliente-documento').value.trim(),
        obra_endereco: el('orc-endereco').value.trim(),
        data_emissao: issue,
        validade: validity,
        prazo_execucao: el('orc-prazo').value.trim(),
        condicoes_pagamento: el('orc-pagamento').value.trim(),
        observacoes: el('orc-observacoes').value.trim()
      };
      button.disabled = true;
      message('orc-editor-msg', 'Salvando orçamento…');
      const {data, error} = await db.rpc('salvar_orcamento', {p_orcamento: payload, p_itens: items});
      if (error) throw error;
      if (!await openPreview(data)) message('orc-lista-msg', 'Orçamento salvo, mas não foi possível abrir a prévia.');
    } catch (error) {
      message('orc-editor-msg', error.message || 'Não foi possível salvar o orçamento.');
    } finally {
      button.disabled = false;
    }
  }

  async function deleteBudget() {
    if (!current || !confirm(`Excluir ${numberText(current.numero)}? Esta ação não pode ser desfeita.`)) return;
    const {data, error} = await db.from('orcamentos').delete().eq('id', current.id).select('id');
    if (error || !data?.length) {
      message('orc-preview-msg', 'Não foi possível excluir o orçamento.');
      return;
    }
    current = null;
    await loadList();
  }

  async function downloadPdf() {
    const status = 'orc-preview-msg';
    if (!window.html2canvas || !window.jspdf) {
      message(status, 'As bibliotecas de PDF não carregaram. Use Imprimir.');
      return;
    }
    try {
      message(status, 'Gerando PDF…');
      const canvas = await html2canvas(el('orc-documento'), {
        scale: 2,
        backgroundColor: '#ffffff',
        onclone: clonedDocument => {
          const paper = clonedDocument.getElementById('orc-documento');
          paper.style.width = '760px';
          paper.style.maxWidth = 'none';
          paper.style.overflow = 'visible';
          paper.style.padding = '34px';
          paper.style.boxSizing = 'border-box';
        }
      });
      const pdf = new window.jspdf.jsPDF({unit: 'mm', format: 'a4'});
      const pageHeight = Math.floor(canvas.width * 267 / 180);
      for (let y = 0, page = 0; y < canvas.height; y += pageHeight, page++) {
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = Math.min(pageHeight, canvas.height - y);
        part.getContext('2d').drawImage(canvas, 0, y, canvas.width, part.height, 0, 0, part.width, part.height);
        if (page) pdf.addPage();
        pdf.addImage(part.toDataURL('image/jpeg', 0.95), 'JPEG', 15, 15, 180, part.height * 180 / part.width);
      }
      const filename = `${numberText(current.numero).toLowerCase()}.pdf`;
      const file = new File([pdf.output('blob')], filename, {type: 'application/pdf'});
      if (navigator.canShare?.({files: [file]})) {
        try { await navigator.share({files: [file]}); message(status, ''); return; }
        catch (error) { if (error.name === 'AbortError') { message(status, ''); return; } }
      }
      pdf.save(filename);
      message(status, 'PDF baixado.');
    } catch (_) {
      message(status, 'Não foi possível gerar o PDF. Use Imprimir.');
    }
  }

  el('tab-recibos').onclick = () => showTab('recibos');
  el('tab-orcamentos').onclick = () => showTab('orcamentos');
  el('orc-novo').onclick = () => openEditor();
  el('orc-voltar').onclick = loadList;
  el('orc-visualizacao-voltar').onclick = loadList;
  el('orc-add-item').onclick = () => addItem();
  el('orc-busca').oninput = renderList;
  el('orc-registros').onclick = event => {
    const button = event.target.closest('button[data-id]');
    if (button) openPreview(button.dataset.id);
  };
  el('orc-form').onsubmit = saveBudget;
  el('orc-editar').onclick = () => openEditor(current);
  el('orc-duplicar').onclick = () => openEditor(current, true);
  el('orc-excluir').onclick = deleteBudget;
  el('orc-pdf').onclick = downloadPdf;
  el('orc-imprimir').onclick = () => { document.body.dataset.print = 'orcamento'; window.print(); };

  appConfigPromise.then(config => {
    if (config?.supabaseUrl && config?.supabasePublishableKey && window.supabase?.createClient) {
      db = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}});
      if (!el('orcamentos').classList.contains('hidden')) loadList();
    }
  });
})();
