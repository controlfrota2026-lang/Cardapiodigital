const TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;

const STORAGE_KEY = 'pedidos';
let fallbackOrders = [];

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

async function ensureSchema(db) {
  await db.exec(TABLE_SQL);
}

async function readOrders(db) {
  await ensureSchema(db);
  const row = await db.prepare('SELECT value FROM app_state WHERE key = ?').bind(STORAGE_KEY).first();
  if (!row?.value) return [];

  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeOrders(db, orders) {
  await ensureSchema(db);
  const value = JSON.stringify(Array.isArray(orders) ? orders : []);
  await db
    .prepare(
      `INSERT INTO app_state (key, value, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(STORAGE_KEY, value)
    .run();
  return orders;
}

async function readBody(request) {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parsePositiveInt(value) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function buildOrder(payload = {}) {
  const now = new Date().toISOString();
  return {
    id: Date.now(),
    created_at: now,
    updated_at: now,
    status: 'recebido',
    status_history: [{ status: 'recebido', at: now }],
    ...payload,
  };
}

function normalizeStatusHistory(history, status, at = new Date().toISOString()) {
  const nextHistory = Array.isArray(history) ? history.filter((entry) => entry && entry.status) : [];
  const last = nextHistory[nextHistory.length - 1];
  if (!last || last.status !== status) {
    nextHistory.push({ status, at });
  }
  return nextHistory;
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env?.ORDERS_DB;

  const method = (request.method || 'GET').toUpperCase();
  const body = await readBody(request);
  if (body === null) {
    return json({ error: 'Corpo JSON inválido.' }, 400);
  }

  const readOrdersSource = db ? () => readOrders(db) : async () => fallbackOrders;
  const writeOrdersSource = db ? (orders) => writeOrders(db, orders) : async (orders) => {
    fallbackOrders = Array.isArray(orders) ? orders : [];
    return fallbackOrders;
  };

  if (method === 'GET') {
    const url = new URL(request.url);
    const afterId = parsePositiveInt(url.searchParams.get('after_id'));
    const statusFilter = String(url.searchParams.get('status') || '').trim();
    const pedidos = (await readOrdersSource()).filter((pedido) => {
      const orderId = Number(pedido?.id) || 0;
      const matchesAfterId = afterId ? orderId > afterId : true;
      const matchesStatus = !statusFilter || statusFilter === 'all' || String(pedido?.status || '') === statusFilter;
      return matchesAfterId && matchesStatus;
    });
    return json({ pedidos, orders: pedidos });
  }

  if (method === 'POST') {
    const dados = body && typeof body === 'object' ? body : {};

    if (dados.id && dados.status) {
      const id = parsePositiveInt(dados.id);
      const status = String(dados.status || '').trim();
      if (!id || !status) {
        return json({ error: 'Envie { id, status }.' }, 400);
      }

      const pedidos = await readOrdersSource();
      const index = pedidos.findIndex((pedido) => Number(pedido?.id) === id);
      if (index === -1) {
        return json({ error: 'Pedido não encontrado.' }, 404);
      }

      const current = pedidos[index];
      const now = new Date().toISOString();
      const nextPedido = {
        ...current,
        status,
        updated_at: now,
        status_history: normalizeStatusHistory(current.status_history, status, now),
      };

      pedidos[index] = nextPedido;
      await writeOrdersSource(pedidos);
      return json({ pedido: nextPedido, pedidos });
    }

    const pedidos = await readOrdersSource();
    const pedido = buildOrder(dados);
    pedidos.unshift(pedido);
    await writeOrdersSource(pedidos);
    return json({ pedido, pedidos }, 201);
  }

  if (method === 'PUT') {
    const pedidos = Array.isArray(body?.pedidos)
      ? body.pedidos
      : Array.isArray(body)
        ? body
        : null;

    if (!pedidos) {
      return json({ error: 'Envie { pedidos: [...] }.' }, 400);
    }

    await writeOrdersSource(pedidos);
    return json({ pedidos });
  }

  if (method === 'PATCH') {
    const id = parsePositiveInt(body?.id);
    const status = String(body?.status || '').trim();
    if (!id || !status) {
      return json({ error: 'Envie { id, status }.' }, 400);
    }

    const pedidos = await readOrdersSource();
    const index = pedidos.findIndex((pedido) => Number(pedido?.id) === id);
    if (index === -1) {
      return json({ error: 'Pedido não encontrado.' }, 404);
    }

    const current = pedidos[index];
    const now = new Date().toISOString();
    const nextPedido = {
      ...current,
      status,
      updated_at: now,
      status_history: normalizeStatusHistory(current.status_history, status, now),
    };

    pedidos[index] = nextPedido;
    await writeOrdersSource(pedidos);
    return json({ pedido: nextPedido, pedidos });
  }

  return json({ error: 'Método não suportado.' }, 405);
}
