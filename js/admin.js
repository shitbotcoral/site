(() => {
  "use strict";

  const AUTH = window.SHITBOT_HUB.AUTH;
  const ICONES = window.SHITBOT_HUB.ICONES_SVG;
  let estado = { config: {}, botoes: [] };
  let iconeSelecionadoPos = 0;

  function toast(msg) {
    const antigo = document.getElementById("sbToast");
    if (antigo) antigo.remove();
    const el = document.createElement("div");
    el.id = "sbToast";
    el.className = "toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function esc(str) {
    return String(str || "").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  async function apiPost(payload) {
    const res = await fetch(AUTH.getApiUrl(), {
      method: "POST",
      body: JSON.stringify(Object.assign({}, payload, { pin: AUTH.getPin() }))
    });
    return res.json();
  }

  function mudarAba(abaId, btnEl) {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");
    const painel = document.getElementById(abaId);
    if (painel) painel.classList.add("active");

    const titleEl = document.getElementById("admMainTitle");
    if (titleEl) {
      if (abaId === "aba-1x1") titleEl.textContent = "EDITOR DE ÍCONES 1:1";
      else if (abaId === "aba-topo") titleEl.textContent = "CONFIGS DA PÁGINA";
      else titleEl.textContent = "PAINEL EDITOR DE LINKS";
    }
  }

  function preencherConfig() {
    const c = estado.config || {};
    document.getElementById("cfgTitulo").value = c.TITULO || "";
    document.getElementById("cfgSubtitulo").value = c.SUBTITULO || "";
    document.getElementById("cfgLogoUrl").value = c.LOGO_URL || "img/logo.png";
    document.getElementById("cfgTema").value = (c.TEMA_GLOBAL || "escuro").toLowerCase();
    document.getElementById("cfgWhatsNum").value = c.WHATS_NUMERO || "";
    document.getElementById("cfgWhatsMsg").value = c.WHATS_MSG || "";
    document.getElementById("cfgWhatsAtivo").value = (c.WHATS_ATIVO || "SIM").toUpperCase();
  }

  function lerConfig() {
    estado.config = {
      TITULO: document.getElementById("cfgTitulo").value.trim(),
      SUBTITULO: document.getElementById("cfgSubtitulo").value.trim(),
      LOGO_URL: document.getElementById("cfgLogoUrl").value.trim(),
      TEMA_GLOBAL: document.getElementById("cfgTema").value,
      WHATS_NUMERO: document.getElementById("cfgWhatsNum").value.trim(),
      WHATS_MSG: document.getElementById("cfgWhatsMsg").value.trim(),
      WHATS_ATIVO: document.getElementById("cfgWhatsAtivo").value
    };
  }

  function selecionarIconePos(pos) {
    iconeSelecionadoPos = pos;
    renderizarListas();
  }

  function renderizarListas() {
    const lista16x9El = document.getElementById("lista16x9");
    const editor1x1El = document.getElementById("editor1x1Box");
    if (!lista16x9El || !editor1x1El) return;

    const itens16x9 = [];
    const itens1x1 = [];

    estado.botoes.forEach((b, realIdx) => {
      if (b.tipo === "1x1") itens1x1.push({ b, realIdx });
      else itens16x9.push({ b, realIdx });
    });

    // ABA 1: CARDS 16:9 (Visual exato do mockup)
    lista16x9El.innerHTML = itens16x9.map(({ b, realIdx }, pos) => `
      <div class="banner-editor-card ${b.ativo === false ? "is-oculto" : ""}">
        <div class="card-controls-bar">
          <div class="order-arrows">
            <button type="button" class="arrow-btn" ${pos === 0 ? "disabled" : ""} onclick="window.SHITBOT_HUB.ADMIN.moverTipo('16x9', ${pos}, -1)">↑</button>
            <button type="button" class="arrow-btn" ${pos === itens16x9.length - 1 ? "disabled" : ""} onclick="window.SHITBOT_HUB.ADMIN.moverTipo('16x9', ${pos}, 1)">↓</button>
            <button type="button" class="arrow-btn" title="Excluir banner" onclick="window.SHITBOT_HUB.ADMIN.remover(${realIdx})">🗑</button>
            <span style="font-size:10.5px;font-weight:800;color:#4ade80;margin-left:4px;">${Number(b.cliques) || 0} cliques</span>
          </div>

          <label class="switch-wrap" title="Ativar ou ocultar banner">
            <input type="checkbox" class="switch-input" ${b.ativo !== false ? "checked" : ""} onchange="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'ativo', this.checked)">
            <span class="switch-track"><span class="switch-knob"></span></span>
          </label>
        </div>

        <div class="preview-16x9-frame">
          ${b.imagem ? `<img src="${esc(b.imagem)}" alt="Banner 16:9" onerror="this.style.display='none'">` : `<span style="font-size:11px;color:#A6A7B0;font-weight:700;">Sem capa 16:9</span>`}
          <label class="upload-overlay-btn">
            📤 Trocar Capa 16:9
            <input type="file" accept="image/*" hidden onchange="window.SHITBOT_HUB.ADMIN.uploadImagem(this, ${realIdx})">
          </label>
        </div>

        <div class="inline-fields">
          <div class="inline-field-row">
            <span class="inline-label">TÍTULO:</span>
            <input class="inline-input" type="text" value="${esc(b.titulo)}" oninput="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'titulo', this.value, true)">
          </div>

          <div class="inline-field-row">
            <span class="inline-label">CTA:</span>
            <input class="inline-input" type="text" placeholder="Ex: VER PRODUTOS →" value="${esc(b.subtitulo)}" oninput="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'subtitulo', this.value, true)">
          </div>

          <div class="inline-field-row">
            <span class="inline-label">URL:</span>
            <input class="inline-input" type="url" placeholder="https://..." value="${esc(b.link)}" oninput="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'link', this.value, true)">
          </div>

          <div class="inline-field-row">
            <span class="inline-label">BADGE:</span>
            <input class="inline-input badge-pill-input" type="text" placeholder="PRONTA ENTREGA" value="${esc(b.badge)}" oninput="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'badge', this.value, true)">
          </div>
        </div>
      </div>
    `).join("");

    // ABA 2: EDITOR DE ICONES 1:1 (Visual exato do mockup)
    if (iconeSelecionadoPos >= itens1x1.length) iconeSelecionadoPos = Math.max(0, itens1x1.length - 1);
    const opcoesIcones = Object.keys(ICONES);
    const selecionado = itens1x1[iconeSelecionadoPos];

    if (!selecionado) {
      editor1x1El.innerHTML = `<div class="icon-stage-box"><p style="font-size:12px;color:#A6A7B0;">Nenhum ícone 1:1. Clique em + Adicionar acima.</p></div>`;
    } else {
      const { b, realIdx } = selecionado;
      editor1x1El.innerHTML = `
        <div class="icon-stage-box">
          <div class="icon-big-preview">
            ${ICONES[b.icone] || ICONES.link}
          </div>

          <div class="icon-stage-actions">
            <button type="button" class="mini-action-btn" onclick="window.SHITBOT_HUB.ADMIN.remover(${realIdx})">🗑 Remover</button>
            <button type="button" class="mini-action-btn" onclick="document.getElementById('inputUrlIcone').focus()">✎ Editar Link</button>
          </div>

          <!-- Tira de selecao dos icones 1:1 -->
          <div class="icon-strip">
            ${itens1x1.map((item, pos) => `
              <button type="button"
                class="icon-thumb-btn ${pos === iconeSelecionadoPos ? "active" : ""}"
                onclick="window.SHITBOT_HUB.ADMIN.selecionarIconePos(${pos})"
                title="${esc(item.b.titulo)}">
                ${ICONES[item.b.icone] || ICONES.link}
              </button>
            `).join("")}
          </div>

          <div class="inline-fields" style="width:100%;margin-top:4px;">
            <div class="inline-field-row">
              <span class="inline-label">REDE:</span>
              <select class="inline-select" onchange="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'icone', this.value)">
                ${opcoesIcones.map(k => `<option value="${k}" ${b.icone === k ? "selected" : ""}>${k.toUpperCase()}</option>`).join("")}
              </select>
            </div>
            <div class="inline-field-row">
              <span class="inline-label">URL:</span>
              <input id="inputUrlIcone" class="inline-input" type="url" value="${esc(b.link)}" oninput="window.SHITBOT_HUB.ADMIN.atualizar(${realIdx}, 'link', this.value, true)">
            </div>
            <div class="inline-field-row">
              <span class="inline-label">ORDEM:</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="arrow-btn" ${iconeSelecionadoPos === 0 ? "disabled" : ""} onclick="window.SHITBOT_HUB.ADMIN.moverTipo('1x1', ${iconeSelecionadoPos}, -1)">←</button>
                <button type="button" class="arrow-btn" ${iconeSelecionadoPos === itens1x1.length - 1 ? "disabled" : ""} onclick="window.SHITBOT_HUB.ADMIN.moverTipo('1x1', ${iconeSelecionadoPos}, 1)">→</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }
  }

  function atualizar(idx, campo, valor, semRender) {
    if (!estado.botoes[idx]) return;
    estado.botoes[idx][campo] = valor;
    if (!semRender) renderizarListas();
  }

  function moverTipo(tipo, posNoTipo, direcao) {
    const indices = [];
    estado.botoes.forEach((b, idx) => {
      if ((b.tipo || "16x9") === tipo) indices.push(idx);
    });
    const alvoPos = posNoTipo + direcao;
    if (alvoPos < 0 || alvoPos >= indices.length) return;

    const iA = indices[posNoTipo];
    const iB = indices[alvoPos];
    const temp = estado.botoes[iA];
    estado.botoes[iA] = estado.botoes[iB];
    estado.botoes[iB] = temp;
    if (tipo === "1x1") iconeSelecionadoPos = alvoPos;
    renderizarListas();
    toast("Ordem atualizada!");
  }

  function adicionar(tipo) {
    if (tipo === "1x1") {
      estado.botoes.push({
        id: "soc-" + Date.now(),
        tipo: "1x1",
        titulo: "Instagram",
        link: "https://",
        icone: "instagram",
        ativo: true,
        cliques: 0
      });
      const total1x1 = estado.botoes.filter(b => b.tipo === "1x1").length;
      iconeSelecionadoPos = Math.max(0, total1x1 - 1);
    } else {
      estado.botoes.unshift({
        id: "card-" + Date.now(),
        tipo: "16x9",
        titulo: "NOVO BANNER 16:9",
        subtitulo: "CONFERIR →",
        link: "https://",
        imagem: "",
        badge: "NOVO",
        mostrarTexto: true,
        ativo: true,
        cliques: 0
      });
    }
    renderizarListas();
    toast(tipo === "1x1" ? "Ícone 1:1 adicionado!" : "Banner 16:9 adicionado!");
  }

  function remover(idx) {
    if (!confirm("Remover este item?")) return;
    estado.botoes.splice(idx, 1);
    renderizarListas();
  }

  function lerBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  async function uploadImagem(inputFile, target) {
    const file = inputFile.files && inputFile.files[0];
    if (!file) return;
    toast("Enviando imagem para o Google Drive...");
    try {
      const base64 = await lerBase64(file);
      const resp = await apiPost({
        action: "uploadImagem",
        base64: base64,
        mimeType: file.type,
        nomeArquivo: `hub_${Date.now()}_${file.name}`
      });
      if (resp && resp.status === "sucesso" && resp.url) {
        if (target === "LOGO") {
          document.getElementById("cfgLogoUrl").value = resp.url;
          estado.config.LOGO_URL = resp.url;
        } else {
          estado.botoes[target].imagem = resp.url;
          renderizarListas();
        }
        toast("Imagem salva e vinculada!");
      } else {
        toast((resp && resp.detalhe) || "Erro no upload.");
      }
    } catch (e) {
      toast("Falha ao enviar imagem.");
    }
  }

  async function carregarDados(msg) {
    if (!AUTH.getPin()) return;
    const st = document.getElementById("statusAdmin");
    if (st) st.textContent = "SINCRONIZANDO...";
    try {
      const resp = await apiPost({ action: "adminDados" });
      if (resp && resp.status === "sucesso") {
        estado.config = resp.config || {};
        estado.botoes = resp.botoes || [];
        localStorage.setItem("sb_hub_cache_v4", JSON.stringify(resp));
        preencherConfig();
        renderizarListas();
        if (st) st.textContent = "ADMIN LINKS";
        if (msg) toast(msg);
      } else {
        toast((resp && resp.detalhe) || "Erro ao carregar.");
      }
    } catch (e) {
      toast("Erro de rede com a planilha.");
    }
  }

  async function salvarTudo() {
    const btn = document.getElementById("btnSalvarGeral");
    btn.disabled = true;
    btn.textContent = "SALVANDO NA PLANILHA...";
    lerConfig();

    try {
      const resp = await apiPost({
        action: "salvarTudo",
        config: estado.config,
        botoes: estado.botoes
      });
      if (resp && resp.status === "sucesso") {
        estado.config = resp.config || {};
        estado.botoes = resp.botoes || [];
        localStorage.setItem("sb_hub_cache_v4", JSON.stringify(resp));
        renderizarListas();
        toast("PUBLICADO NA PLANILHA E NO SITE!");
      } else {
        toast((resp && resp.detalhe) || "Erro ao salvar.");
      }
    } catch (e) {
      toast("Erro ao salvar na planilha.");
    } finally {
      btn.disabled = false;
      btn.textContent = "SALVAR & PUBLICAR ALTERAÇÕES";
    }
  }

  window.SHITBOT_HUB.ADMIN = {
    mudarAba,
    selecionarIconePos,
    carregarDados,
    atualizar,
    moverTipo,
    adicionar,
    remover,
    uploadImagem,
    salvarTudo
  };

  document.addEventListener("DOMContentLoaded", () => {
    if (AUTH.getPin()) carregarDados();
  });
})();
