(function () {
  const utils = window.AutoAtendimentoUtils || {};
  const escapeHtml = typeof utils.escapeHtml === 'function'
    ? utils.escapeHtml
    : (value = '') => String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const formatMoney = typeof utils.formatCurrency === 'function'
    ? utils.formatCurrency
    : (value) => {
      const number = Number(value) || 0;
      return number.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      });
    };

  function getAndroidBridge() {
    const candidates = [
      window.AndroidPrinter,
      window.AndroidBridge,
      window.WebViewBridge,
      window.Android,
    ];

    return candidates.find((bridge) => bridge && typeof bridge === 'object') || null;
  }

  function callBridgeMethod(bridge, methodNames, payload) {
    if (!bridge) return false;

    const jsonPayload = JSON.stringify(payload);
    for (const methodName of methodNames) {
      if (typeof bridge[methodName] !== 'function') continue;
      try {
        bridge[methodName](jsonPayload);
        return true;
      } catch (error) {
        // Try the next bridge method.
      }
    }

    return false;
  }

  function normalizeItems(items = []) {
    return items.map((item) => {
      const quantity = Number(item.quantidade || item.qty || 0);
      const price = Number(item.preco) || 0;
      return {
        nome: String(item.nome || 'Item'),
        quantidade: quantity,
        preco: price,
        subtotal: price * quantity,
      };
    });
  }

  function buildPrintPayloadFromOrder(order = {}, settings = {}) {
    const items = normalizeItems(Array.isArray(order.itens) ? order.itens : []);
    const total = Number(order.total) || items.reduce((sum, item) => sum + item.subtotal, 0);

    return {
      settings,
      orderId: order.id || null,
      customer: order.nome_cliente || 'Cliente',
      payment: order.forma_pagamento || '',
      changeFor: Number(order.troco_para) || null,
      deliveryType: order.tipo_entrega || 'delivery',
      mesa: order.mesa || null,
      address: {
        rua: order.rua || '',
        numero: order.numero || '',
        bairro: order.bairro || '',
        complemento: order.complemento || '',
        referencia: order.referencia || '',
      },
      locationUrl: order.localizacao_url || '',
      observations: order.observacoes || '',
      items,
      total,
    };
  }

  function buildLines(items = []) {
    return items.map((item) => `
      <div class="line">
        <span class="line-name">${escapeHtml(item.nome || 'Item')}</span>
        <span class="line-qty">x${Number(item.quantidade || item.qty || 0)}</span>
        <span class="line-price">${formatMoney((Number(item.preco) || 0) * (Number(item.quantidade || item.qty) || 0))}</span>
      </div>
    `).join('');
  }

  function buildReceiptText(data = {}) {
    const settings = data.settings || {};
    const items = normalizeItems(Array.isArray(data.items) ? data.items : []);
    const total = Number(data.total) || items.reduce((sum, item) => sum + item.subtotal, 0);
    const title = settings.site_nome || 'Auto Atendimento';
    const deliveryLabel = data.deliveryType === 'retirada' ? 'Retirada no local' : 'Delivery';
    const payment = data.payment || '';
    const troco = data.changeFor ? `Troco para: ${formatMoney(data.changeFor)}` : '';
    const mesa = data.mesa ? `Mesa ${data.mesa}` : '';
    const address = data.address || {};

    const lines = [
      title,
      'Comanda térmica',
      mesa,
      `Cliente: ${data.customer || 'Cliente'}`,
      `Pagamento: ${payment}`,
      `Entrega: ${deliveryLabel}`,
      troco,
      data.observations ? `Observações: ${data.observations}` : '',
      address.rua || address.bairro || address.referencia ? 'Endereço' : '',
      address.rua ? `${address.rua}${address.numero ? `, ${address.numero}` : ''}` : '',
      address.bairro || '',
      address.complemento || '',
      address.referencia || '',
      'Itens',
      ...items.map((item) => `${item.nome} x${item.quantidade} - ${formatMoney(item.subtotal)}`),
      `Total: ${formatMoney(total)}`,
      data.orderId ? `Pedido #${data.orderId}` : '',
      data.locationUrl ? `Localização: ${data.locationUrl}` : '',
    ];

    return lines.filter(Boolean).join('\n');
  }

  function buildAndroidPayload(data = {}) {
    const items = normalizeItems(Array.isArray(data.items) ? data.items : []);
    const total = Number(data.total) || items.reduce((sum, item) => sum + item.subtotal, 0);
    const address = data.address || {};

    return {
      app: {
        name: 'Auto Atendimento',
        platform: 'android-webview',
      },
      orderId: data.orderId || null,
      customer: data.customer || 'Cliente',
      payment: data.payment || '',
      changeFor: Number(data.changeFor) || null,
      deliveryType: data.deliveryType || 'delivery',
      mesa: data.mesa || null,
      address: {
        rua: address.rua || '',
        numero: address.numero || '',
        bairro: address.bairro || '',
        complemento: address.complemento || '',
        referencia: address.referencia || '',
      },
      observations: data.observations || '',
      locationUrl: data.locationUrl || '',
      total,
      items,
      receiptText: buildReceiptText({ ...data, items, total }),
      timestamp: new Date().toISOString(),
    };
  }

  function printViaAndroidBridge(data = {}) {
    const bridge = getAndroidBridge();
    if (!bridge) return false;

    const payload = buildAndroidPayload(data);
    return callBridgeMethod(bridge, ['printReceipt', 'printThermalReceipt', 'imprimirComanda', 'printOrder', 'sendPrintJob'], payload);
  }

  function printOrderOnAndroid(order = {}, settings = {}) {
    const bridge = getAndroidBridge();
    if (!bridge) return false;

    return printViaAndroidBridge(buildPrintPayloadFromOrder(order, settings));
  }

  function buildThermalReceipt(data = {}) {
    const settings = data.settings || {};
    const items = normalizeItems(Array.isArray(data.items) ? data.items : []);
    const total = Number(data.total) || items.reduce((sum, item) => sum + item.subtotal, 0);
    const title = settings.site_nome || 'Auto Atendimento';
    const address = data.address || {};
    const deliveryLabel = data.deliveryType === 'retirada' ? 'Retirada no local' : 'Delivery';
    const payment = data.payment || '';
    const troco = data.changeFor ? `Troco para: ${formatMoney(data.changeFor)}` : '';
    const mesa = data.mesa ? `Mesa ${data.mesa}` : '';

    return `
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Comanda</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 0; padding: 12px; width: 280px; color: #111; }
            .sheet { width: 100%; }
            .title { text-align: center; font-size: 18px; font-weight: 700; margin-bottom: 4px; }
            .sub { text-align: center; font-size: 11px; margin-bottom: 10px; color: #444; }
            .meta { font-size: 11px; line-height: 1.45; margin-bottom: 8px; }
            .divider { border-top: 1px dashed #999; margin: 8px 0; }
            .line { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; font-size: 11px; padding: 4px 0; }
            .line-name { font-weight: 600; }
            .line-qty { color: #555; }
            .line-price { text-align: right; white-space: nowrap; font-weight: 700; }
            .total { display: flex; justify-content: space-between; font-weight: 700; font-size: 13px; margin-top: 8px; }
            .footer { margin-top: 10px; font-size: 10px; color: #444; line-height: 1.4; }
            .address { margin-top: 6px; }
            @media print { body { width: 280px; } }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div class="title">${escapeHtml(title)}</div>
            <div class="sub">Comanda térmica</div>
            <div class="meta">
              ${mesa ? `<div>${escapeHtml(mesa)}</div>` : ''}
              <div>Cliente: ${escapeHtml(data.customer || 'Cliente')}</div>
              <div>Pagamento: ${escapeHtml(payment)}</div>
              <div>Entrega: ${escapeHtml(deliveryLabel)}</div>
              ${troco ? `<div>${escapeHtml(troco)}</div>` : ''}
            </div>
            ${data.observations ? `<div class="meta"><strong>Observações:</strong> ${escapeHtml(data.observations)}</div>` : ''}
            ${address && (address.rua || address.bairro || address.referencia) ? `
              <div class="meta address">
                <strong>Endereço</strong><br>
                ${address.rua ? `${escapeHtml(address.rua)}${address.numero ? `, ${escapeHtml(address.numero)}` : ''}<br>` : ''}
                ${address.bairro ? `${escapeHtml(address.bairro)}<br>` : ''}
                ${address.complemento ? `${escapeHtml(address.complemento)}<br>` : ''}
                ${address.referencia ? `${escapeHtml(address.referencia)}<br>` : ''}
              </div>
            ` : ''}
            <div class="divider"></div>
            ${buildLines(items)}
            <div class="divider"></div>
            <div class="total">
              <span>Total</span>
              <span>${formatMoney(total)}</span>
            </div>
            <div class="footer">
              ${data.orderId ? `<div>Pedido #${escapeHtml(data.orderId)}</div>` : ''}
              ${data.locationUrl ? `<div>Localização: ${escapeHtml(data.locationUrl)}</div>` : ''}
            </div>
          </div>
        </body>
      </html>
    `;
  }

  function supportsNativePrint() {
    return Boolean(getAndroidBridge());
  }

  function printThermalReceipt(data = {}, options = {}) {
    if (!options.forceBrowser && printViaAndroidBridge(data)) {
      return true;
    }

    const html = buildThermalReceipt(data);
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    frame.style.opacity = '0';
    frame.style.pointerEvents = 'none';
    frame.srcdoc = html;

    const cleanup = () => {
      setTimeout(() => {
        try {
          frame.remove();
        } catch (error) {
          // Ignore cleanup errors.
        }
      }, 1000);
    };

    frame.onload = () => {
      try {
        const frameWindow = frame.contentWindow;
        if (!frameWindow) {
          cleanup();
          return;
        }
        frameWindow.focus();
        frameWindow.print();
      } catch (error) {
        alert('Não foi possível abrir a impressão do navegador.');
      } finally {
        cleanup();
      }
    };

    if (!document.body) {
      alert('A página ainda não terminou de carregar.');
      return false;
    }

    document.body.appendChild(frame);

    return true;
  }

  window.AutoAtendimentoPrinter = {
    buildThermalReceipt,
    buildAndroidPayload,
    buildPrintPayloadFromOrder,
    buildReceiptText,
    printThermalReceipt,
    printOrderOnAndroid,
    supportsNativePrint,
  };
})();
