import {
  deleteCategory,
  deleteProduct,
  getAllCategories,
  getAllProducts,
  initStore,
  resetStore,
  saveCategories,
  saveProducts,
} from '../../assets/js/modules/store.js';
import { escapeHtml, formatCurrency, slugify } from '../../assets/js/modules/utils.js';

let activeTab = 'categories';
const MAX_IMAGE_EDGE = 720;
const IMAGE_OUTPUT_QUALITY = 0.74;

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

function normalizeSlugFallback(value) {
  return slugify(value || '');
}

function showMessage(id, text, type = 'notice') {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = type === 'warning' ? 'warning show' : 'notice show';
  window.setTimeout(() => {
    el.className = type === 'warning' ? 'warning' : 'notice';
  }, 3000);
}

function currentCategories() {
  return getAllCategories();
}

function currentProducts() {
  return getAllProducts();
}

function normalizeOrderValue(value, fallback = 0) {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  const number = Number(text);
  return Number.isFinite(number) ? number : fallback;
}

function fillCategorySelects() {
  const categories = currentCategories();
  const productCategory = document.getElementById('product_categoria');
  const filterCategory = document.getElementById('productFilterCategory');
  const options = [
    '<option value="">Selecione...</option>',
    ...categories.map((category) => `<option value="${category.id}">${escapeHtml(category.icone || '📋')} ${escapeHtml(category.nome)}</option>`),
  ].join('');

  if (productCategory) productCategory.innerHTML = options;
  if (filterCategory) {
    filterCategory.innerHTML = [
      '<option value="all">Todas as categorias</option>',
      ...categories.map((category) => `<option value="${category.id}">${escapeHtml(category.icone || '📋')} ${escapeHtml(category.nome)}</option>`),
    ].join('');
  }
}

