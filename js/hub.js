(() => {
  "use strict";

  const CACHE_KEY = "sb_hub_cache_v4";
  const THEME_USER_KEY = "sb_hub_user_theme";
  const CFG = window.SHITBOT_HUB.CONFIG;
  const ICONES = window.SHITBOT_HUB.ICONES_SVG;

  function getApiUrl() {
    return (localStorage.getItem("sb_hub_api_url") || CFG.API_URL || "").trim();
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function aplicarTema(tema) {
    const t = tema === "claro" ? "claro" : "escuro";
    document.body.setAttribute("data-tema", t);
    const dotSol = document.getElementById("dotSol");
    const dotLua = document.getElementById("dotLua");
    if (dotSol && dotLua) {
      dotSol.classList.toggle("active", t === "claro");
      dotLua.classList.toggle("active", t === "escuro");
    }
  }

  function alternarTemaUsuario() {
    const atual = document.body.getAttribute("data-tema") || "escuro";
    const proximo = atual === "escuro" ? "claro" : "escuro";
    localStorage.setItem(THEME_USER_KEY, proximo);
    aplicarTema(proximo);
  }

  function registrarClique(id) {
    const api = getApiUrl();
    if (!api || !id) return;
    const url = `${api}?action=clique&id=${encodeURIComponent(id)}`;
    try {
      if (navigator.sendBeacon) navigator.sendBeacon(url);
      else fetch(url, { mode: "no-cors", keepalive: true }).catch(() => {});
    } catch (e) {}
  }

  function renderizar(payload) {
    const dados = payload && payload.config ? payload : CFG.DEFAULT_DATA;
    const cfg = dados.config || {};
    const todos = Array.isArray(dados.botoes) ? dados.botoes.filter(b => b.ativo !== false) : [];

    const temaSalvoUsuario = localStorage.getItem(THEME_USER_KEY);
    const temaGlobal = String(cfg.TEMA_GLOBAL || "escuro").toLowerCase() === "claro" ? "claro" : "escuro";
    aplicarTema(temaSalvoUsuario || temaGlobal);

    // Wordmark solta no topo
    const logoEl = document.getElementById("hubLogo");
    if (logoEl) {
      if (cfg.LOGO_URL && cfg.LOGO_URL.trim()) {
        logoEl.src = cfg.LOGO_URL.trim();
        logoEl.style.display = "block";
      } else {
        logoEl.style.display = "none";
      }
    }

    // Titulo e Bio (so aparecem se voce preencher no painel)
    const titleEl = document.getElementById("hubTitle");
    if (titleEl) {
      const t = String(cfg.TITULO || "").trim();
      titleEl.textContent = t;
      titleEl.style.display = t ? "block" : "none";
    }

    const bioEl = document.getElementById("hubBio");
    if (bioEl) {
      const sub = String(cfg.SUBTITULO || "").trim();
      bioEl.textContent = sub;
      bioEl.style.display = sub ? "block" : "none";
    }

    // Fileira 1:1 (Icones SVG)
    const lista1x1 = todos.filter(b => b.tipo === "1x1").sort((a, b) => (a.ordem || 99) - (b.ordem || 99));
    const grid1x1 = document.getElementById("socialGrid1x1");
    if (grid1x1) {
      grid1x1.style.display = lista1x1.length ? "flex" : "none";
      grid1x1.innerHTML = lista1x1.map(btn => {
        const svg = ICONES[btn.icone] || ICONES.link;
        return `
          <a href="${esc(btn.link || "#")}"
             target="_blank"
             rel="noopener"
             aria-label="${esc(btn.titulo || btn.icone)}"
             title="${esc(btn.titulo || "")}"
             data-btn-id="${esc(btn.id)}"
             class="btn-1x1">
            ${svg}
          </a>
        `;
      }).join("");
    }

    // Cards 16:9 Horizontais
    const lista16x9 = todos.filter(b => b.tipo !== "1x1").sort((a, b) => (a.ordem || 99) - (b.ordem || 99));
    const stack16x9 = document.getElementById("cardsStack16x9");
    if (stack16x9) {
      stack16x9.style.display = lista16x9.length ? "flex" : "none";
      stack16x9.innerHTML = lista16x9.map(btn => {
        const temImg = !!(btn.imagem && btn.imagem.trim());
        const mostrarTexto = btn.mostrarTexto !== false && !!(btn.titulo || btn.subtitulo || btn.badge);
        const isVideo = /youtube\.com|youtu\.be|vimeo\.com/i.test(btn.link || "") || /v[ií]deo/i.test(btn.badge || "");

        return `
          <a href="${esc(btn.link || "#")}"
             target="_blank"
             rel="noopener"
             data-btn-id="${esc(btn.id)}"
             class="card-16x9 ${temImg ? "" : "sem-imagem"}">
            ${temImg ? `
              <img src="${esc(btn.imagem)}" alt="${esc(btn.titulo)}" class="card-16x9-img" loading="lazy"
                   onerror="this.style.display='none';this.parentElement.classList.add('sem-imagem')">
              ${mostrarTexto ? `<div class="card-16x9-scrim"></div>` : ""}
            ` : ""}

            ${isVideo ? `
              <div class="card-play-center" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>
              </div>
            ` : ""}

            ${mostrarTexto ? `
              <div class="card-16x9-body">
                ${btn.badge ? `<span class="card-16x9-badge">${esc(btn.badge)}</span>` : ""}
                ${btn.titulo ? `<span class="card-16x9-title">${esc(btn.titulo)}</span>` : ""}
                ${btn.subtitulo ? `<span class="card-16x9-cta">${esc(btn.subtitulo)}</span>` : ""}
              </div>
            ` : ""}
          </a>
        `;
      }).join("");
    }

    // WhatsApp Flutuante
    const whatsEl = document.getElementById("whatsFloatBtn");
    if (whatsEl) {
      const ativo = String(cfg.WHATS_ATIVO || "SIM").toUpperCase() !== "NAO";
      const num = String(cfg.WHATS_NUMERO || "").replace(/\D/g, "");
      if (!ativo || !num) {
        whatsEl.style.display = "none";
      } else {
        const texto = cfg.WHATS_MSG ? `?text=${encodeURIComponent(cfg.WHATS_MSG)}` : "";
        whatsEl.href = `https://wa.me/${num}${texto}`;
        whatsEl.style.display = "flex";
      }
    }

    document.querySelectorAll("[data-btn-id]").forEach(el => {
      el.addEventListener("click", () => registrarClique(el.getAttribute("data-btn-id")));
    });
  }

  async function iniciar() {
    const toggleBtn = document.getElementById("themeToggleBtn");
    if (toggleBtn) toggleBtn.addEventListener("click", alternarTemaUsuario);

    try {
      const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      renderizar(cache || CFG.DEFAULT_DATA);
    } catch (e) {
      renderizar(CFG.DEFAULT_DATA);
    }

    const api = getApiUrl();
    if (!api) return;

    try {
      const resp = await fetch(`${api}?action=hub`, { cache: "no-store" });
      const data = await resp.json();
      if (data && data.status === "sucesso" && Array.isArray(data.botoes)) {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        renderizar(data);
      }
    } catch (err) {}
  }

  document.addEventListener("DOMContentLoaded", iniciar);
})();
