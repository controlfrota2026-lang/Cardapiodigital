import { getSettings, initStore, syncOrdersFromRemote } from '../../assets/js/modules/store.js';
import {
  cancelOrder,
  changeOrderStatus,
  countOrdersByStatus,
  formatOrderTimestamp,
  getDashboardStats,
  getOrderHistory,
  getOrderProgress,
  listOrders,
  money,
  ORDER_LABELS,
  ORDER_STEPS,
} from '../../assets/js/modules/order-service.js';
import { escapeHtml } from '../../assets/js/modules/utils.js';
let selectedOrderId = null;

function bindSidebar() {
  const toggleBtn = document.getElementById('btnToggleSidebar');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');

  toggleBtn?.addEventListener('click', () => {
    sidebar?.classList.toggle('open');
    overlay?.classList.toggle('show');
  });

  overlay?.addEventListener('click', () => {
    sidebar?.classList.remove('open');
    overlay.classList.remove('show');
  });
}

function currentFilters() {
  return {
    search: document.getElementById('orderSearch')?.value || '',
    status: document.getElementById('orderStatusFilter')?.value || 'all',
    date: document.getElementById('orderDateFilter')?.value || '',
  };
}

function updateStats() {
  const stats = getDashboardStats();
  const counts = countOrdersByStatus();
  const today = Number(stats.pedidos_dia || 0);
  const prep = Number(counts.em_preparo || 0);
  const delivered = Number(counts.entregue || 0);
  const canceled = Number(counts.cancelado || 0);

  document.getElementById('statToday').textContent = today;
  document.getElementById('statPrep').textContent = prep;
  document.getElementById('statDelivered').textContent = delivered;
  document.getElementById('statCanceled').textContent = canceled;
}

function statusBadge(status) {
  const labels = {
    recebido: 'Recebido',
    em_preparo: 'Em preparo',
    pronto: 'Pronto',
    entregue: 'Entregue',
    finalizado: 'Finalizado',
    cancelado: 'Cancelado',
  };
  return `<span class="badge ${status}">${escapeHtml(labels[status] || status)}</span>`;
}

function updateDetailStatus(order) {
  const el = document.getElementById('detailStatus');
  if (!el) return;

  const labels = {
    recebido: 'Recebido',
    em_preparo: 'Em preparo',
    pronto: 'Pronto',
    entregue: 'Entregue',
    finalizado: 'Finalizado',
    cancelado: 'Cancelado',
  };

  el.className = `badge ${order.status}`;
  el.textContent = labels[order.status] || order.status;
}

