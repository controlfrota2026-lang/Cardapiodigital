(function () {
  const utils = window.AutoAtendimentoUtils || {};
  const formatCurrency = typeof utils.formatCurrency === 'function'
    ? utils.formatCurrency
    : (value) => {
      const number = Number(value) || 0;
      return number.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    };

  function buildOrderItems(cart = {}) {
    return Object.values(cart).map((item) => ({
      id_produto: null,
      nome: item.nome,
      preco: item.preco,
      quantidade: item.qty,
      subtotal: item.preco * item.qty,
    }));
  }

  function buildCheckoutSnapshot({
    doc = document,
    state = {},
    cart = {},
    total = 0,
  } = {}) {
    const value = (id, fallback = '') => doc.getElementById(id)?.value.trim() || fallback;
    return {
      settings: state.settings || {},
      cart,
      customer: value('nomeCliente', 'Cliente'),
      payment: doc.getElementById('pagamento')?.value || 'Pix',
      changeFor: Number((doc.getElementById('troco')?.value || '').replace(',', '.')) || null,
      deliveryType: state.tipoEntrega || 'delivery',
      mesa: state.mesa || null,
      address: {
        rua: value('rua'),
        numero: value('numero'),
        bairro: value('bairro'),
        complemento: value('complemento'),
        referencia: value('referencia'),
      },
      locationUrl: state.localizacaoURL || '',
      observations: value('observacoes'),
      total,
    };
  }

  function buildWhatsappMessage({
    orderId,
    settings = {},
    cart = {},
    mesa = null,
    deliveryType = 'delivery',
    nomeCliente = 'Cliente',
    pagamento = 'Pix',
    troco = null,
    observacoes = '',
    endereco = {},
    total = 0,
    localizacaoURL = '',
  } = {}) {
    let msg = `🍔 *NOVO PEDIDO — ${settings.site_nome || 'AUTO ATENDIMENTO'}*\n`;
    if (mesa) msg += `🪑 *Mesa:* ${mesa}\n`;
    msg += `👤 *Cliente:* ${nomeCliente}\n\n*📋 ITENS:*\n`;

    buildOrderItems(cart).forEach((item) => {
      msg += `• ${item.nome} x${item.quantidade} — ${formatCurrency(item.subtotal)}\n`;
    });

    msg += `\n💰 *TOTAL: ${formatCurrency(total)}*`;
    msg += `\n💳 *Pagamento:* ${pagamento}`;
    if (troco) msg += `\n💵 *Troco para:* ${formatCurrency(troco)}`;

    if (deliveryType === 'retirada') {
      msg += '\n\n📦 *Tipo:* Retirada no local';
    } else {
      msg += '\n\n🏠 *ENDEREÇO DE ENTREGA:*';
      if (endereco.rua) msg += `\nRua: ${endereco.rua}${endereco.numero ? ', ' + endereco.numero : ''}`;
      if (endereco.bairro) msg += `\nBairro: ${endereco.bairro}`;
      if (endereco.complemento) msg += `\nComplemento: ${endereco.complemento}`;
      if (endereco.referencia) msg += `\nReferência: ${endereco.referencia}`;
      if (localizacaoURL) msg += `\n📍 Localização: ${localizacaoURL}`;
    }

    if (observacoes) msg += `\n\n📝 *Observações:*\n${observacoes}`;
    msg += `\n\n📄 *Nº Pedido:* #${orderId}`;
    return msg;
  }

  function buildPrintPayload({
    settings = {},
    cart = {},
    customer = 'Cliente',
    payment = 'Pix',
    changeFor = null,
    deliveryType = 'delivery',
    mesa = null,
    address = {},
    locationUrl = '',
    observations = '',
    total = 0,
  } = {}) {
    const items = buildOrderItems(cart);
    const addressPayload = {
      rua: address?.rua || '',
      numero: address?.numero || '',
      bairro: address?.bairro || '',
      complemento: address?.complemento || '',
      referencia: address?.referencia || '',
    };

    return {
      app: {
        name: 'Auto Atendimento',
        platform: 'web',
      },
      settings,
      customer,
      nome_cliente: customer,
      payment,
      forma_pagamento: payment,
      changeFor,
      troco_para: changeFor,
      deliveryType,
      tipo_entrega: deliveryType,
      mesa,
      address: addressPayload,
      rua: addressPayload.rua,
      numero: addressPayload.numero,
      bairro: addressPayload.bairro,
      complemento: addressPayload.complemento,
      referencia: addressPayload.referencia,
      locationUrl,
      localizacao_url: locationUrl,
      observations,
      observacoes: observations,
      items,
      itens: items,
      total,
      orderId: null,
      id: null,
      receiptText: '',
      timestamp: new Date().toISOString(),
    };
  }

  function buildOrderPayload({
    mesa = null,
    nome_cliente = 'Cliente',
    forma_pagamento = 'Pix',
    troco_para = null,
    tipo_entrega = 'delivery',
    rua = '',
    numero = '',
    bairro = '',
    complemento = '',
    referencia = '',
    localizacao_url = '',
    observacoes = '',
    total = 0,
    items = null,
    cart = {},
  } = {}) {
    return {
      mesa,
      nome_cliente,
      forma_pagamento,
      troco_para,
      tipo_entrega,
      rua,
      numero,
      bairro,
      complemento,
      referencia,
      localizacao_url,
      observacoes,
      total,
      itens: Array.isArray(items) ? items : buildOrderItems(cart),
    };
  }

  function finalizeCheckout({
    state = {},
    orderId = null,
    persistState = null,
    updateUi = null,
    closeModal = null,
    rerender = null,
  } = {}) {
    state.ultimoPedidoId = orderId;
    state.carrinho = {};

    if (typeof persistState === 'function') persistState();
    if (typeof updateUi === 'function') updateUi();
    if (typeof closeModal === 'function') closeModal();
    if (typeof rerender === 'function') rerender();

    return {
      rastrearUrl: orderId ? `?pedido=${orderId}` : '',
    };
  }

  function buildWhatsappUrl(phone, message) {
    const phoneValue = String(phone || '').trim();
    const messageValue = encodeURIComponent(String(message || ''));
    return `https://wa.me/${phoneValue}?text=${messageValue}`;
  }

  window.AutoAtendimentoOrder = {
    buildOrderItems,
    buildCheckoutSnapshot,
    buildWhatsappMessage,
    buildPrintPayload,
    buildOrderPayload,
    finalizeCheckout,
    buildWhatsappUrl,
  };
})();
