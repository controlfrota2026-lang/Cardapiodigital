import { getStore } from "@netlify/blobs";

const STORE_NAME = "cartoonlanches-pedidos";
const STORE_KEY = "pedidos";
const store = getStore(STORE_NAME, { consistency: "strong" });

async function lerPedidos() {
  const pedidos = await store.get(STORE_KEY, { type: "json", consistency: "strong" });
  return Array.isArray(pedidos) ? pedidos : [];
}

async function salvarPedidos(pedidos) {
  await store.setJSON(STORE_KEY, pedidos);
  return pedidos;
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

async function lerBody(req) {
  const text = await req.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export default async function handler(req) {
  const method = (req.method || "GET").toUpperCase();

  if (method === "GET") {
    return json({ pedidos: await lerPedidos() });
  }

  const body = await lerBody(req);
  if (body === null) {
    return json({ error: "Corpo JSON inválido." }, 400);
  }

  if (method === "POST") {
    const dados = body && typeof body === "object" ? body : {};
    const pedidos = await lerPedidos();
    const pedido = {
      id: Date.now(),
      criadoEm: new Date().toISOString(),
      status: "recebido",
      ...dados,
    };

    pedidos.unshift(pedido);
    await salvarPedidos(pedidos);

    return json({ pedido, pedidos }, 201);
  }

  if (method === "PUT") {
    const pedidos = Array.isArray(body?.pedidos)
      ? body.pedidos
      : Array.isArray(body)
        ? body
        : null;

    if (!pedidos) {
      return json({ error: "Envie { pedidos: [...] }." }, 400);
    }

    await salvarPedidos(pedidos);
    return json({ pedidos });
  }

  return json({ error: "Método não suportado." }, 405);
}