function renderOrdersTable() {
  const tbody = document.getElementById('ordersTableBody');
  if (!tbody) return;

  const orders = listOrders(currentFilters());

  if (!orders.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center;padding:28px;color:var(--sub);">
          Nenhum pedido encontrado.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = orders.map((order) => {
    const isSelected = Number(order.id) === Number(selectedOrderId);
    return `
      <tr class="order-row ${isSelected ? 'selected' : ''}" data-select-order="${order.id}">
        <td><strong>#${order.id}</strong></td>
        <td style="white-space:nowrap;">${formatOrderTimestamp(order.created_at)}</td>
        <td>${escapeHtml(order.nome_cliente || 'Cliente')}</td>
        <td>${order.mesa ? `Mesa ${escapeHtml(String(order.mesa))}` : '—'}</td>
        <td>${Array.isArray(order.itens) ? order.itens.reduce((sum, item) => sum + Number(item.quantidade || 0), 0) : 0}</td>
        <td>${money(order.total)}</td>
        <td>${statusBadge(order.status)}</td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-select-order]').forEach((row) => {
    row.addEventListener('click', () => {
      selectOrder(Number(row.getAttribute('data-select-order')));
    });
  });
}

function buildActionButtons(order) {
  const buttons = [];
  buttons.push(`<button type="button" class="primary" data-print-order>Imprimir comanda</button>`);
  const currentIndex = ORDER_STEPS.indexOf(order.status);

  if (order.status !== 'cancelado' && order.status !== 'finalizado') {
    const nextStatus = ORDER_STEPS[Math.min(currentIndex + 1, ORDER_STEPS.length - 1)];
    if (nextStatus && nextStatus !== order.status) {
      buttons.push(`<button type="button" class="primary" data-next-status="${nextStatus}">Avançar para ${ORDER_LABELS[nextStatus] || nextStatus}</button>`);
    }
    buttons.push(`<button type="button" data-status="recebido">Recebido</button>`);
    buttons.push(`<button type="button" data-status="em_preparo">Em preparo</button>`);
    buttons.push(`<button type="button" data-status="pronto">Pronto</button>`);
    buttons.push(`<button type="button" data-status="entregue">Entregue</button>`);
    buttons.push(`<button type="button" data-status="finalizado">Finalizar</button>`);
    buttons.push(`<button type="button" data-cancel-order>Cancelar</button>`);
  } else if (order.status === 'cancelado') {
    buttons.push(`<button type="button" data-status="recebido">Reabrir como recebido</button>`);
  } else {
    buttons.push(`<button type="button" data-status="finalizado">Marcar finalizado</button>`);
  }

  return buttons.join('');
}

function printOrder(order) {
  const printer = window.AutoAtendimentoPrinter;
  if (!printer || typeof printer.printOrderOnAndroid !== 'function') {
    alert('A impressão Android só funciona quando o painel estiver aberto no app WebView.');
    return;
  }

  const ok = printer.printOrderOnAndroid(order, getSettings());
  if (!ok) {
    alert('Não foi possível acionar a impressora MTP-II.');
  }
}

function renderOrderDetail(order) {
  const empty = document.getElementById('orderDetailEmpty');
  const detail = document.getElementById('orderDetail');
  if (!order) {
    empty?.classList.remove('hidden');
    detail?.classList.add('hidden');
    return;
  }

  empty?.classList.add('hidden');
  detail?.classList.remove('hidden');

  document.getElementById('detailTitle').textContent = `#${order.id}`;
  document.getElementById('detailCustomer').textContent = `${order.nome_cliente || 'Cliente'} ${order.mesa ? `• Mesa ${order.mesa}` : ''}`;
  updateDetailStatus(order);
  document.getElementById('detailMetaDate').textContent = `Criado em: ${formatOrderTimestamp(order.created_at)}`;
  document.getElementById('detailMetaPayment').textContent = `Pagamento: ${order.forma_pagamento || '—'}${order.troco_para ? ` • Troco para ${money(order.troco_para)}` : ''}`;
  document.getElementById('detailMetaDelivery').textContent = `Entrega: ${order.tipo_entrega === 'delivery' ? 'Delivery' : 'Retirada no local'}`;
  document.getElementById('detailTotal').textContent = money(order.total);

  const itemsEl = document.getElementById('detailItems');
  if (itemsEl) {
    const items = Array.isArray(order.itens) ? order.itens : [];
    itemsEl.innerHTML = items.length
      ? items.map((item) => `
        <div class="order-item">
          <div>
            <strong>${escapeHtml(item.nome || 'Item')}</strong>
            <div class="muted">Qtd. ${Number(item.quantidade || 0)}</div>
          </div>
          <strong>${money((Number(item.preco) || 0) * (Number(item.quantidade) || 0))}</strong>
        </div>
      `).join('')
      : '<div class="muted">Sem itens registrados.</div>';
  }

  const timelineEl = document.getElementById('detailTimeline');
  if (timelineEl) {
    const history = getOrderHistory(order);
    const progress = getOrderProgress(order);
    timelineEl.innerHTML = progress.map((step) => {
      const historyEntry = history.find((entry) => entry.status === step.status);
      return `
        <div class="timeline-step ${step.done ? 'done' : ''} ${step.current ? 'current' : ''}">
          <div class="timeline-dot">${step.done ? '✓' : '•'}</div>
          <div>
            <div class="timeline-label">${escapeHtml(step.label)}</div>
            <div class="timeline-time">${historyEntry ? formatOrderTimestamp(historyEntry.at) : 'Aguardando...'}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  const actionsEl = document.getElementById('detailActions');
  if (actionsEl) {
    actionsEl.innerHTML = buildActionButtons(order);
    actionsEl.querySelectorAll('[data-print-order]').forEach((button) => {
      button.addEventListener('click', () => {
        printOrder(order);
      });
    });
    actionsEl.querySelectorAll('[data-status]').forEach((button) => {
      button.addEventListener('click', () => {
        const status = button.getAttribute('data-status');
        if (!status) return;
        changeOrderStatus(order.id, status);
        refreshAll(order.id);
      });
    });

    actionsEl.querySelectorAll('[data-next-status]').forEach((button) => {
      button.addEventListener('click', () => {
        const status = button.getAttribute('data-next-status');
        if (!status) return;
        changeOrderStatus(order.id, status);
        refreshAll(order.id);
      });
    });

    actionsEl.querySelectorAll('[data-cancel-order]').forEach((button) => {
      button.addEventListener('click', () => {
        if (!window.confirm(`Cancelar o pedido #${order.id}?`)) return;
        cancelOrder(order.id);
        refreshAll(order.id);
      });
    });
  }
}

function renderHistory() {
  const el = document.getElementById('historyList');
  if (!el) return;

  const historyOrders = listOrders(currentFilters())
    .filter((order) => order.status === 'cancelado' || order.status === 'finalizado');

  if (!historyOrders.length) {
    el.innerHTML = '<div class="empty-state">Nenhum pedido histórico para exibir.</div>';
    return;
  }

  el.innerHTML = historyOrders.map((order) => {
    const history = getOrderHistory(order);
    const last = history[history.length - 1];
    return `
      <div class="history-row">
        <div>
          <strong>#${order.id} • ${escapeHtml(order.nome_cliente || 'Cliente')}</strong>
          <div class="muted">${formatOrderTimestamp(order.created_at)}${order.mesa ? ` • Mesa ${order.mesa}` : ''}</div>
        </div>
        <div style="text-align:right;">
          ${statusBadge(order.status)}
          <div class="muted">${last ? formatOrderTimestamp(last.at) : ''}</div>
        </div>
      </div>
    `;
  }).join('');
}

function selectOrder(id) {
  selectedOrderId = id;
  renderOrdersTable();
  const order = listOrders({ search: '', status: 'all', date: '' }).find((item) => Number(item.id) === Number(id));
  renderOrderDetail(order || null);
}

async function refreshAll(keepSelectedId = selectedOrderId) {
  await syncOrdersFromRemote();
  const current = listOrders({ search: '', status: 'all', date: '' });
  if (keepSelectedId && !current.some((item) => Number(item.id) === Number(keepSelectedId))) {
    selectedOrderId = current[0]?.id || null;
  }

  updateStats();
  renderOrdersTable();
  renderHistory();

  const selected = current.find((item) => Number(item.id) === Number(selectedOrderId));
  if (selected) {
    renderOrderDetail(selected);
  } else {
    renderOrderDetail(null);
  }
}

function bindFilters() {
  document.getElementById('orderSearch')?.addEventListener('input', () => refreshAll());
  document.getElementById('orderStatusFilter')?.addEventListener('change', () => refreshAll());
  document.getElementById('orderDateFilter')?.addEventListener('change', () => refreshAll());
  document.getElementById('btnClearFilters')?.addEventListener('click', () => {
    const search = document.getElementById('orderSearch');
    const status = document.getElementById('orderStatusFilter');
    const date = document.getElementById('orderDateFilter');
    if (search) search.value = '';
    if (status) status.value = 'all';
    if (date) date.value = '';
    refreshAll();
  });
}

function bindLiveRefresh() {
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith('auto-atendimento:')) {
      void refreshAll();
    }
  });
  window.setInterval(() => void refreshAll(), 3000);
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', () => {
    initStore();
    bindSidebar();
    bindFilters();
    bindLiveRefresh();

    const settings = getSettings();
    document.title = `Pedidos - ${settings.site_nome || 'Auto Atendimento'}`;
    void refreshAll().then(() => {
      const first = listOrders({ search: '', status: 'all', date: '' })[0];
      if (first) {
        selectOrder(first.id);
      }
    });
  });
}
