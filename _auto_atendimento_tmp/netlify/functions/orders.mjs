import { getStore } from '@netlify/blobs';

const store = getStore('auto-atendimento-orders', { consistency: 'strong' });
const KEY = 'orders';

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

async function readOrders() {
  const orders = await store.get(KEY, { type: 'json', consistency: 'strong' });
  return Array.isArray(orders) ? orders : [];
}

async function writeOrders(orders) {
  await store.setJSON(KEY, orders);
  return orders;
}

async function readBody(req) {
  const raw = await req.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default async function handler(req) {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    return json({ orders: await readOrders() });
  }

  const body = await readBody(req);
  if (body === null) {
    return json({ error: 'Corpo JSON inválido.' }, 400);
  }

  if (method === 'PUT') {
    const orders = Array.isArray(body.orders) ? body.orders : null;
    if (!orders) {
      return json({ error: 'Envie { orders: [] }.' }, 400);
    }

    await writeOrders(orders);
    return json({ orders });
  }

  if (method === 'POST') {
    const payload = body && typeof body === 'object' ? body : {};
    const orders = await readOrders();
    const order = {
      id: Date.now(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      status: 'recebido',
      status_history: [{ status: 'recebido', at: new Date().toISOString() }],
      ...payload,
    };
    orders.unshift(order);
    await writeOrders(orders);
    return json({ order, orders }, 201);
  }

  return json({ error: 'Método não suportado.' }, 405);
}
