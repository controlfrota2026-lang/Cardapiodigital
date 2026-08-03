import { DEFAULT_CATEGORIES, DEFAULT_PRODUCTS, DEFAULT_SETTINGS } from './seed-data.js';
import { readStorage, writeStorage, fetchRemoteOrders, pushRemoteOrders } from './storage.js';

const KEYS = {
  settings: 'settings',
  categories: 'categories',
  products: 'products',
  orders: 'orders',
  ui: 'ui',
};

function clone(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error) {
    return value;
  }
}

function normalizeCategory(category, index = 0) {
  return {
    id: Number(category.id) || index + 1,
    nome: String(category.nome || '').trim(),
    slug: String(category.slug || '').trim(),
    icone: String(category.icone || '📋'),
    ativo: category.ativo !== false,
    ordem: Number(category.ordem) || index + 1,
  };
}

function normalizeProduct(product, index = 0) {
  return {
    id: Number(product.id) || index + 1,
    id_categoria: Number(product.id_categoria) || 1,
    nome: String(product.nome || '').trim(),
    slug: String(product.slug || '').trim(),
    preco: Number(product.preco) || 0,
    descricao: String(product.descricao || ''),
    ingredientes: String(product.ingredientes || ''),
    imagem: String(product.imagem || ''),
    destaque: Boolean(product.destaque),
    disponivel: product.disponivel !== false,
    ordem: Number(product.ordem) || index + 1,
  };
}

function ensureArray(key, fallback, normalizer) {
  const stored = readStorage(KEYS[key] || key, null);
  if (Array.isArray(stored)) {
    return stored.map(normalizer);
  }
  writeStorage(KEYS[key] || key, fallback);
  return clone(fallback);
}

export function initStore() {
  if (!readStorage(KEYS.settings, null)) writeStorage(KEYS.settings, clone(DEFAULT_SETTINGS));
  if (!readStorage(KEYS.categories, null)) writeStorage(KEYS.categories, clone(DEFAULT_CATEGORIES));
  if (!readStorage(KEYS.products, null)) writeStorage(KEYS.products, clone(DEFAULT_PRODUCTS));
  if (!readStorage(KEYS.orders, null)) writeStorage(KEYS.orders, []);
  if (!readStorage(KEYS.ui, null)) {
    writeStorage(KEYS.ui, {
      cart: {},
      deliveryType: 'delivery',
      locationUrl: '',
      lastOrderId: null,
    });
  }
}

export async function syncOrdersFromRemote() {
  const remoteOrders = await fetchRemoteOrders();
  if (!Array.isArray(remoteOrders)) return getOrders();

  writeStorage(KEYS.orders, remoteOrders);
  return remoteOrders;
}

export function getSettings() {
  return {
    ...DEFAULT_SETTINGS,
    ...readStorage(KEYS.settings, {}),
  };
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  writeStorage(KEYS.settings, next);
  return next;
}

export function getCategories() {
  return ensureArray(KEYS.categories, DEFAULT_CATEGORIES, normalizeCategory)
    .filter((category) => category.ativo)
    .sort((a, b) => a.ordem - b.ordem);
}

export function getAllCategories() {
  return ensureArray(KEYS.categories, DEFAULT_CATEGORIES, normalizeCategory)
    .sort((a, b) => a.ordem - b.ordem);
}

export function saveCategories(categories) {
  writeStorage(KEYS.categories, categories.map(normalizeCategory));
}

export function deleteCategory(id) {
  const categories = getAllCategories().filter((category) => Number(category.id) !== Number(id));
  saveCategories(categories);
}

export function getProducts() {
  return ensureArray(KEYS.products, DEFAULT_PRODUCTS, normalizeProduct)
    .filter((product) => product.disponivel)
    .sort((a, b) => a.ordem - b.ordem);
}

export function getAllProducts() {
  return ensureArray(KEYS.products, DEFAULT_PRODUCTS, normalizeProduct)
    .sort((a, b) => a.ordem - b.ordem);
}

export function saveProducts(products) {
  writeStorage(KEYS.products, products.map(normalizeProduct));
}

export function deleteProduct(id) {
  const products = getAllProducts().filter((product) => Number(product.id) !== Number(id));
  saveProducts(products);
}

export function getOrders() {
  return readStorage(KEYS.orders, []);
}

export function saveOrders(orders) {
  writeStorage(KEYS.orders, orders);
  void pushRemoteOrders(orders);
}

export function getOrderById(id) {
  return getOrders().find((order) => Number(order.id) === Number(id)) || null;
}

export function saveOrder(order) {
  const orders = getOrders();
  orders.unshift(order);
  saveOrders(orders);
  return order;
}

export function updateOrder(id, updater) {
  const orders = getOrders();
  const index = orders.findIndex((order) => Number(order.id) === Number(id));
  if (index === -1) return null;
  const nextOrder = typeof updater === 'function' ? updater({ ...orders[index] }) : { ...orders[index], ...updater };
  orders[index] = nextOrder;
  saveOrders(orders);
  return nextOrder;
}

export function getUiState() {
  return {
    cart: {},
    deliveryType: 'delivery',
    locationUrl: '',
    lastOrderId: null,
    ...readStorage(KEYS.ui, {}),
  };
}

export function saveUiState(partial) {
  const next = { ...getUiState(), ...partial };
  writeStorage(KEYS.ui, next);
  return next;
}

export function resetStore() {
  writeStorage(KEYS.settings, clone(DEFAULT_SETTINGS));
  writeStorage(KEYS.categories, clone(DEFAULT_CATEGORIES));
  writeStorage(KEYS.products, clone(DEFAULT_PRODUCTS));
  writeStorage(KEYS.orders, []);
  writeStorage(KEYS.ui, {
    cart: {},
    deliveryType: 'delivery',
    locationUrl: '',
    lastOrderId: null,
  });
}

export { KEYS as STORE_KEYS };
