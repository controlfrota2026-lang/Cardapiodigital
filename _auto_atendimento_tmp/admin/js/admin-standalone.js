(function () {
  const PREFIX = 'auto-atendimento';
  const KEYS = {
    settings: 'settings',
    categories: 'categories',
    products: 'products',
    orders: 'orders',
    ui: 'ui',
  };

  const DEFAULT_SETTINGS = {
    site_nome: 'Auto Atendimento',
    site_subtitulo: 'Menu Digital',
    site_tel: '(62) 9 9264-4522',
    site_whatsapp: '5562992644522',
    site_url_base: '',
    whatsapp_msg: 'Olá! Gostaria de fazer meu pedido.',
    endereco: '',
    horario_funcionamento: '',
    taxa_entrega: 0,
    cor_principal: '#D0021B',
    cor_secundaria: '#1A7A3C',
    texto_rodape: 'Auto Atendimento',
    impressao_automatica_android: true,
    logo_url: '',
  };

  function getStorage() {
    try {
      return window.localStorage || null;
    } catch (error) {
      return null;
    }
  }

  function fullKey(key) {
    return `${PREFIX}:${key}`;
  }

  function safeParse(raw, fallback) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    try {
      return JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function read(key, fallback) {
    const storage = getStorage();
    if (!storage) return fallback;
    try {
      return safeParse(storage.getItem(fullKey(key)), fallback);
    } catch (error) {
      return fallback;
    }
  }

  function write(key, value) {
    const storage = getStorage();
    if (!storage) return false;
    try {
      storage.setItem(fullKey(key), JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clone(value) {
    return safeParse(JSON.stringify(value), value);
  }

  function getSettings() {
    return { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) };
  }

  function saveSettings(partial) {
    const next = { ...getSettings(), ...partial };
    write(KEYS.settings, next);
    return next;
  }

  function resetStore() {
    write(KEYS.settings, clone(DEFAULT_SETTINGS));
    write(KEYS.categories, []);
    write(KEYS.products, []);
    write(KEYS.orders, []);
    write(KEYS.ui, { cart: {}, deliveryType: 'delivery', locationUrl: '', lastOrderId: null });
  }

  function getCategories() {
    const categories = read(KEYS.categories, []);
    return Array.isArray(categories) ? categories : [];
  }

  function getProducts() {
    const products = read(KEYS.products, []);
    return Array.isArray(products) ? products : [];
  }

  function getOrders() {
    const orders = read(KEYS.orders, []);
    return Array.isArray(orders) ? orders : [];
  }

  function applyTheme(settings) {
    const root = document.documentElement;
    root.style.setProperty('--red', settings.cor_principal || '#D0021B');
    root.style.setProperty('--green', settings.cor_secundaria || '#1A7A3C');
    document.title = `Admin - ${settings.site_nome || 'Auto Atendimento'}`;
  }

  function defaultCardapioUrl() {
    if (window.location.protocol === 'file:') {
      return '';
    }
    try {
      return new URL('../', window.location.href).href;
    } catch (error) {
      return '';
    }
  }

  function fillForm(settings) {
    const phone = settings.site_whatsapp || settings.site_tel || '';
    const fields = ['site_nome', 'logo_url', 'site_url_base', 'site_whatsapp', 'site_tel', 'whatsapp_msg', 'endereco', 'horario_funcionamento', 'taxa_entrega', 'cor_principal', 'cor_secundaria', 'texto_rodape'];
    fields.forEach((name) => {
      const el = document.getElementById(name);
      if (!el) return;
      if (name === 'site_whatsapp' || name === 'site_tel') {
        el.value = phone;
      } else if (name === 'site_url_base') {
        el.value = settings.site_url_base || defaultCardapioUrl();
      } else {
        el.value = settings[name] ?? '';
      }
    });

    const autoPrint = document.getElementById('impressao_automatica_android');
    if (autoPrint) {
      autoPrint.checked = settings.impressao_automatica_android !== false;
    }
  }

  function updatePreview(settings) {
    const phone = settings.site_whatsapp || settings.site_tel || '';
    const map = {
      previewName: settings.site_nome || 'Auto Atendimento',
      previewSubtitle: settings.whatsapp_msg || 'Menu Digital',
      previewPhone: phone ? `WhatsApp ${phone}` : '',
      previewAddress: settings.endereco || '',
      previewHours: settings.horario_funcionamento || '',
      previewBase: settings.site_url_base ? `Cardápio: ${settings.site_url_base}` : '',
      previewFooter: settings.texto_rodape || 'Auto Atendimento',
    };

    Object.entries(map).forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    });
  }

  function updateStats() {
    const categories = getCategories().length;
    const products = getProducts().length;
    const orders = getOrders().length;

    const c = document.getElementById('statCategories');
    const p = document.getElementById('statProducts');
    const o = document.getElementById('statOrders');
    if (c) c.textContent = categories;
    if (p) p.textContent = products;
    if (o) o.textContent = orders;
  }

  function readForm() {
    const get = (id) => document.getElementById(id)?.value?.trim() || '';
    const whatsapp = get('site_whatsapp');
    const siteUrlBase = get('site_url_base') || defaultCardapioUrl();
    return {
      site_nome: get('site_nome'),
      logo_url: get('logo_url'),
      site_url_base: siteUrlBase,
      site_whatsapp: whatsapp,
      site_tel: whatsapp,
      whatsapp_msg: get('whatsapp_msg'),
      endereco: get('endereco'),
      horario_funcionamento: get('horario_funcionamento'),
      taxa_entrega: Number(document.getElementById('taxa_entrega')?.value || 0),
      cor_principal: get('cor_principal'),
      cor_secundaria: get('cor_secundaria'),
      texto_rodape: get('texto_rodape'),
      impressao_automatica_android: Boolean(document.getElementById('impressao_automatica_android')?.checked),
    };
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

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

  function bindForm() {
    const form = document.getElementById('settingsForm');
    const notice = document.getElementById('noticeSaved');
    const logoFile = document.getElementById('logo_file');
    const whatsappInput = document.getElementById('site_whatsapp');
    const phoneInput = document.getElementById('site_tel');

    const syncPhone = (value) => {
      if (phoneInput) phoneInput.value = value;
      if (whatsappInput && whatsappInput.value !== value) whatsappInput.value = value;
    };

    whatsappInput?.addEventListener('input', () => {
      syncPhone(whatsappInput.value);
    });

    logoFile?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const dataUrl = await fileToDataUrl(file);
      const logoUrlEl = document.getElementById('logo_url');
      if (logoUrlEl) logoUrlEl.value = dataUrl;
    });

    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      if (whatsappInput) syncPhone(whatsappInput.value.trim());
      const next = saveSettings(readForm());
      applyTheme(next);
      updatePreview(next);
      updateStats();
      if (notice) {
        notice.classList.add('show');
        window.setTimeout(() => notice.classList.remove('show'), 2500);
      }
    });

    document.getElementById('btnReset')?.addEventListener('click', () => {
      resetStore();
      const settings = getSettings();
      fillForm(settings);
      if (whatsappInput) syncPhone(whatsappInput.value);
      applyTheme(settings);
      updatePreview(settings);
      updateStats();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!read(KEYS.settings, null)) write(KEYS.settings, clone(DEFAULT_SETTINGS));
    if (!read(KEYS.categories, null)) write(KEYS.categories, []);
    if (!read(KEYS.products, null)) write(KEYS.products, []);
    if (!read(KEYS.orders, null)) write(KEYS.orders, []);
    if (!read(KEYS.ui, null)) write(KEYS.ui, { cart: {}, deliveryType: 'delivery', locationUrl: '', lastOrderId: null });

    bindSidebar();
    bindForm();
    const settings = getSettings();
    const urlField = document.getElementById('site_url_base');
    if (urlField && !urlField.value.trim()) {
      urlField.value = settings.site_url_base || defaultCardapioUrl();
    }
    fillForm(settings);
    applyTheme(settings);
    updatePreview(settings);
    updateStats();
  });
})();
