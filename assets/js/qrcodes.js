/**
 * AUTO ATENDIMENTO — GERADOR DE QR CODES
 */
let urlBase = '';

function getStoredSettings() {
    try {
        const raw = window.localStorage?.getItem('auto-atendimento:settings');
        return raw ? JSON.parse(raw) : {};
    } catch (error) {
        return {};
    }
}

function urlPadrao() {
    const settings = getStoredSettings();
    const configured = String(settings.site_url_base || '').trim();

    if (configured) {
        try {
            return new URL(configured, window.location.href).href;
        } catch (error) {
            return configured;
        }
    }

    if (window.location.protocol !== 'file:' && window.location.origin && window.location.origin !== 'null') {
        return new URL('../index.html', window.location.href).href;
    }

    const atual = window.location.href.replace(/qrcodes\.html(\?.*)?$/, '');
    return atual + 'index.html';
}

function gerarTodos() {
    if (typeof QRCode === 'undefined') {
        document.getElementById('gridMesas').innerHTML =
            '<div style="grid-column:1/-1;text-align:center;padding:30px;color:#A30115;background:#fff;border-radius:14px;">⚠️ Não foi possível carregar a biblioteca de QR Code (sem conexão com a internet). Conecte-se à internet e recarregue esta página.</div>';
        return;
    }

    const inicio = parseInt(document.getElementById('mesaInicial').value) || 1;
    const fim = parseInt(document.getElementById('mesaFinal').value) || inicio;
    const campoUrl = document.getElementById('urlCardapio').value.trim();
    urlBase = campoUrl || urlPadrao();

    if (inicio > fim) { alert('A mesa inicial deve ser menor ou igual à mesa final.'); return; }
    if (fim - inicio > 100) { alert('Gere no máximo 100 mesas por vez.'); return; }

    const urlInfo = document.getElementById('urlBaseInfo');
    if (urlInfo) {
        urlInfo.innerHTML = campoUrl
            ? `Usando a URL informada: <code>${urlBase}</code>`
            : `Nenhuma URL informada — usando como base: <code>${urlBase}</code>. Cole abaixo o link real do seu cardápio publicado para garantir que os QR Codes funcionem no celular dos clientes.`;
    }

    const grid = document.getElementById('gridMesas');
    const folha = document.getElementById('folhaImpressao');
    if (grid) grid.innerHTML = '';
    if (folha) folha.innerHTML = '';

    for (let n = inicio; n <= fim; n++) {
        const link = montarLink(urlBase, n);

        // Card na tela
        const card = document.createElement('div');
        card.className = 'qr-card';
        card.innerHTML = `
            <div class="qr-card-titulo">Mesa ${n}</div>
            <div class="qr-wrap" id="qr-tela-${n}"></div>
            <div class="qr-card-link">${link}</div>
            <div class="qr-card-acoes">
                <button onclick="copiarLink('${link}')">📋 Copiar link</button>
                <button onclick="abrirLink('${link}')">↗ Abrir</button>
            </div>
        `;
        if (grid) grid.appendChild(card);

        try {
            new QRCode(document.getElementById('qr-tela-' + n), {
                text: link, width: 140, height: 140,
                colorDark: '#1A1A1A', colorLight: '#ffffff'
            });
        } catch (e) {
            // QRCode library may fail silently
        }

        // Ficha para impressão
        const ficha = document.createElement('div');
        ficha.className = 'ficha-mesa';
        ficha.innerHTML = `
            <div class="ficha-logo">Auto Atendimento</div>
            <div class="ficha-sub">Faça seu pedido pelo celular</div>
            <div class="ficha-numero">MESA ${n}</div>
            <div class="ficha-qr" id="qr-print-${n}"></div>
            <div class="ficha-instrucao">Aponte a câmera do celular para o QR Code acima, monte seu pedido e envie direto pelo WhatsApp.</div>
        `;
        if (folha) folha.appendChild(ficha);

        try {
            new QRCode(document.getElementById('qr-print-' + n), {
                text: link, width: 200, height: 200,
                colorDark: '#1A1A1A', colorLight: '#ffffff'
            });
        } catch (e) {
            // QRCode library may fail silently
        }
    }
}

function montarLink(base, numeroMesa) {
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}mesa=${numeroMesa}`;
}

function copiarLink(link) {
    navigator.clipboard.writeText(link).then(() => {
        alert('Link copiado:\n' + link);
    }).catch(() => {
        prompt('Copie o link abaixo:', link);
    });
}

function abrirLink(link) {
    window.open(link, '_blank');
}

// Gera ao carregar a página
document.addEventListener('DOMContentLoaded', gerarTodos);
