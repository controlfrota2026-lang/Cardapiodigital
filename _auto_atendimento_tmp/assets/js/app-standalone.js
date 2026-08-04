/* eslint-disable no-var */
(function () {
  const PREFIX = 'auto-atendimento';
  const KEYS = {
    settings: 'settings',
    categories: 'categories',
    products: 'products',
    orders: 'orders',
    ui: 'ui',
  };

  const DEFAULT_SETTINGS = {
    site_nome: 'Auto Atendimento',
    site_subtitulo: 'Menu Digital',
    site_tel: '(62) 9 9264-4522',
    site_whatsapp: '5562992644522',
    site_url_base: '',
    whatsapp_msg: 'OlÃ¡! Gostaria de fazer meu pedido.',
    endereco: '',
    horario_funcionamento: '',
    taxa_entrega: 0,
    cor_principal: '#D0021B',
    cor_secundaria: '#1A7A3C',
    texto_rodape: 'Auto Atendimento',
    logo_url: '',
  };

  const DEFAULT_CATEGORIES = [
    { id: 1, nome: 'Lanches', slug: 'lanches', icone: 'ðŸ”', ativo: true, ordem: 1 },
    { id: 2, nome: 'Bebidas', slug: 'bebidas', icone: 'ðŸ¥¤', ativo: true, ordem: 2 },
    { id: 3, nome: 'Sobremesas', slug: 'sobremesas', icone: 'ðŸ¨', ativo: true, ordem: 3 },
  ];

  const DEFAULT_PRODUCTS = [
    { id: 1, id_categoria: 1, nome: 'Misto Quente', slug: 'misto-quente', preco: 15, descricao: 'Presunto e queijo na chapa.', ingredientes: 'Presunto - queijo', imagem: '', destaque: false, disponivel: true, ordem: 1 },
    { id: 2, id_categoria: 1, nome: 'Bauru', slug: 'bauru', preco: 12, descricao: 'ClÃ¡ssico e bem servido.', ingredientes: 'Presunto - queijo - tomate - alface', imagem: '', destaque: false, disponivel: true, ordem: 2 },
    { id: 3, id_categoria: 1, nome: 'Bauru Especial', slug: 'bauru-especial', preco: 18, descricao: 'VersÃ£o caprichada do clÃ¡ssico.', ingredientes: 'Presunto - queijo - tomate - alface - salsicha - milho', imagem: '', destaque: true, disponivel: true, ordem: 3 },
    { id: 4, id_categoria: 2, nome: 'Refrigerante Lata', slug: 'refrigerante-lata', preco: 6, descricao: '350 ml gelado.', ingredientes: 'Diversos sabores', imagem: '', destaque: false, disponivel: true, ordem: 1 },
    { id: 5, id_categoria: 3, nome: 'Pudim', slug: 'pudim', preco: 8, descricao: 'Sobremesa da casa.', ingredientes: 'Leite condensado - caramelo', imagem: '', destaque: false, disponivel: true, ordem: 1 },
  ];

  const DEFAULT_UI_STATE = {
    cart: {},
    deliveryType: 'delivery',
    locationUrl: '',
    lastOrderId: null,
  };

  const memoryStorage = {};
  const ESTADO = {
    carrinho: {},
    localizacaoURL: '',
    tipoEntrega: 'delivery',
    mesa: null,
    ultimoPedidoId: null,
    settings: getSettings(),
  };

  let toastTimer = null;

  function fullKey(key) {
    return `${PREFIX}:${key}`;
  }

  function getSafeStorage() {
    try {
      return window.localStorage || null;
    } catch (error) {
      return null;
    }
  }

  function safeParse(raw, fallback) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    try {
      return JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function safeStringify(value) {
    try {
      return JSON.stringify(value);
    } catch (error) {
      return null;
    }
  }

  function read(key, fallback) {
    const storage = getSafeStorage();
    if (!storage) {
      return Object.prototype.hasOwnProperty.call(memoryStorage, fullKey(key))
        ? safeParse(memoryStorage[fullKey(key)], fallback)
        : fallback;
    }

    try {
      return safeParse(storage.getItem(fullKey(key)), fallback);
    } catch (error) {
      return Object.prototype.hasOwnProperty.call(memoryStorage, fullKey(key))
        ? safeParse(memoryStorage[fullKey(key)], fallback)
        : fallback;
    }
  }

  function write(key, value) {
    const raw = safeStringify(value);
    if (raw === null) return false;

    const storage = getSafeStorage();
    if (!storage) {
      memoryStorage[fullKey(key)] = raw;
      return true;
    }

    try {
      storage.setItem(fullKey(key), raw);
    } catch (error) {
      memoryStorage[fullKey(key)] = raw;
    }
    return true;
  }

  function clone(value) {
    return safeParse(safeStringify(value), value);
  }

  const sharedUtils = window.AutoAtendimentoUtils || {};
  const slugify = typeof sharedUtils.slugify === 'function'
    ? sharedUtils.slugify
    : (text = '') => String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'item';
  const escapeHtml = typeof sharedUtils.escapeHtml === 'function'
    ? sharedUtils.escapeHtml
    : (text = '') => String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const formatCurrency = typeof sharedUtils.formatCurrency === 'function'
    ? sharedUtils.formatCurrency
    : (value) => {
      const number = Number(value) || 0;
      return number.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    };

  function normalizeCategory(category, index = 0) {
    return {
      id: Number(category.id) || index + 1,
      nome: String(category.nome || '').trim(),
      slug: String(category.slug || '').trim(),
      icone: String(category.icone || 'ðŸ“‹'),
      ativo: category.ativo !== false,
      ordem: Number(category.ordem) || index + 1,
    };
  }

  function normalizeProduct(product, index = 0) {
    return {
      id: Number(product.id) || index + 1,
      id_categoria: Number(product.id_categoria) || 1,
      nome: String(product.nome || '').trim(),
      slug: String(product.slug || '').trim(),
      preco: Number(product.preco) || 0,
      descricao: String(product.descricao || ''),
      ingredientes: String(product.ingredientes || ''),
      imagem: String(product.imagem || ''),
      destaque: Boolean(product.destaque),
      disponivel: product.disponivel !== false,
      ordem: Number(product.ordem) || index + 1,
    };
  }

  function ensureArray(key, fallback, normalizer) {
    const stored = read(key, null);
    if (Array.isArray(stored)) return stored.map(normalizer);
    write(key, fallback);
    return clone(fallback);
  }

  function initStore() {
    if (!read(KEYS.settings, null)) write(KEYS.settings, clone(DEFAULT_SETTINGS));
    if (!read(KEYS.categories, null)) write(KEYS.categories, clone(DEFAULT_CATEGORIES));
    if (!read(KEYS.products, null)) write(KEYS.products, clone(DEFAULT_PRODUCTS));
    if (!read(KEYS.orders, null)) write(KEYS.orders, []);
    if (!read(KEYS.ui, null)) {
      write(KEYS.ui, clone(DEFAULT_UI_STATE));
    }
  }

  function getSettings() {
    return { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) };
  }

  function getCategories() {
    return ensureArray(KEYS.categories, DEFAULT_CATEGORIES, normalizeCategory)
      .filter((category) => category.ativo)
      .sort((a, b) => a.ordem - b.ordem);
  }

  function getProducts() {
    return ensureArray(KEYS.products, DEFAULT_PRODUCTS, normalizeProduct)
      .filter((product) => product.disponivel)
      .sort((a, b) => a.ordem - b.ordem);
  }

  function getOrders() {
    return read(KEYS.orders, []);
  }

  function saveOrders(orders) {
    write(KEYS.orders, orders);
  }

  function getUiState() {
    return { ...DEFAULT_UI_STATE, ...read(KEYS.ui, {}) };
  }

  function saveUiState(partial) {
    const next = { ...getUiState(), ...partial };
    write(KEYS.ui, next);
    return next;
  }

  function saveOrder(order) {
    const orders = getOrders();
    orders.unshift(order);
    saveOrders(orders);
    return order;
  }

  function updateOrder(id, updater) {
    const orders = getOrders();
    const index = orders.findIndex((order) => Number(order.id) === Number(id));
    if (index === -1) return null;
    const nextOrder = typeof updater === 'function' ? updater({ ...orders[index] }) : { ...orders[index], ...updater };
    orders[index] = nextOrder;
    saveOrders(orders);
    return nextOrder;
  }

  function createOrder(payload) {
    const orders = getOrders();
    const id = orders.reduce((max, order) => Math.max(max, Number(order.id) || 0), 0) + 1;
    const now = new Date().toISOString();
    const order = { id, created_at: now, updated_at: now, status: 'recebido', status_history: [{ status: 'recebido', at: now }], ...payload };
    saveOrder(order);
    return order;
  }

  function getOrderByIdLocal(id) {
    return getOrders().find((order) => Number(order.id) === Number(id)) || null;
  }

  function renderCategoryNav(categorias) {
    const menuApi = window.AutoAtendimentoMenu;
    if (menuApi && typeof menuApi.renderCategoryNav === 'function') {
      return menuApi.renderCategoryNav(categorias);
    }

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
            <button class="qty-btn" onclick='alterar(${nomeJs},${Number(produto.preco)},-1)'>âˆ’</button>
            <span class="qty-num" id="qty-${nomeSlug}">0</span>
            <button class="qty-btn" onclick='alterar(${nomeJs},${Number(produto.preco)},1)'>+</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderMenuSections(categorias) {
    const menuApi = window.AutoAtendimentoMenu;
    if (menuApi && typeof menuApi.renderMenuSections === 'function') {
      return menuApi.renderMenuSections(categorias);
    }

    return categorias.map((categoria) => `
      <section class="section" id="sec-${categoria.slug}">
        <div class="section-title">${categoria.icone || '📋'} ${escapeHtml(categoria.nome)}</div>
        <div id="list-${categoria.slug}">
          ${categoria.produtos.map((produto) => renderProductCard(produto)).join('')}
        </div>
      </section>
    `).join('');
  }

  function renderCustomerPanel() {
    const menuApi = window.AutoAtendimentoMenu;
    if (menuApi && typeof menuApi.renderCustomerPanel === 'function') {
      return menuApi.renderCustomerPanel(ESTADO.ultimoPedidoId);
    }

    const lastOrderLink = ESTADO.ultimoPedidoId
      ? `./rastrear/index.html?pedido=${ESTADO.ultimoPedidoId}`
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

  function syncSettings() {
    ESTADO.settings = getSettings();
  }

  function applySettingsToUI() {
    syncSettings();

    const root = document.documentElement;
    root.style.setProperty('--red', ESTADO.settings.cor_principal || '#D0021B');
    root.style.setProperty('--green', ESTADO.settings.cor_secundaria || '#1A7A3C');

    const title = ESTADO.settings.site_nome || 'Auto Atendimento';
    document.title = `${title} - ${ESTADO.settings.site_subtitulo || 'Menu Digital'}`;

    const heroLogo = document.querySelector('.hero-logo');
    if (heroLogo) heroLogo.textContent = ESTADO.settings.site_nome || 'Auto Atendimento';

    const heroBadge = document.querySelector('.hero-badge');
    if (heroBadge) heroBadge.textContent = ESTADO.settings.site_subtitulo || 'Menu Digital';

    const heroPhone = document.querySelector('.hero-phone a');
    if (heroPhone) {
      const phone = ESTADO.settings.site_whatsapp || ESTADO.settings.site_tel || '';
      heroPhone.textContent = phone;
      heroPhone.setAttribute('href', `tel:${phone}`);
    }

    const whatsappInput = document.getElementById('whatsappTel');
    if (whatsappInput) whatsappInput.value = ESTADO.settings.site_whatsapp || '';

    const footer = document.querySelector('.footer-copy, [data-site-footer]');
    if (footer) footer.textContent = ESTADO.settings.texto_rodape || 'Auto Atendimento';

    const addressLine = document.querySelector('[data-site-address]');
    if (addressLine && ESTADO.settings.endereco) addressLine.textContent = ESTADO.settings.endereco;
  }

  function loadState() {
    const uiState = getUiState();
    ESTADO.carrinho = uiState.cart || {};
    ESTADO.localizacaoURL = uiState.locationUrl || '';
    ESTADO.tipoEntrega = uiState.deliveryType || DEFAULT_UI_STATE.deliveryType;
    ESTADO.ultimoPedidoId = uiState.lastOrderId || null;
  }

  function persistCart() {
    saveUiState({
      cart: ESTADO.carrinho,
      deliveryType: ESTADO.tipoEntrega,
      locationUrl: ESTADO.localizacaoURL,
      lastOrderId: ESTADO.ultimoPedidoId,
    });
  }

  function detectaMesa() {
    const params = new URLSearchParams(window.location.search);
    const mesaParam = params.get('mesa');
    if (mesaParam && /^\d+$/.test(mesaParam)) {
      ESTADO.mesa = parseInt(mesaParam, 10);
      const mesaInfo = document.getElementById('mesaInfo');
      const mesaNum = document.getElementById('mesaNumero');
      if (mesaInfo) mesaInfo.style.display = 'block';
      if (mesaNum) mesaNum.textContent = String(ESTADO.mesa);
    }
  }

  function renderizarCardapio() {
    const categorias = getCategories();
    const produtos = getProducts();
    const produtosPorCategoria = categorias.map((categoria) => ({
      ...categoria,
      produtos: produtos.filter((produto) => Number(produto.id_categoria) === Number(categoria.id)),
    }));

    const nav = document.getElementById('catNav');
    const container = document.getElementById('menuContainer');
    if (!nav || !container) return;

    const menuApi = window.AutoAtendimentoMenu;
    nav.innerHTML = menuApi && typeof menuApi.renderCategoryNav === 'function'
      ? menuApi.renderCategoryNav(produtosPorCategoria)
      : renderCategoryNav(produtosPorCategoria);
    container.innerHTML = (menuApi && typeof menuApi.renderCustomerPanel === 'function'
      ? menuApi.renderCustomerPanel(ESTADO.ultimoPedidoId)
      : renderCustomerPanel()) + (menuApi && typeof menuApi.renderMenuSections === 'function'
      ? menuApi.renderMenuSections(produtosPorCategoria)
      : renderMenuSections(produtosPorCategoria));

    Object.values(ESTADO.carrinho).forEach((item) => {
      const el = document.getElementById('qty-' + slugify(item.nome));
      if (el) el.textContent = String(item.qty || 0);
    });
  }

  function mostrarErro(msg) {
    const container = document.getElementById('menuContainer');
    if (!container) return;
    container.innerHTML = `
      <div style="text-align:center;padding:60px 20px;color:var(--sub);">
        <div style="font-size:48px;margin-bottom:16px;">ðŸ˜•</div>
        <div style="font-size:18px;font-weight:600;color:var(--text);">${escapeHtml(msg)}</div>
      </div>
    `;
  }

  function totalCarrinho() {
    return Object.values(ESTADO.carrinho).reduce((sum, item) => sum + item.preco * item.qty, 0);
  }

  function totalItens() {
    return Object.values(ESTADO.carrinho).reduce((sum, item) => sum + item.qty, 0);
  }

  function atualizarBarra() {
    const total = totalCarrinho();
    const quantidade = totalItens();

    const barTotal = document.getElementById('barTotal');
    if (barTotal) barTotal.textContent = formatCurrency(total);

    const barCount = document.getElementById('barCount');
    if (barCount) {
      barCount.textContent = quantidade + (quantidade === 1 ? ' item' : ' itens');
      barCount.classList.toggle('show', quantidade > 0);
    }

    const btnCheckout = document.getElementById('btnCheckout');
    if (btnCheckout) btnCheckout.disabled = quantidade === 0;
  }

  function alterar(nome, preco, delta) {
    if (!ESTADO.carrinho[nome]) {
      ESTADO.carrinho[nome] = { nome, preco, qty: 0 };
    }

    ESTADO.carrinho[nome].qty = Math.max(0, ESTADO.carrinho[nome].qty + delta);
    if (ESTADO.carrinho[nome].qty === 0) delete ESTADO.carrinho[nome];

    const el = document.getElementById('qty-' + slugify(nome));
    if (el) el.textContent = String(ESTADO.carrinho[nome]?.qty ?? 0);

    persistCart();
    atualizarBarra();
    if (delta > 0) showToast('âœ“ ' + nome + ' adicionado');
  }

  function abrirModal() {
    renderModal();
    const overlay = document.getElementById('overlay');
    if (overlay) overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function fecharModalBtn() {
    const overlay = document.getElementById('overlay');
    if (overlay) overlay.classList.remove('open');
    document.body.style.overflow = '';
  }

  function fecharModal(event) {
    const overlay = document.getElementById('overlay');
    if (event.target === overlay) fecharModalBtn();
  }

  function renderModal() {
    const list = document.getElementById('orderList');
    if (!list) return;

    if (!Object.keys(ESTADO.carrinho).length) {
      list.innerHTML = '<div class="empty show"><div class="empty-icon">ðŸ›’</div>Nenhum item adicionado.</div>';
    } else {
      list.innerHTML = Object.values(ESTADO.carrinho).map((item) => `
        <div class="order-row">
          <span class="order-name">${escapeHtml(item.nome)}</span>
          <span class="order-qty">Ã—${item.qty}</span>
          <span class="order-sub">${formatCurrency(item.preco * item.qty)}</span>
        </div>
      `).join('');
    }

    const orderTotal = document.getElementById('orderTotal');
    if (orderTotal) orderTotal.textContent = formatCurrency(totalCarrinho());
  }

  function setDelivery(tipo) {
    ESTADO.tipoEntrega = tipo;
    const btnDelivery = document.getElementById('btnDelivery');
    const btnRetirada = document.getElementById('btnRetirada');
    const addressFields = document.getElementById('addressFields');
    if (btnDelivery) btnDelivery.classList.toggle('active', tipo === 'delivery');
    if (btnRetirada) btnRetirada.classList.toggle('active', tipo === 'retirada');
    if (addressFields) addressFields.style.display = tipo === 'delivery' ? '' : 'none';
    persistCart();
  }

  function bindPagamentoToggle() {
    const pagamentoEl = document.getElementById('pagamento');
    if (!pagamentoEl) return;

    const atualizarTroco = () => {
      const trocoField = document.getElementById('trocoField');
      if (trocoField) trocoField.style.display = pagamentoEl.value === 'Dinheiro' ? '' : 'none';
    };

    pagamentoEl.addEventListener('change', atualizarTroco);
    atualizarTroco();
  }

  function pegarLocalizacao() {
    const btn = document.getElementById('btnLocation');
    const status = document.getElementById('locStatus');
    if (!btn) return;

    const span = btn.querySelector('span:last-child');
    if (span) span.textContent = 'Buscando localizaÃ§Ã£o...';
    btn.disabled = true;

    if (!navigator.geolocation) {
      alert('GeolocalizaÃ§Ã£o nÃ£o suportada pelo navegador.');
      if (span) span.textContent = 'Enviar minha localizaÃ§Ã£o atual';
      btn.disabled = false;
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        ESTADO.localizacaoURL = `https://maps.google.com/?q=${latitude},${longitude}`;
        persistCart();
        if (span) span.textContent = 'ðŸ“ LocalizaÃ§Ã£o capturada!';
        if (status) status.classList.add('show');
        btn.disabled = false;
      },
      () => {
        alert('NÃ£o foi possÃ­vel obter a localizaÃ§Ã£o. Verifique as permissÃµes.');
        if (span) span.textContent = 'Enviar minha localizaÃ§Ã£o atual';
        btn.disabled = false;
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function buildOrderItems() {
    const orderApi = window.AutoAtendimentoOrder;
    if (orderApi && typeof orderApi.buildOrderItems === 'function') {
      return orderApi.buildOrderItems(ESTADO.carrinho);
    }

    return Object.values(ESTADO.carrinho).map((item) => ({
      id_produto: null,
      nome: item.nome,
      preco: item.preco,
      quantidade: item.qty,
      subtotal: item.preco * item.qty,
    }));
  }

  function buildPrintPayload(orderId = null) {
    const orderApi = window.AutoAtendimentoOrder;
    const checkout = orderApi && typeof orderApi.buildCheckoutSnapshot === 'function'
      ? orderApi.buildCheckoutSnapshot({
        doc: document,
        state: {
          settings: ESTADO.settings,
          tipoEntrega: ESTADO.tipoEntrega,
          mesa: ESTADO.mesa,
          localizacaoURL: ESTADO.localizacaoURL,
        },
        cart: ESTADO.carrinho,
        total: totalCarrinho(),
      })
      : {
        settings: ESTADO.settings,
        cart: ESTADO.carrinho,
        customer: document.getElementById('nomeCliente')?.value.trim() || 'Cliente',
        payment: document.getElementById('pagamento')?.value || 'Pix',
        changeFor: Number((document.getElementById('troco')?.value || '').replace(',', '.')) || null,
        deliveryType: ESTADO.tipoEntrega,
        mesa: ESTADO.mesa,
        address: {
          rua: document.getElementById('rua')?.value.trim() || '',
          numero: document.getElementById('numero')?.value.trim() || '',
          bairro: document.getElementById('bairro')?.value.trim() || '',
          complemento: document.getElementById('complemento')?.value.trim() || '',
          referencia: document.getElementById('referencia')?.value.trim() || '',
        },
        locationUrl: ESTADO.localizacaoURL || '',
        observations: document.getElementById('observacoes')?.value.trim() || '',
        total: totalCarrinho(),
      };
    if (orderApi && typeof orderApi.buildPrintPayload === 'function') {
      return orderApi.buildPrintPayload({ ...checkout, orderId });
    }

    return {
      settings: checkout.settings,
      customer: checkout.customer,
      payment: checkout.payment,
      changeFor: checkout.changeFor,
      deliveryType: checkout.deliveryType,
      mesa: checkout.mesa,
      address: checkout.address,
      locationUrl: checkout.locationUrl,
      observations: checkout.observations,
      items: buildOrderItems(),
      total: checkout.total,
      orderId,
    };
  }

  function printOrderOnAndroid(order) {
    const printer = window.AutoAtendimentoPrinter;
    if (!printer || typeof printer.printOrderOnAndroid !== 'function') {
      return false;
    }

    return printer.printOrderOnAndroid(order, ESTADO.settings);
  }

  function shouldAutoPrintAndroid() {
    return ESTADO.settings.impressao_automatica_android !== false;
  }

  function imprimirComanda() {
    if (!Object.keys(ESTADO.carrinho).length) {
      alert('Adicione pelo menos um item.');
      return;
    }

    const printer = window.AutoAtendimentoPrinter;
    if (!printer || typeof printer.printThermalReceipt !== 'function') {
      alert('ImpressÃ£o indisponÃ­vel neste navegador.');
      return;
    }

    printer.printThermalReceipt(buildPrintPayload());
  }

  function buildWhatsappMessage(orderId, nomeCliente, pagamento, troco, observacoes, endereco) {
    const orderApi = window.AutoAtendimentoOrder;
    if (orderApi && typeof orderApi.buildWhatsappMessage === 'function') {
      return orderApi.buildWhatsappMessage({
        orderId,
        settings: ESTADO.settings,
        cart: ESTADO.carrinho,
        mesa: ESTADO.mesa,
        deliveryType: ESTADO.tipoEntrega,
        nomeCliente,
        pagamento,
        troco,
        observacoes,
        endereco,
        total: totalCarrinho(),
        localizacaoURL: ESTADO.localizacaoURL || '',
      });
    }

    let msg = `ðŸ” *NOVO PEDIDO â€” ${ESTADO.settings.site_nome || 'AUTO ATENDIMENTO'}*\n`;
    if (ESTADO.mesa) msg += `ðŸª‘ *Mesa:* ${ESTADO.mesa}\n`;
    msg += `ðŸ‘¤ *Cliente:* ${nomeCliente}\n\n*ðŸ“‹ ITENS:*\n`;
    Object.values(ESTADO.carrinho).forEach((item) => {
      msg += `â€¢ ${item.nome} Ã—${item.qty} â€” ${formatCurrency(item.preco * item.qty)}\n`;
    });
    msg += `\nðŸ’° *TOTAL: ${formatCurrency(totalCarrinho())}*`;
    msg += `\nðŸ’³ *Pagamento:* ${pagamento}`;
    if (troco) msg += `\nðŸ’µ *Troco para:* ${formatCurrency(troco)}`;
    if (ESTADO.tipoEntrega === 'retirada') {
      msg += '\n\nðŸ“¦ *Tipo:* Retirada no local';
    } else {
      msg += '\n\nðŸ  *ENDEREÃ‡O DE ENTREGA:*';
      if (endereco.rua) msg += `\nRua: ${endereco.rua}${endereco.numero ? ', ' + endereco.numero : ''}`;
      if (endereco.bairro) msg += `\nBairro: ${endereco.bairro}`;
      if (endereco.complemento) msg += `\nComplemento: ${endereco.complemento}`;
      if (endereco.referencia) msg += `\nReferÃªncia: ${endereco.referencia}`;
      if (ESTADO.localizacaoURL) msg += `\nðŸ“ LocalizaÃ§Ã£o: ${ESTADO.localizacaoURL}`;
    }
    if (observacoes) msg += `\n\nðŸ“ *ObservaÃ§Ãµes:*\n${observacoes}`;
    msg += `\n\nðŸ“„ *NÂº Pedido:* #${orderId}`;
    return msg;
  }

  function salvarPedidoLocal(dados) {
    const order = createOrder(dados);
    ESTADO.ultimoPedidoId = order.id;
    return order;
  }

  async function enviarWhatsApp() {
    if (!Object.keys(ESTADO.carrinho).length) {
      alert('Adicione pelo menos um item.');
      return;
    }

    const orderApi = window.AutoAtendimentoOrder;
    const checkout = orderApi && typeof orderApi.buildCheckoutSnapshot === 'function'
      ? orderApi.buildCheckoutSnapshot({
        doc: document,
        state: {
          settings: ESTADO.settings,
          tipoEntrega: ESTADO.tipoEntrega,
          mesa: ESTADO.mesa,
          localizacaoURL: ESTADO.localizacaoURL,
        },
        cart: ESTADO.carrinho,
        total: totalCarrinho(),
      })
      : {
        settings: ESTADO.settings,
        cart: ESTADO.carrinho,
        customer: document.getElementById('nomeCliente')?.value.trim() || 'Cliente',
        payment: document.getElementById('pagamento')?.value || 'Pix',
        changeFor: Number((document.getElementById('troco')?.value || '').replace(',', '.')) || null,
        deliveryType: ESTADO.tipoEntrega,
        mesa: ESTADO.mesa,
        address: {
          rua: document.getElementById('rua')?.value.trim() || '',
          numero: document.getElementById('numero')?.value.trim() || '',
          bairro: document.getElementById('bairro')?.value.trim() || '',
          complemento: document.getElementById('complemento')?.value.trim() || '',
          referencia: document.getElementById('referencia')?.value.trim() || '',
        },
        locationUrl: ESTADO.localizacaoURL || '',
        observations: document.getElementById('observacoes')?.value.trim() || '',
        total: totalCarrinho(),
      };

    const nomeCliente = checkout.customer;
    const pagamento = checkout.payment;
    const troco = checkout.changeFor;
    const observacoes = checkout.observations;
    const endereco = checkout.address;
    const payloadApi = window.AutoAtendimentoOrder;
    const orderData = payloadApi && typeof payloadApi.buildOrderPayload === 'function'
      ? payloadApi.buildOrderPayload({ ...checkout, cart: ESTADO.carrinho })
      : {
        mesa: checkout.mesa,
        nome_cliente: checkout.customer,
        forma_pagamento: checkout.payment,
        troco_para: checkout.changeFor,
        tipo_entrega: checkout.deliveryType,
        ...checkout.address,
        localizacao_url: checkout.locationUrl,
        observacoes: checkout.observations,
        total: checkout.total,
        itens: buildOrderItems(),
      };

    const order = salvarPedidoLocal(orderData);
    const impressoNoAndroid = shouldAutoPrintAndroid() ? printOrderOnAndroid(order) : false;

    const msg = buildWhatsappMessage(order.id, nomeCliente, pagamento, troco, observacoes, endereco);
    const telefone = ESTADO.settings.site_whatsapp || '';
    const whatsappUrl = window.AutoAtendimentoOrder && typeof window.AutoAtendimentoOrder.buildWhatsappUrl === 'function'
      ? window.AutoAtendimentoOrder.buildWhatsappUrl(telefone, msg)
      : `https://wa.me/${telefone}?text=${encodeURIComponent(msg)}`;
      window.open(whatsappUrl, '_blank');

    const cleanupApi = window.AutoAtendimentoOrder;
    const cleanup = cleanupApi && typeof cleanupApi.finalizeCheckout === 'function'
      ? cleanupApi.finalizeCheckout({
        state: ESTADO,
        orderId: order.id,
        persistState: persistCart,
        updateUi: atualizarBarra,
        closeModal: fecharModalBtn,
        rerender: renderizarCardapio,
      })
      : { rastrearUrl: `?pedido=${order.id}` };

    if (!cleanupApi || typeof cleanupApi.finalizeCheckout !== 'function') {
      ESTADO.carrinho = {};
      persistCart();
      atualizarBarra();
      fecharModalBtn();
      renderizarCardapio();
    }

    showToast(impressoNoAndroid
      ? `âœ“ Pedido #${order.id} impresso na MTP-II e enviado!`
      : `âœ“ Pedido #${order.id} enviado!`);
  }

  function irParaSecao(id, btn) {
    document.querySelectorAll('.cat-pill').forEach((item) => item.classList.remove('active'));
    if (btn) btn.classList.add('active');
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('show'), 2500);
  }

  function exposeHandlers() {
    window.alterar = alterar;
    window.abrirModal = abrirModal;
    window.fecharModalBtn = fecharModalBtn;
    window.fecharModal = fecharModal;
    window.setDelivery = setDelivery;
    window.pegarLocalizacao = pegarLocalizacao;
    window.imprimirComanda = imprimirComanda;
    window.enviarWhatsApp = enviarWhatsApp;
    window.irParaSecao = irParaSecao;
    window.showToast = showToast;
    window.AutoAtendimento = {
      estado: ESTADO,
      getOrders,
      getOrderById: getOrderByIdLocal,
      getSettings,
    };
  }

  function atualizarTemaEInterface() {
    applySettingsToUI();
    const footer = document.querySelector('.footer-copy');
    if (footer) footer.textContent = ESTADO.settings.texto_rodape || 'Auto Atendimento';
  }

  function initApp() {
    initStore();
    loadState();
    detectaMesa();
    atualizarTemaEInterface();
    bindPagamentoToggle();
    renderizarCardapio();
    atualizarBarra();
    if (ESTADO.localizacaoURL) {
      const status = document.getElementById('locStatus');
      if (status) status.classList.add('show');
    }
    setDelivery(ESTADO.tipoEntrega);
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', () => {
      exposeHandlers();
      initApp();
    });
  }
})();



