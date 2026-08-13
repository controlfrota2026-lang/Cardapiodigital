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

  function getLocalBridgeUrl() {
    const globalUrl = typeof window.AUTO_ATENDIMENTO_PRINT_BRIDGE_URL === 'string'
      ? window.AUTO_ATENDIMENTO_PRINT_BRIDGE_URL.trim()
      : '';
    return globalUrl || 'http://127.0.0.1:8765/print';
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

  function normalizePayload(data = {}) {
    const rawItems = Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.itens)
        ? data.itens
        : [];
    const items = normalizeItems(rawItems);
    const addressSource = data.address && typeof data.address === 'object'
      ? data.address
      : {
        rua: data.rua || '',
        numero: data.numero || '',
        bairro: data.bairro || '',
        complemento: data.complemento || '',
        referencia: data.referencia || '',
      };
    const address = {
      rua: String(addressSource.rua || ''),
      numero: String(addressSource.numero || ''),
      bairro: String(addressSource.bairro || ''),
      complemento: String(addressSource.complemento || ''),
      referencia: String(addressSource.referencia || ''),
    };
    const customer = String(data.customer || data.nome_cliente || 'Cliente');
    const payment = String(data.payment || data.forma_pagamento || '');
    const changeForRaw = data.changeFor ?? data.troco_para ?? null;
    const changeFor = Number(changeForRaw) || null;
    const deliveryType = String(data.deliveryType || data.tipo_entrega || 'delivery');
    const orderId = data.orderId ?? data.id ?? null;
    const locationUrl = String(data.locationUrl || data.localizacao_url || '');
    const observations = String(data.observations || data.observacoes || '');
    const total = Number(data.total) || items.reduce((sum, item) => sum + item.subtotal, 0);

    return {
      app: {
        name: String(data.app?.name || 'Auto Atendimento'),
        platform: String(data.app?.platform || 'web'),
      },
      orderId,
      id: orderId,
      customer,
      nome_cliente: customer,
      payment,
      forma_pagamento: payment,
      changeFor,
      troco_para: changeFor,
      deliveryType,
      tipo_entrega: deliveryType,
      mesa: data.mesa ?? null,
      address,
      rua: address.rua,
      numero: address.numero,
      bairro: address.bairro,
      complemento: address.complemento,
      referencia: address.referencia,
      observations,
      observacoes: observations,
      locationUrl,
      localizacao_url: locationUrl,
      total,
      items,
      itens: items,
      receiptText: String(data.receiptText || ''),
      timestamp: String(data.timestamp || new Date().toISOString()),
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
    const payload = normalizePayload(data);
    const title = settings.site_nome || 'Auto Atendimento';
    const deliveryLabel = payload.deliveryType === 'retirada' ? 'Retirada no local' : 'Delivery';
    const troco = payload.changeFor ? `Troco para: ${formatMoney(payload.changeFor)}` : '';
    const mesa = payload.mesa ? `Mesa ${payload.mesa}` : '';

    const lines = [
      title,
      'Comanda termica',
      mesa,
      `Cliente: ${payload.customer || 'Cliente'}`,
      `Pagamento: ${payload.payment || ''}`,
      `Entrega: ${deliveryLabel}`,
      troco,
      payload.observations ? `Observacoes: ${payload.observations}` : '',
      payload.address.rua || payload.address.bairro || payload.address.referencia ? 'Endereco' : '',
      payload.address.rua ? `${payload.address.rua}${payload.address.numero ? `, ${payload.address.numero}` : ''}` : '',
      payload.address.bairro || '',
      payload.address.complemento || '',
      payload.address.referencia || '',
      'Itens',
      ...payload.items.map((item) => `${item.nome} x${item.quantidade} - ${formatMoney(item.subtotal)}`),
      `Total: ${formatMoney(payload.total)}`,
      payload.orderId ? `Pedido #${payload.orderId}` : '',
      payload.locationUrl ? `Localizacao: ${payload.locationUrl}` : '',
    ];

    return lines.filter(Boolean).join('\n');
  }

  function buildAndroidPayload(data = {}) {
    const payload = normalizePayload(data);

    return {
      ...payload,
      app: {
        ...payload.app,
        platform: 'android-webview',
      },
      receiptText: payload.receiptText || buildReceiptText(payload),
    };
  }

  function printViaAndroidBridge(data = {}) {
    const bridge = getAndroidBridge();
    if (!bridge) return false;

    const payload = buildAndroidPayload(data);
    return callBridgeMethod(bridge, ['printReceipt', 'printThermalReceipt', 'imprimirComanda', 'printOrder', 'sendPrintJob'], payload);
  }

  function printViaLocalBridge(data = {}) {
    const payload = buildAndroidPayload(data);
    try {
      const request = new XMLHttpRequest();
      request.open('POST', getLocalBridgeUrl(), false);
      request.setRequestHeader('Content-Type', 'application/json; charset=utf-8');
      request.setRequestHeader('Accept', 'application/json');
      request.send(JSON.stringify(payload));
      return request.status >= 200 && request.status < 300;
    } catch (error) {
      return false;
    }
  }

  function buildThermalReceipt(data = {}) {
    const settings = data.settings || {};
    const payload = normalizePayload(data);
    const title = settings.site_nome || 'Auto Atendimento';
    const deliveryLabel = payload.deliveryType === 'retirada' ? 'Retirada no local' : 'Delivery';
    const troco = payload.changeFor ? `Troco para: ${formatMoney(payload.changeFor)}` : '';
    const mesa = payload.mesa ? `Mesa ${payload.mesa}` : '';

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
            <div class="sub">Comanda termica</div>
            <div class="meta">
              ${mesa ? `<div>${escapeHtml(mesa)}</div>` : ''}
              <div>Cliente: ${escapeHtml(payload.customer || 'Cliente')}</div>
              <div>Pagamento: ${escapeHtml(payload.payment || '')}</div>
              <div>Entrega: ${escapeHtml(deliveryLabel)}</div>
              ${troco ? `<div>${escapeHtml(troco)}</div>` : ''}
            </div>
            ${payload.observations ? `<div class="meta"><strong>Observacoes:</strong> ${escapeHtml(payload.observations)}</div>` : ''}
            ${payload.address && (payload.address.rua || payload.address.bairro || payload.address.referencia) ? `
              <div class="meta address">
                <strong>Endereco</strong><br>
                ${payload.address.rua ? `${escapeHtml(payload.address.rua)}${payload.address.numero ? `, ${escapeHtml(payload.address.numero)}` : ''}<br>` : ''}
                ${payload.address.bairro ? `${escapeHtml(payload.address.bairro)}<br>` : ''}
                ${payload.address.complemento ? `${escapeHtml(payload.address.complemento)}<br>` : ''}
                ${payload.address.referencia ? `${escapeHtml(payload.address.referencia)}<br>` : ''}
              </div>
            ` : ''}
            <div class="divider"></div>
            ${buildLines(payload.items)}
            <div class="divider"></div>
            <div class="total">
              <span>Total</span>
              <span>${formatMoney(payload.total)}</span>
            </div>
            <div class="footer">
              ${payload.orderId ? `<div>Pedido #${escapeHtml(payload.orderId)}</div>` : ''}
              ${payload.locationUrl ? `<div>Localizacao: ${escapeHtml(payload.locationUrl)}</div>` : ''}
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
    if (!options.forceBrowser && printViaLocalBridge(data)) {
      return true;
    }

    if (!options.forceBrowser && printViaAndroidBridge(data)) {
      return true;
    }

    const html = buildThermalReceipt(data);
    const win = window.open('', '_blank', 'noopener,noreferrer,width=420,height=720');
    if (!win) {
      alert('O navegador bloqueou a janela de impressao.');
      return false;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.onload = () => {
      win.print();
    };

    return true;
  }

  window.AutoAtendimentoPrinter = {
    buildThermalReceipt,
    buildAndroidPayload,
    buildReceiptText,
    printThermalReceipt,
    supportsNativePrint,
  };
})();
