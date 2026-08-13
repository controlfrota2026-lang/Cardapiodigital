import { getSettings, initStore } from '../../assets/js/modules/store.js';
import { escapeHtml } from '../../assets/js/modules/utils.js';
import { generateQrSvg } from '../../assets/js/modules/qr.js';

let currentBaseUrl = '';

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

function defaultBaseUrl() {
  const settings = getSettings();
  const configured = String(settings.site_url_base || '').trim();

  if (configured) {
    try {
      return new URL(configured, window.location.href).href;
    } catch (error) {
      return configured;
    }
  }

  if (window.location.protocol !== 'file:' && window.location.origin && window.location.origin !== 'null') {
    return new URL('../', window.location.href).href;
  }

  return new URL('../', window.location.href).href;
}

function montarLink(base, mesa) {
  const url = new URL(base, window.location.href);
  url.searchParams.set('mesa', String(mesa));
  return url.href;
}

function cardTemplate(mesa, link, svg) {
  return `
    <article class="qr-item">
      <h3>Mesa ${mesa}</h3>
      <div class="qr-svg">${svg}</div>
      <div class="qr-link">${escapeHtml(link)}</div>
      <div class="qr-buttons">
        <button type="button" data-copy="${escapeHtml(link)}">Copiar</button>
        <button type="button" data-open="${escapeHtml(link)}">Abrir</button>
      </div>
    </article>
  `;
}

function printCardTemplate(mesa, link, svg) {
  return `
    <div class="print-card">
      <div class="print-card-inner">
        <div class="print-title">${escapeHtml(getSettings().site_nome || 'Auto Atendimento')}</div>
        <div class="print-sub">Aponte a câmera para acessar o cardápio</div>
        <div class="print-mesa">MESA ${mesa}</div>
        <div>${svg}</div>
        <div class="print-sub">${escapeHtml(link)}</div>
      </div>
    </div>
  `;
}

function renderQrCodes() {
  const initial = Number(document.getElementById('mesaInicial')?.value || 1);
  const final = Number(document.getElementById('mesaFinal')?.value || initial);
  const inputBase = document.getElementById('urlCardapio');
  const base = (inputBase?.value || '').trim() || defaultBaseUrl();
  currentBaseUrl = base;

  if (initial > final) {
    alert('A mesa inicial deve ser menor ou igual à mesa final.');
    return;
  }

  if (final - initial > 100) {
    alert('Gere no máximo 100 mesas por vez.');
    return;
  }

  const info = document.getElementById('qrInfo');
  if (info) {
    info.textContent = `Base atual: ${base}`;
  }

  const grid = document.getElementById('qrGrid');
  const sheet = document.getElementById('qrPrintSheet');
  if (grid) grid.innerHTML = '';
  if (sheet) sheet.innerHTML = '';

  const items = [];
  const printItems = [];

  for (let mesa = initial; mesa <= final; mesa += 1) {
    const link = montarLink(base, mesa);
    const svg = generateQrSvg(link, { scale: 5, fg: '#111111', bg: '#ffffff' });
    items.push(cardTemplate(mesa, link, svg));
    printItems.push(printCardTemplate(mesa, link, svg));
  }

  if (grid) grid.innerHTML = items.join('');
  if (sheet) sheet.innerHTML = printItems.join('');

  bindCardActions();
}

function bindCardActions() {
  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const text = button.getAttribute('data-copy') || '';
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copiado';
        window.setTimeout(() => { button.textContent = 'Copiar'; }, 1200);
      } catch (error) {
        window.prompt('Copie o link abaixo:', text);
      }
    });
  });

  document.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', () => {
      const text = button.getAttribute('data-open') || '';
      window.open(text, '_blank', 'noopener,noreferrer');
    });
  });
}

function bindControls() {
  document.getElementById('btnGerar')?.addEventListener('click', (event) => {
    event.preventDefault();
    renderQrCodes();
  });

  document.getElementById('btnImprimir')?.addEventListener('click', () => {
    window.print();
  });

  document.getElementById('btnCopiarBase')?.addEventListener('click', async () => {
    const base = currentBaseUrl || (document.getElementById('urlCardapio')?.value.trim() || defaultBaseUrl());
    try {
      await navigator.clipboard.writeText(base);
      alert('URL base copiada.');
    } catch (error) {
      window.prompt('Copie a URL base abaixo:', base);
    }
  });
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('DOMContentLoaded', () => {
    if (!window.AutoAtendimentoAdminAuth?.require({
      pageTitle: 'QR Codes - Auto Atendimento',
      subtitle: 'Faça login para gerar QR Codes.',
    })) {
      return;
    }
    initStore();
    bindSidebar();
    bindControls();

    const settings = getSettings();
    const urlField = document.getElementById('urlCardapio');
    if (urlField) {
      urlField.value = defaultBaseUrl();
      urlField.placeholder = defaultBaseUrl();
    }

    const title = document.querySelector('.qr-hero p');
    if (title && settings.site_nome) {
      title.textContent = `Crie cartões de mesa para ${settings.site_nome} sem dependências externas.`;
    }

    renderQrCodes();
  });
}
