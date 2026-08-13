import { getOrders, getSettings, saveOrder, updateOrder } from './store.js';
import { formatCurrency } from './utils.js';

export const ORDER_STEPS = ['recebido', 'impresso', 'em_preparo', 'pronto', 'entregue', 'finalizado'];

export const ORDER_LABELS = {
  recebido: 'Recebido',
  impresso: 'Impresso',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  entregue: 'Entregue',
  finalizado: 'Finalizado',
  cancelado: 'Cancelado',
};

export function createOrder(payload) {
  const orders = getOrders();
  const id = orders.reduce((max, order) => Math.max(max, Number(order.id) || 0), 0) + 1;
  const now = new Date().toISOString();

  const order = {
    id,
    created_at: now,
    updated_at: now,
    status: 'recebido',
    status_history: [{ status: 'recebido', at: now }],
    ...payload,
  };

  saveOrder(order);
  return order;
}

export function changeOrderStatus(id, status) {
  return updateOrder(id, (order) => {
    if (order.status === status) {
      return order;
    }

    const now = new Date().toISOString();
    const history = Array.isArray(order.status_history) ? [...order.status_history] : [];
    history.push({ status, at: now });

    return {
      ...order,
      status,
      updated_at: now,
      status_history: history,
    };
  });
}

export function cancelOrder(id) {
  return changeOrderStatus(id, 'cancelado');
}

export function getOrderByIdLocal(id) {
  return getOrders().find((order) => Number(order.id) === Number(id)) || null;
}

export function listOrders({ status = 'all', search = '', date = '' } = {}) {
  const query = String(search || '').trim().toLowerCase();
  const statusFilter = String(status || 'all');
  const dateFilter = String(date || '').trim();

  return getOrders()
    .filter((order) => {
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
      const matchesDate = !dateFilter || (order.created_at || '').slice(0, 10) === dateFilter;
      const searchText = [
        order.id,
        order.nome_cliente,
        order.forma_pagamento,
        order.status,
        order.mesa,
        summarizeOrderItems(order),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesSearch = !query || searchText.includes(query);

      return matchesStatus && matchesDate && matchesSearch;
    })
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
}

export function getOrderHistory(order) {
  const history = Array.isArray(order?.status_history) ? order.status_history : [];
  return history
    .map((entry) => ({
      status: entry.status,
      label: ORDER_LABELS[entry.status] || entry.status,
      at: entry.at || '',
    }))
    .sort((a, b) => new Date(a.at || 0).getTime() - new Date(b.at || 0).getTime());
}

export function formatOrderTimestamp(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function getOrderProgress(order) {
  if (!order) return [];

  const currentIndex = ORDER_STEPS.indexOf(order.status);
  return ORDER_STEPS.map((status, index) => ({
    status,
    label: ORDER_LABELS[status],
    done: currentIndex >= index,
    current: currentIndex === index,
  }));
}

export function summarizeOrderItems(order) {
  if (!order || !Array.isArray(order.itens)) return '';
  return order.itens
    .map((item) => `${item.nome} x${item.quantidade}`)
    .join(' • ');
}

export function getDashboardStats() {
  const orders = getOrders();
  const today = new Date();
  const todayKey = today.toISOString().slice(0, 10);

  const ordersToday = orders.filter((order) => (order.created_at || '').slice(0, 10) === todayKey);
  const revenueToday = ordersToday.filter((order) => order.status !== 'cancelado').reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const averageTicket = ordersToday.length ? revenueToday / ordersToday.filter((order) => order.status !== 'cancelado').length : 0;

  return {
    pedidos_dia: ordersToday.length,
    em_preparo: orders.filter((order) => order.status === 'em_preparo').length,
    entregues: orders.filter((order) => order.status === 'entregue').length,
    cancelados: orders.filter((order) => order.status === 'cancelado').length,
    faturamento_diario: revenueToday,
    ticket_medio: averageTicket,
    settings: getSettings(),
  };
}

export function money(value) {
  return formatCurrency(value);
}

export function countOrdersByStatus(orders = getOrders()) {
  return orders.reduce((acc, order) => {
    const key = order.status || 'recebido';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}
