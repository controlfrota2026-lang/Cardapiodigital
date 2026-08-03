import { getSettings, initStore, syncOrdersFromRemote } from '../../assets/js/modules/store.js';
import { getOrderByIdLocal, getOrderHistory, getOrderProgress, formatOrderTimestamp, ORDER_LABELS } from '../../assets/js/modules/order-service.js';
import { escapeHtml, formatCurrency } from '../../assets/js/modules/utils.js';

let pedidoId = null;
let timerInterval = null;

function mostrarErro(msg) {
  const el = document.getElementById('trackError');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
}

function renderizarPedido(pedido) {
  const settings = getSettings();
  document.title = `Rastrear Pedido - ${settings.site_nome || 'Auto Atendimento'}`;

  const orderIdEl = document.getElementById('trackOrderId');
  if (orderIdEl) {
    orderIdEl.textContent = `#${pedido.id}`;
    orderIdEl.href = `?pedido=${pedido.id}`;
  }

  const badge = document.getElementById('trackStatusBadge');
  if (badge) {
    badge.textContent = ORDER_LABELS[pedido.status] || pedido.status;
    badge.className = 'track-status-badge ' + pedido.status;
  }

  const mesaEl = document.getElementById('trackMesa');
  if (mesaEl) {
    if (pedido.mesa) {
      mesaEl.textContent = `🪑 Mesa ${pedido.mesa} • ${pedido.nome_cliente || 'Cliente'}`;
      mesaEl.style.display = 'block';
    } else {
      mesaEl.style.display = 'none';
    }
  }

  const progress = getOrderProgress(pedido);
  const history = getOrderHistory(pedido);
  const timelineHtml = progress.map((step) => `
    <div class="timeline-item ${step.done ? 'active' : ''} ${step.current ? 'current' : ''}">
      <div class="timeline-dot">${step.current ? '●' : step.done ? '✓' : '○'}</div>
      <div class="timeline-info">
        <div class="timeline-label">${step.label}</div>
        <div class="timeline-time">${history.find((entry) => entry.status === step.status) ? formatOrderTimestamp(history.find((entry) => entry.status === step.status).at) : 'Aguardando...'}</div>
      </div>
    </div>
  `).join('');

  const timeline = document.getElementById('timeline');
  if (timeline) {
    timeline.innerHTML = pedido.status === 'cancelado'
      ? `${timelineHtml}<div style="text-align:center;padding:12px;color:var(--red);font-weight:700;">❌ Este pedido foi cancelado.</div>`
      : timelineHtml;
  }

  const itemsEl = document.getElementById('trackItems');
  if (itemsEl && Array.isArray(pedido.itens)) {
    const total = pedido.itens.reduce((sum, item) => sum + (Number(item.preco) || 0) * (Number(item.quantidade) || 0), 0);
    itemsEl.innerHTML = pedido.itens.map((item) => `
      <div class="track-item">
        <span class="track-item-name">${escapeHtml(item.nome)}</span>
        <span class="track-item-qty">×${item.quantidade}</span>
        <span class="track-item-price">${formatCurrency((Number(item.preco) || 0) * (Number(item.quantidade) || 0))}</span>
      </div>
    `).join('');

    const totalEl = document.getElementById('trackTotal');
    if (totalEl) totalEl.textContent = formatCurrency(total);
  }

  const pagamento = document.getElementById('trackPagamento');
  if (pagamento) {
    pagamento.textContent = `💳 ${pedido.forma_pagamento || ''}`;
  }

  const card = document.getElementById('trackCard');
  const loading = document.getElementById('trackLoading');
  const error = document.getElementById('trackError');
  if (card) card.classList.add('show');
  if (loading) loading.classList.remove('show');
  if (error) error.classList.remove('show');
}

async function carregarPedido(id, silencioso = false) {
  await syncOrdersFromRemote();
  const pedido = getOrderByIdLocal(id);

  if (pedido) {
    renderizarPedido(pedido);
  } else if (!silencioso) {
    const card = document.getElementById('trackCard');
    if (card) card.classList.remove('show');
    const loading = document.getElementById('trackLoading');
    if (loading) loading.classList.remove('show');
    mostrarErro('Pedido não encontrado. Verifique o número.');
  }
}

function buscarPedido(id) {
  pedidoId = id;
  const card = document.getElementById('trackCard');
  const loading = document.getElementById('trackLoading');
  const error = document.getElementById('trackError');
  if (card) card.classList.remove('show');
  if (loading) loading.classList.add('show');
  if (error) error.classList.remove('show');

  void carregarPedido(id);

  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => void carregarPedido(id, true), 3000);

  const auto = document.getElementById('trackAuto');
  if (auto) auto.classList.add('show');
}

function submitBusca() {
  const input = document.getElementById('trackInput');
  const id = input?.value.trim();

  if (!id || !/^\d+$/.test(id)) {
    mostrarErro('Digite um número de pedido válido.');
    return;
  }

  const error = document.getElementById('trackError');
  if (error) error.classList.remove('show');

  buscarPedido(id);

  const url = new URL(window.location);
  url.searchParams.set('pedido', id);
  window.history.replaceState({}, '', url);
}

function bindEvents() {
  const input = document.getElementById('trackInput');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitBusca();
      }
    });
  }

  const params = new URLSearchParams(window.location.search);
  const pedidoParam = params.get('pedido');
  if (pedidoParam && /^\d+$/.test(pedidoParam)) {
    if (input) input.value = pedidoParam;
    buscarPedido(pedidoParam);
  }
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', bindEvents);
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', () => {
    initStore();
  });
}

if (typeof window !== 'undefined') {
  window.submitBusca = submitBusca;
}
