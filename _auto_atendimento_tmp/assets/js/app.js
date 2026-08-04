/**
 * AUTO ATENDIMENTO
 * Orquestrador principal do cardÃ¡pio digital sem backend.
 *
 * Nesta versÃ£o, toda a persistÃªncia passa pelo LocalStorage:
 * - configuraÃ§Ãµes do sistema
 * - categorias e produtos
 * - carrinho do cliente
 * - histÃ³rico de pedidos
 */

import {
  getCategories,
  getOrders,
  getProducts,
  getSettings,
  initStore,
  getUiState,
  saveUiState,
  syncOrdersFromRemote,
} from './modules/store.js';
import {
  createOrder,
  getOrderByIdLocal,
} from './modules/order-service.js';
import { escapeHtml, formatCurrency, slugify } from './modules/utils.js';
import { renderCategoryNav, renderCustomerPanel, renderMenuSections } from './modules/menu.js';

const ORDER_STATUSES = ['recebido', 'em_preparo', 'pronto', 'entregue', 'finalizado'];

const ESTADO = {
  carrinho: {},
  localizacaoURL: '',
  tipoEntrega: 'delivery',
  mesa: null,
  produtosAPI: {},
  ultimoPedidoId: null,
  settings: getSettings(),
};

let toastTimer = null;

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
  if (whatsappInput) {
    whatsappInput.value = ESTADO.settings.site_whatsapp || '';
  }

  const footer = document.querySelector('.footer-copy, [data-site-footer]');
  if (footer) {
    footer.textContent = ESTADO.settings.texto_rodape || 'Auto Atendimento';
  }

  const addressLine = document.querySelector('[data-site-address]');
  if (addressLine && ESTADO.settings.endereco) {
    addressLine.textContent = ESTADO.settings.endereco;
  }
}

function loadState() {
  const uiState = getUiState();
  ESTADO.carrinho = uiState.cart || {};
  ESTADO.localizacaoURL = uiState.locationUrl || '';
  ESTADO.tipoEntrega = uiState.deliveryType || 'delivery';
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

  nav.innerHTML = renderCategoryNav(produtosPorCategoria);
  container.innerHTML = renderCustomerPanel(ESTADO.ultimoPedidoId) + renderMenuSections(produtosPorCategoria);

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

  if (ESTADO.carrinho[nome].qty === 0) {
    delete ESTADO.carrinho[nome];
  }

  const el = document.getElementById('qty-' + slugify(nome));
  if (el) el.textContent = String(ESTADO.carrinho[nome]?.qty ?? 0);

  persistCart();
  atualizarBarra();

  if (delta > 0) {
    showToast('âœ“ ' + nome + ' adicionado');
  }
}

function totalCarrinho() {
  return Object.values(ESTADO.carrinho).reduce((sum, item) => sum + item.preco * item.qty, 0);
}

function totalItens() {
  return Object.values(ESTADO.carrinho).reduce((sum, item) => sum + item.qty, 0);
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
    if (trocoField) {
      trocoField.style.display = pagamentoEl.value === 'Dinheiro' ? '' : 'none';
    }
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

function getNextOrderId() {
  const orders = getOrders();
  const maxId = orders.reduce((max, order) => Math.max(max, Number(order.id) || 0), 0);
  return maxId + 1;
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
  persistCart();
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
  const orderData = orderApi && typeof orderApi.buildOrderPayload === 'function'
    ? orderApi.buildOrderPayload({ ...checkout, cart: ESTADO.carrinho })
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

  const msg = buildWhatsappMessage(
    order.id,
    checkout.customer,
    checkout.payment,
    checkout.changeFor,
    checkout.observations,
    checkout.address
  );
  const telefone = ESTADO.settings.site_whatsapp || '';
  const whatsappUrl = orderApi && typeof orderApi.buildWhatsappUrl === 'function'
    ? orderApi.buildWhatsappUrl(telefone, msg)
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

  const rastrearUrl = cleanup.rastrearUrl || `?pedido=${order.id}`;
  showToast(impressoNoAndroid
    ? `âœ“ Pedido #${order.id} impresso na MTP-II e enviado! Acompanhe em ${rastrearUrl}`
    : `âœ“ Pedido #${order.id} enviado! Acompanhe em ${rastrearUrl}`);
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

async function initApp() {
  initStore();
  await syncOrdersFromRemote();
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
    void initApp();
  });
}


