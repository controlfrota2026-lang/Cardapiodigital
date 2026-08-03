const TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;

const STORAGE_KEY = 'pedidos';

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

export async function onRequest(context) {
  const { request, env } = context;
  const db = env?.ORDERS_DB;

  if (!db) {
    return json({ error: 'D1 binding ORDERS_DB não configurado.' }, 500);
  }

  const method = (request.method || 'GET').toUpperCase();

  if (method === 'GET') {
    return json({ pedidos: await readOrders(db) });
  }

  const body = await readBody(request);
  if (body === null) {
    return json({ error: 'Corpo JSON inválido.' }, 400);
  }

  if (method === 'POST') {
    const dados = body && typeof body === 'object' ? body : {};
    const pedidos = await readOrders(db);
    const pedido = buildOrder(dados);
    pedidos.unshift(pedido);
    await writeOrders(db, pedidos);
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

    await writeOrders(db, pedidos);
    return json({ pedidos });
  }

  return json({ error: 'Método não suportado.' }, 405);
}