function renderCategoryTable() {
  const tbody = document.getElementById('categoryTableBody');
  if (!tbody) return;

  const categories = currentCategories();
  const products = currentProducts();

  tbody.innerHTML = categories.map((category) => {
    const total = products.filter((product) => Number(product.id_categoria) === Number(category.id)).length;
    const status = category.ativo ? '<span class="badge ok">Ativa</span>' : '<span class="badge warn">Inativa</span>';
    return `
      <tr>
        <td>${Number(category.ordem) || 0}</td>
        <td>${escapeHtml(category.icone || '📋')}</td>
        <td>
          <strong>${escapeHtml(category.nome)}</strong>
          ${category.descricao ? `<div class="muted">${escapeHtml(category.descricao)}</div>` : ''}
        </td>
        <td><span class="badge neutral">${escapeHtml(category.slug || '')}</span></td>
        <td>${total}</td>
        <td>${status}</td>
        <td>
          <div class="actions-inline">
            <button type="button" data-edit-category="${category.id}">Editar</button>
            <button type="button" data-toggle-category="${category.id}">${category.ativo ? 'Desativar' : 'Ativar'}</button>
            <button type="button" data-delete-category="${category.id}">Excluir</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderProductTable() {
  const tbody = document.getElementById('productTableBody');
  if (!tbody) return;

  const categories = currentCategories();
  const search = document.getElementById('productSearch')?.value.trim().toLowerCase() || '';
  const filterCategory = document.getElementById('productFilterCategory')?.value || 'all';

  const items = currentProducts().filter((product) => {
    const matchesSearch = !search
      || product.nome.toLowerCase().includes(search)
      || (product.descricao || '').toLowerCase().includes(search)
      || (product.ingredientes || '').toLowerCase().includes(search);
    const matchesCategory = filterCategory === 'all' || String(product.id_categoria) === String(filterCategory);
    return matchesSearch && matchesCategory;
  });

  tbody.innerHTML = items.map((product) => {
    const category = categories.find((item) => Number(item.id) === Number(product.id_categoria));
    const image = product.imagem
      ? `<img class="thumb" src="${escapeHtml(product.imagem)}" alt="${escapeHtml(product.nome)}">`
      : '<div class="thumb" style="display:grid;place-items:center;">🍔</div>';
    const status = product.disponivel ? '<span class="badge ok">Disponível</span>' : '<span class="badge warn">Indisponível</span>';
    const destaque = product.destaque ? '<span class="badge ok">Destaque</span>' : '<span class="badge neutral">Normal</span>';

    return `
      <tr>
        <td>${image}</td>
        <td>
          <strong>${escapeHtml(product.nome)}</strong>
          ${product.descricao ? `<div class="muted">${escapeHtml(product.descricao)}</div>` : ''}
        </td>
        <td>${category ? `${escapeHtml(category.icone || '📋')} ${escapeHtml(category.nome)}` : '-'}</td>
        <td>${formatCurrency(product.preco)}</td>
        <td>${status}</td>
        <td>${destaque}</td>
        <td>
          <div class="actions-inline">
            <button type="button" data-edit-product="${product.id}">Editar</button>
            <button type="button" data-toggle-product="${product.id}">${product.disponivel ? 'Indisponível' : 'Reativar'}</button>
            <button type="button" data-feature-product="${product.id}">${product.destaque ? 'Remover destaque' : 'Destacar'}</button>
            <button type="button" data-delete-product="${product.id}">Excluir</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function clearCategoryForm() {
  document.getElementById('category_id').value = '';
  document.getElementById('category_nome').value = '';
  document.getElementById('category_slug').value = '';
  document.getElementById('category_icone').value = '📋';
  document.getElementById('category_descricao').value = '';
  document.getElementById('category_ativo').checked = true;
  document.getElementById('category_ordem').value = 0;
}

function clearProductForm() {
  document.getElementById('product_id').value = '';
  document.getElementById('product_nome').value = '';
  document.getElementById('product_categoria').value = '';
  document.getElementById('product_preco').value = '';
  document.getElementById('product_descricao').value = '';
  document.getElementById('product_ingredientes').value = '';
  document.getElementById('product_image_url').value = '';
  document.getElementById('product_image_file').value = '';
  document.getElementById('product_ordem').value = 0;
  document.getElementById('product_disponivel').value = '1';
  document.getElementById('product_destaque').value = '0';
  renderProductPreview('');
}

function renderProductPreview(src) {
  const preview = document.getElementById('productPreview');
  if (!preview) return;
  if (!src) {
    preview.innerHTML = '<span>Sem imagem</span>';
  } else {
    preview.innerHTML = `<img src="${escapeHtml(src)}" alt="Pré-visualização">`;
  }
}

function populateCategoryForm(category) {
  document.getElementById('category_id').value = category.id;
  document.getElementById('category_nome').value = category.nome || '';
  document.getElementById('category_slug').value = category.slug || '';
  document.getElementById('category_icone').value = category.icone || '📋';
  document.getElementById('category_descricao').value = category.descricao || '';
  document.getElementById('category_ativo').checked = category.ativo !== false;
  document.getElementById('category_ordem').value = Number(category.ordem) || 0;
}

function populateProductForm(product) {
  document.getElementById('product_id').value = product.id;
  document.getElementById('product_nome').value = product.nome || '';
  document.getElementById('product_categoria').value = String(product.id_categoria || '');
  document.getElementById('product_preco').value = Number(product.preco || 0).toFixed(2).replace('.', ',');
  document.getElementById('product_descricao').value = product.descricao || '';
  document.getElementById('product_ingredientes').value = product.ingredientes || '';
  document.getElementById('product_image_url').value = product.imagem || '';
  document.getElementById('product_ordem').value = Number(product.ordem) || 0;
  document.getElementById('product_disponivel').value = product.disponivel ? '1' : '0';
  document.getElementById('product_destaque').value = product.destaque ? '1' : '0';
  renderProductPreview(product.imagem || '');
}

function generateCategoryId() {
  return currentCategories().reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function generateProductId() {
  return currentProducts().reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function isProbablyImage(file) {
  return Boolean(file && typeof file.type === 'string' && file.type.startsWith('image/'));
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível carregar a imagem.'));
    };

    image.src = objectUrl;
  });
}

async function fileToOptimizedDataUrl(file) {
  if (!file) return '';

  if (!isProbablyImage(file)) {
    return fileToDataUrl(file);
  }

  try {
    const image = await loadImageFromFile(file);
    const width = image.naturalWidth || image.width || 1;
    const height = image.naturalHeight || image.height || 1;
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return fileToDataUrl(file);
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

    const webpDataUrl = canvas.toDataURL('image/webp', IMAGE_OUTPUT_QUALITY);
    if (webpDataUrl.startsWith('data:image/webp')) {
      return webpDataUrl;
    }

    return canvas.toDataURL('image/jpeg', IMAGE_OUTPUT_QUALITY);
  } catch (error) {
    return fileToDataUrl(file);
  }
}

function saveCategory() {
  const id = Number(document.getElementById('category_id').value || 0);
  const nome = document.getElementById('category_nome').value.trim();
  let slug = document.getElementById('category_slug').value.trim();
  const icone = document.getElementById('category_icone').value.trim() || '📋';
  const descricao = document.getElementById('category_descricao').value.trim();
  const ativo = document.getElementById('category_ativo').checked;
  const ordem = Number(document.getElementById('category_ordem').value || 0);

  if (!nome) {
    showMessage('categoryWarning', 'Informe o nome da categoria.', 'warning');
    return;
  }

  if (!slug) slug = normalizeSlugFallback(nome);

  const categories = currentCategories();
  const duplicate = categories.find((category) => category.slug === slug && Number(category.id) !== id);
  if (duplicate) {
    showMessage('categoryWarning', 'Já existe uma categoria com este slug.', 'warning');
    return;
  }

  if (id > 0) {
    const index = categories.findIndex((category) => Number(category.id) === id);
    if (index >= 0) {
      categories[index] = {
        ...categories[index],
        nome,
        slug,
        icone,
        descricao,
        ativo,
        ordem: normalizeOrderValue(ordem, categories[index].ordem),
      };
    }
  } else {
    categories.push({
      id: generateCategoryId(),
      nome,
      slug,
      icone,
      descricao,
      ativo,
      ordem: normalizeOrderValue(ordem, categories.length + 1),
    });
  }

  saveCategories(categories);
  renderAll();
  clearCategoryForm();
  showMessage('categoryNotice', 'Categoria salva com sucesso.');
}

async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function saveProduct() {
  const id = Number(document.getElementById('product_id').value || 0);
  const nome = document.getElementById('product_nome').value.trim();
  const id_categoria = Number(document.getElementById('product_categoria').value || 0);
  const precoText = document.getElementById('product_preco').value.trim();
  const descricao = document.getElementById('product_descricao').value.trim();
  const ingredientes = document.getElementById('product_ingredientes').value.trim();
  const imageUrl = document.getElementById('product_image_url').value.trim();
  const imageFile = document.getElementById('product_image_file').files?.[0];
  const ordem = Number(document.getElementById('product_ordem').value || 0);
  const disponivel = document.getElementById('product_disponivel').value === '1';
  const destaque = document.getElementById('product_destaque').value === '1';

  if (!nome) {
    showMessage('productWarning', 'Informe o nome do produto.', 'warning');
    return;
  }
  if (!id_categoria) {
    showMessage('productWarning', 'Selecione uma categoria.', 'warning');
    return;
  }
  if (!precoText) {
    showMessage('productWarning', 'Informe o preço.', 'warning');
    return;
  }

  const preco = Number(precoText.replace(/\./g, '').replace(',', '.'));
  if (!(preco > 0)) {
    showMessage('productWarning', 'Informe um preço válido.', 'warning');
    return;
  }

  let imagem = imageUrl;
  if (imageFile) {
    imagem = await fileToOptimizedDataUrl(imageFile);
  }

  const products = currentProducts();
  if (id > 0) {
    const index = products.findIndex((product) => Number(product.id) === id);
    if (index >= 0) {
      products[index] = {
        ...products[index],
        nome,
        id_categoria,
        preco,
        descricao,
        ingredientes,
        imagem,
        ordem: normalizeOrderValue(ordem, products[index].ordem),
        disponivel,
        destaque,
      };
    }
  } else {
    products.push({
      id: generateProductId(),
      id_categoria,
      nome,
      slug: normalizeSlugFallback(nome),
      preco,
      descricao,
      ingredientes,
      imagem,
      ordem: normalizeOrderValue(ordem, products.length + 1),
      disponivel,
      destaque,
    });
  }

  saveProducts(products);
  renderAll();
  clearProductForm();
  showMessage('productNotice', 'Produto salvo com sucesso.');
}

function deleteCategoryById(id) {
  const products = currentProducts();
  const linked = products.filter((product) => Number(product.id_categoria) === Number(id)).length;
  if (linked > 0) {
    showMessage('categoryWarning', `Não é possível excluir: existem ${linked} produto(s) nesta categoria.`, 'warning');
    return;
  }

  if (!window.confirm('Excluir esta categoria?')) return;
  deleteCategory(id);
  renderAll();
  showMessage('categoryNotice', 'Categoria excluída.');
}

function toggleCategory(id) {
  const categories = currentCategories();
  const index = categories.findIndex((category) => Number(category.id) === Number(id));
  if (index < 0) return;
  categories[index].ativo = !categories[index].ativo;
  saveCategories(categories);
  renderAll();
}

function deleteProductById(id) {
  if (!window.confirm('Excluir este produto?')) return;
  deleteProduct(id);
  renderAll();
  showMessage('productNotice', 'Produto excluído.');
}

function toggleProductAvailable(id) {
  const products = currentProducts();
  const index = products.findIndex((product) => Number(product.id) === Number(id));
  if (index < 0) return;
  products[index].disponivel = !products[index].disponivel;
  saveProducts(products);
  renderAll();
}

function toggleProductFeatured(id) {
  const products = currentProducts();
  const index = products.findIndex((product) => Number(product.id) === Number(id));
  if (index < 0) return;
  products[index].destaque = !products[index].destaque;
  saveProducts(products);
  renderAll();
}

function attachTableActions() {
  document.querySelectorAll('[data-edit-category]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.getAttribute('data-edit-category'));
      const category = currentCategories().find((item) => Number(item.id) === id);
      if (category) populateCategoryForm(category);
    });
  });

  document.querySelectorAll('[data-toggle-category]').forEach((button) => {
    button.addEventListener('click', () => toggleCategory(Number(button.getAttribute('data-toggle-category'))));
  });

  document.querySelectorAll('[data-delete-category]').forEach((button) => {
    button.addEventListener('click', () => deleteCategoryById(Number(button.getAttribute('data-delete-category'))));
  });

  document.querySelectorAll('[data-edit-product]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.getAttribute('data-edit-product'));
      const product = currentProducts().find((item) => Number(item.id) === id);
      if (product) populateProductForm(product);
    });
  });

  document.querySelectorAll('[data-toggle-product]').forEach((button) => {
    button.addEventListener('click', () => toggleProductAvailable(Number(button.getAttribute('data-toggle-product'))));
  });

  document.querySelectorAll('[data-feature-product]').forEach((button) => {
    button.addEventListener('click', () => toggleProductFeatured(Number(button.getAttribute('data-feature-product'))));
  });

  document.querySelectorAll('[data-delete-product]').forEach((button) => {
    button.addEventListener('click', () => deleteProductById(Number(button.getAttribute('data-delete-product'))));
  });
}

