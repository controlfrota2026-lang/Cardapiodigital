import { getOrders, getSettings, initStore, syncOrdersFromRemote } from '../../assets/js/modules/store.js';
import { changeOrderStatus, summarizeOrderItems } from '../../assets/js/modules/order-service.js';
import { escapeHtml, formatCurrency } from '../../assets/js/modules/utils.js';

let pedidosConhecidos = new Set();
let ultimoSom = 0;
let audioCtx = null;

function obterAudioCtx() {
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function tocarNotificacao() {
  const agora = Date.now();
  if (agora - ultimoSom < 5000) return;
  ultimoSom = agora;

  const ctx = obterAudioCtx();
  if (!ctx) return;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    osc.type = 'sine';
    gain.gain.value = 0.15;
    osc.start();
    osc.stop(ctx.currentTime + 0.15);

    setTimeout(() => {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.frequency.value = 1100;
      osc2.type = 'sine';
      gain2.gain.value = 0.12;
      osc2.start();
      osc2.stop(ctx.currentTime + 0.12);
    }, 200);
  } catch (error) {
    // silencioso
  }
}

function renderizarPedidos() {
  const orders = getOrders().filter((order) => order.status !== 'finalizado');
  const colunas = {
    recebido: document.getElementById('col-novo'),
    impresso: document.getElementById('col-impresso'),
    em_preparo: document.getElementById('col-preparo'),
    pronto: document.getElementById('col-pronto'),
  };

  const counts = {
    recebido: orders.filter((p) => p.status === 'recebido').length,
    impresso: orders.filter((p) => p.status === 'impresso').length,
    em_preparo: orders.filter((p) => p.status === 'em_preparo').length,
    pronto: orders.filter((p) => p.status === 'pronto').length,
  };

  const novoCount = document.querySelector('.kitchen-col-header.novo .count');
  const impressoCount = document.querySelector('.kitchen-col-header.impresso .count');
  const preparoCount = document.querySelector('.kitchen-col-header.preparo .count');
  const prontoCount = document.querySelector('.kitchen-col-header.pronto .count');
  if (novoCount) novoCount.textContent = counts.recebido;
  if (impressoCount) impressoCount.textContent = counts.impresso;
  if (preparoCount) preparoCount.textContent = counts.em_preparo;
  if (prontoCount) prontoCount.textContent = counts.pronto;

  Object.entries(colunas).forEach(([status, col]) => {
    if (!col) return;
    const pedidos = orders.filter((order) => order.status === status);
    col.innerHTML = pedidos.map((pedido) => criarCard(pedido)).join('');
  });
}

function criarCard(pedido) {
  const tempo = tempoPassado(pedido.created_at);
  const mesa = pedido.mesa ? `Mesa ${pedido.mesa}` : '';
  const cliente = pedido.nome_cliente || '';
  const resumoItens = summarizeOrderItems(pedido) || '';
  const obs = pedido.observacoes ? `<div class="order-card-obs">📝 ${escapeHtml(pedido.observacoes)}</div>` : '';

  let botoes = '';
  if (pedido.status === 'recebido' || pedido.status === 'impresso') {
    botoes = `<button class="btn-status btn-preparo" onclick="alterarStatus(${pedido.id},'em_preparo')">👨‍🍳 Iniciar Preparo</button>`;
  } else if (pedido.status === 'em_preparo') {
    botoes = `<button class="btn-status btn-pronto" onclick="alterarStatus(${pedido.id},'pronto')">✅ Marcar Pronto</button>`;
  } else if (pedido.status === 'pronto') {
    botoes = `<button class="btn-status btn-concluido" onclick="alterarStatus(${pedido.id},'entregue')">🎉 Concluir</button>`;
  }

  return `
    <div class="order-card ${pedido.status === 'recebido' ? 'novo' : pedido.status === 'impresso' ? 'impresso' : pedido.status === 'em_preparo' ? 'preparo' : 'pronto'}">
      <div class="order-card-header">
        <span class="order-card-id">#${pedido.id}</span>
        <span class="order-card-time">⏱ ${tempo}</span>
      </div>
      ${mesa ? `<div class="order-card-mesa">🪑 ${escapeHtml(mesa)}</div>` : ''}
      ${cliente ? `<div class="order-card-cliente">👤 ${escapeHtml(cliente)}</div>` : ''}
      <div class="order-card-itens">${escapeHtml(resumoItens)}</div>
      ${obs}
      <div class="order-card-actions">${botoes}</div>
    </div>
  `;
}

function tempoPassado(dataIso) {
  if (!dataIso) return '—';
  const diff = Math.max(0, Date.now() - new Date(dataIso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `${mins} min`;
  const horas = Math.floor(mins / 60);
  return `${horas} h`;
}

async function carregarPedidos() {
  await syncOrdersFromRemote();
  const orders = getOrders();
  const novosIds = new Set(orders.map((order) => order.id));

  for (const id of novosIds) {
    if (!pedidosConhecidos.has(id)) {
      tocarNotificacao();
      break;
    }
  }
  pedidosConhecidos = novosIds;

  renderizarPedidos();
}

function alterarStatus(id, novoStatus) {
  changeOrderStatus(id, novoStatus);
  void carregarPedidos();
}

function atualizarRelogio() {
  const el = document.getElementById('kitchenClock');
  if (!el) return;

  const agora = new Date();
  el.textContent = agora.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function aplicarTema() {
  const settings = getSettings();
  document.title = `Cozinha - ${settings.site_nome || 'Auto Atendimento'}`;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', () => {
    initStore();
    aplicarTema();
    atualizarRelogio();
    setInterval(atualizarRelogio, 1000);
    void carregarPedidos();
    setInterval(() => void carregarPedidos(), 3000);
  });
}

if (typeof window !== 'undefined') {
  window.alterarStatus = alterarStatus;
}
