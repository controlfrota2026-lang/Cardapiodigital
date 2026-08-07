const STORAGE_NAMESPACE = 'auto-atendimento';
const memoryStorage = {};
const ORDER_SYNC_ENDPOINT = '/api/pedidos';

function namespacedKey(key) {
  return `${STORAGE_NAMESPACE}:${key}`;
}

function getSafeStorage() {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage || null;
  } catch (error) {
    return null;
  }
}

function safeParse(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') {
    return fallback;
  }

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

export function readStorage(key, fallback = null) {
  const storageKey = namespacedKey(key);
  const storage = getSafeStorage();

  if (!storage) {
    return Object.prototype.hasOwnProperty.call(memoryStorage, storageKey)
      ? safeParse(memoryStorage[storageKey], fallback)
      : fallback;
  }

  try {
    return safeParse(storage.getItem(storageKey), fallback);
  } catch (error) {
    return Object.prototype.hasOwnProperty.call(memoryStorage, storageKey)
      ? safeParse(memoryStorage[storageKey], fallback)
      : fallback;
  }
}

export function writeStorage(key, value) {
  const storageKey = namespacedKey(key);
  const raw = safeStringify(value);

  if (raw === null) {
    return false;
  }

  const storage = getSafeStorage();

  if (!storage) {
    memoryStorage[storageKey] = raw;
    return true;
  }

  try {
    storage.setItem(storageKey, raw);
  } catch (error) {
    memoryStorage[storageKey] = raw;
  }

  return true;
}

export function removeStorage(key) {
  const storageKey = namespacedKey(key);
  const storage = getSafeStorage();

  if (!storage) {
    delete memoryStorage[storageKey];
    return true;
  }

  try {
    storage.removeItem(storageKey);
  } catch (error) {
    delete memoryStorage[storageKey];
  }

  return true;
}

export function readStorageString(key, fallback = '') {
  const value = readStorage(key, fallback);
  return typeof value === 'string' ? value : fallback;
}

export function canSyncOrdersRemotely() {
  if (typeof window === 'undefined') return false;
  return window.location.protocol !== 'file:' && typeof fetch === 'function';
}

export async function fetchRemoteOrders() {
  if (!canSyncOrdersRemotely()) return null;

  try {
    const response = await fetch(ORDER_SYNC_ENDPOINT, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data?.orders) ? data.orders : [];
  } catch (error) {
    return null;
  }
}

export async function pushRemoteOrders(orders) {
  if (!canSyncOrdersRemotely()) return false;

  try {
    const response = await fetch(ORDER_SYNC_ENDPOINT, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orders }),
    });
    return response.ok;
  } catch (error) {
    return false;
  }
}

export async function pushRemoteOrder(order) {
  if (!canSyncOrdersRemotely()) return false;

  try {
    const response = await fetch(ORDER_SYNC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(order),
    });
    return response.ok;
  } catch (error) {
    return false;
  }
}