function renderAll() {
  fillCategorySelects();
  renderCategoryTable();
  renderProductTable();
  attachTableActions();
}

function bindTabs() {
  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.addEventListener('click', () => {
      activeTab = button.getAttribute('data-tab') || 'categories';
      document.querySelectorAll('.tab-btn').forEach((tab) => tab.classList.remove('active'));
      button.classList.add('active');
      const categoryPanel = document.getElementById('categoryPanel');
      const productPanel = document.getElementById('productPanel');
      if (categoryPanel) categoryPanel.style.opacity = activeTab === 'categories' ? '1' : '.85';
      if (productPanel) productPanel.style.opacity = activeTab === 'products' ? '1' : '.85';
      if (activeTab === 'products') {
        document.getElementById('product_nome')?.focus();
      } else {
        document.getElementById('category_nome')?.focus();
      }
    });
  });
}

function bindForms() {
  document.getElementById('categoryForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    saveCategory();
  });

  document.getElementById('productForm')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    await saveProduct();
  });

  document.getElementById('btnClearCategory')?.addEventListener('click', clearCategoryForm);
  document.getElementById('btnClearProduct')?.addEventListener('click', clearProductForm);

  document.getElementById('category_nome')?.addEventListener('input', (event) => {
    const slug = document.getElementById('category_slug');
    if (slug && !slug.value.trim()) slug.value = normalizeSlugFallback(event.target.value);
  });

  document.getElementById('product_nome')?.addEventListener('input', (event) => {
    const productId = document.getElementById('product_id').value;
    if (!productId) return;
  });

  document.getElementById('product_image_file')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToOptimizedDataUrl(file);
    document.getElementById('product_image_url').value = dataUrl;
    renderProductPreview(dataUrl);
  });

  document.getElementById('productSearch')?.addEventListener('input', renderProductTable);
  document.getElementById('productFilterCategory')?.addEventListener('change', renderProductTable);

  document.getElementById('btnSeedCatalog')?.addEventListener('click', () => {
    if (!window.confirm('Restaurar o catálogo padrão?')) return;
    resetStore();
    renderAll();
    clearCategoryForm();
    clearProductForm();
  });

  document.getElementById('btnRefreshCategories')?.addEventListener('click', renderAll);
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', () => {
    if (!window.AutoAtendimentoAdminAuth?.require({
      pageTitle: 'Catálogo - Auto Atendimento',
      subtitle: 'Faça login para gerenciar categorias e produtos.',
    })) {
      return;
    }
    initStore();
    bindSidebar();
    bindTabs();
    bindForms();
    clearCategoryForm();
    clearProductForm();
    renderAll();
  });
}
