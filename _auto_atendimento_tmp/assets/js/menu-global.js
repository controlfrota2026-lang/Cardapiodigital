(function () {
  const utils = window.AutoAtendimentoUtils || {};
  const escapeHtml = typeof utils.escapeHtml === 'function'
    ? utils.escapeHtml
    : (text = '') => String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const formatCurrency = typeof utils.formatCurrency === 'function'
    ? utils.formatCurrency
    : (value) => {
      const number = Number(value) || 0;
      return number.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    };
  const slugify = typeof utils.slugify === 'function'
    ? utils.slugify
    : (text = '') => String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'item';

  function renderCategoryNav(categorias) {
    return categorias.map((categoria, index) => {
      const icon = categoria.icone || '📋';
      const activeClass = index === 0 ? 'active' : '';
      return `
        <button class="cat-pill ${activeClass}" onclick="irParaSecao('sec-${categoria.slug}', this)">
          ${icon} ${escapeHtml(categoria.nome)}
        </button>
      `;
    }).join('');
  }

  function renderProductCard(produto) {
    const nomeSlug = slugify(produto.nome);
    const precoFmt = formatCurrency(produto.preco);
    const nomeJs = JSON.stringify(produto.nome);
    const destaque = produto.destaque ? '<div class="item-badge">Destaque</div>' : '';
    const descricao = produto.descricao ? `<div class="item-ing" style="font-size:12px;color:var(--sub);margin-top:2px;">${escapeHtml(produto.descricao)}</div>` : '';
    const ingredientes = produto.ingredientes ? `<div class="item-ing">${escapeHtml(produto.ingredientes)}</div>` : '';
    const imagem = produto.imagem ? `<img src="${escapeHtml(produto.imagem)}" alt="${escapeHtml(produto.nome)}" style="width:60px;height:60px;border-radius:8px;object-fit:cover;">` : '';

    return `
      <div class="item">
        <div class="item-info">
          ${destaque}
          <div class="item-name">${escapeHtml(produto.nome)}</div>
          ${descricao}
          ${ingredientes}
        </div>
        <div class="item-right">
          ${imagem}
          <div class="item-price">${precoFmt}</div>
          <div class="qty-wrap">
            <button class="qty-btn" onclick='alterar(${nomeJs},${Number(produto.preco)},-1)'>−</button>
            <span class="qty-num" id="qty-${nomeSlug}">0</span>
            <button class="qty-btn" onclick='alterar(${nomeJs},${Number(produto.preco)},1)'>+</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderMenuSections(categorias) {
    return categorias.map((categoria) => `
      <section class="section" id="sec-${categoria.slug}">
        <div class="section-title">${categoria.icone || '📋'} ${escapeHtml(categoria.nome)}</div>
        <div id="list-${categoria.slug}">
          ${categoria.produtos.map((produto) => renderProductCard(produto)).join('')}
        </div>
      </section>
    `).join('');
  }

  function renderCustomerPanel(lastOrderId = null) {
    const lastOrderLink = lastOrderId
      ? `./rastrear/index.html?pedido=${lastOrderId}`
      : './rastrear/index.html';

    return `
      <section class="section" style="margin-top:8px;">
        <div style="background:linear-gradient(135deg, var(--red) 0%, var(--red-dark) 100%);color:#fff;border-radius:18px;padding:18px 16px;box-shadow:var(--shadow-md);display:grid;gap:12px;">
          <div>
            <div style="font-family:'Fredoka',sans-serif;font-size:22px;font-weight:700;line-height:1.1;">Acompanhe seu pedido</div>
            <div style="font-size:13px;opacity:.92;line-height:1.5;margin-top:6px;">Veja o andamento do pedido e o painel de preparo da cozinha sem sair do cardápio.</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
            <a href="${lastOrderLink}" style="display:flex;align-items:center;justify-content:center;text-decoration:none;background:#fff;color:var(--red);border-radius:14px;padding:12px 14px;font-weight:700;font-size:14px;">📦 Rastrear pedido</a>
            <a href="./cozinha/index.html" style="display:flex;align-items:center;justify-content:center;text-decoration:none;background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:14px;padding:12px 14px;font-weight:700;font-size:14px;">👨‍🍳 Ver cozinha</a>
          </div>
        </div>
      </section>
    `;
  }

  window.AutoAtendimentoMenu = {
    renderCategoryNav,
    renderMenuSections,
    renderCustomerPanel,
    renderProductCard,
  };
})();
