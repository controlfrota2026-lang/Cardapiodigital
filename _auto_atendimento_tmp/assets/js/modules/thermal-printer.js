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

  function buildLines(items = []) {
    return items.map((item) => `
      <div class="line">
        <span class="line-name">${escapeHtml(item.nome || 'Item')}</span>
        <span class="line-qty">x${Number(item.quantidade || item.qty || 0)}</span>
        <span class="line-price">${formatMoney((Number(item.preco) || 0) * (Number(item.quantidade || item.qty) || 0))}</span>
      </div>
    `).join('');
  }

  function buildThermalReceipt(data = {}) {
    const settings = data.settings || {};
    const items = Array.isArray(data.items) ? data.items : [];
    const total = Number(data.total) || items.reduce((sum, item) => sum + (Number(item.preco) || 0) * (Number(item.quantidade || item.qty) || 0), 0);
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

  function printThermalReceipt(data = {}) {
    const html = buildThermalReceipt(data);
    const win = window.open('', '_blank', 'noopener,noreferrer,width=420,height=720');
    if (!win) {
      alert('O navegador bloqueou a janela de impressão.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.onload = () => {
      win.print();
    };
  }

  window.AutoAtendimentoPrinter = {
    buildThermalReceipt,
    printThermalReceipt,
  };
})();
