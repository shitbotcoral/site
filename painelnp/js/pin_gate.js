(() => {
  "use strict";
  const SESSION_PIN_KEY = "np_painel_mestre_pin";
  const URL_OFICIAL = "https://script.google.com/macros/s/AKfycbzkmdPNVlX-ECt0VqDl8ieFTg6SAcX7rTpTPOpYO6tOjbiaPtZPs1Gr9cT5KfRth-KJ/exec";
  function getApiUrl() {
    const salva = (localStorage.getItem("np_painel_sheets_api_url_v2") || "").replace(/^"|"$/g, "").trim();
    return salva.includes("/exec") ? salva : URL_OFICIAL;
  }
  function getPinAtual() { return sessionStorage.getItem(SESSION_PIN_KEY) || ""; }
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async function (resource, init) {
    const urlStr = typeof resource === "string" ? resource : (resource && resource.url ? resource.url : "");
    if (urlStr.includes("script.google.com/macros/s/")) {
      const pin = getPinAtual();
      const baseExec = urlStr.split("?")[0];
      if (urlStr.includes("action=painel") && (!init || !init.method || init.method.toUpperCase() === "GET")) {
        if (!pin) return new Response(JSON.stringify({ ok: false, status: "bloqueado", detalhe: "Aguardando PIN" }), { status: 200, headers: { "Content-Type": "application/json" } });
        return fetchOriginal(baseExec, { method: "POST", body: JSON.stringify({ action: "painel", pin: pin }) });
      }
      if (init && init.body && typeof init.body === "string") {
        try {
          const obj = JSON.parse(init.body);
          if (["painel", "atualizarStatus", "atualizarStatusLote", "salvarConfigSite", "salvarProdutoLoja"].includes(obj.action) && !obj.pin) {
            obj.pin = pin;
            init = Object.assign({}, init, { body: JSON.stringify(obj) });
          }
        } catch (e) {}
      }
    }
    return fetchOriginal(resource, init);
  };
  function criarTelaBloqueio() {
    if (document.getElementById("np-pin-lock-screen")) return;
    const wrap = document.createElement("div");
    wrap.id = "np-pin-lock-screen";
    wrap.innerHTML = `<div class="np-lock-card" role="dialog" aria-modal="true" aria-labelledby="np-lock-titulo"><div class="np-lock-logo"><img src="../loja/img/logo.webp" alt="NP Store"></div><span class="np-lock-tag"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>Painel QG &bull; Acesso restrito</span><h1 class="np-lock-titulo" id="np-lock-titulo">NP Store</h1><form id="np-pin-form"><label for="np-pin-input" class="sr-only">PIN</label><input id="np-pin-input" type="password" inputmode="numeric" autocomplete="current-password" placeholder="&bull;&bull;&bull;&bull;&bull;&bull;" required><p id="np-pin-erro" role="alert"></p><button id="np-pin-btn" type="submit">Desbloquear Painel</button></form></div>`;
    document.body.appendChild(wrap);
    const input = document.getElementById("np-pin-input");
    const erroEl = document.getElementById("np-pin-erro");
    const btn = document.getElementById("np-pin-btn");
    setTimeout(() => input && input.focus(), 100);
    document.getElementById("np-pin-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pinDigitado = (input.value || "").trim();
      if (pinDigitado.length < 4) { erroEl.textContent = "Digite pelo menos 4 digitos."; return; }
      erroEl.textContent = ""; btn.disabled = true; btn.textContent = "Conectando...";
      try {
        const res = await fetchOriginal(getApiUrl(), { method: "POST", body: JSON.stringify({ action: "validarPin", pin: pinDigitado }) });
        const rawTxt = await res.text();
        let data = {}; try { data = JSON.parse(rawTxt); } catch (je) { throw new Error("Resposta invalida do Google (verifique implantacao /exec)."); }
        if (data && data.status === "sucesso") {
          sessionStorage.setItem(SESSION_PIN_KEY, pinDigitado);
          wrap.remove();
          if (window.NP && NP.app && NP.app.sincronizarPlanilha) NP.app.sincronizarPlanilha(true);
          if (window.NP && NP.lojaAdmin && NP.lojaAdmin.carregarDadosLoja) NP.lojaAdmin.carregarDadosLoja(true);
        } else {
          erroEl.textContent = (data && data.detalhe) || "PIN incorreto!";
          btn.disabled = false; btn.textContent = "Desbloquear Painel"; input.value = ""; input.focus();
        }
      } catch (err) {
        erroEl.textContent = err.message || "Falha de rede com Apps Script.";
        btn.disabled = false; btn.textContent = "Desbloquear Painel";
      }
    });
  }
  window.NP = window.NP || {};
  window.NP.pinGate = { URL_OFICIAL, getApiUrl, getPin: getPinAtual, isUnlocked: () => !!getPinAtual(), lock: () => { sessionStorage.removeItem(SESSION_PIN_KEY); location.reload(); } };
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", () => { if (!getPinAtual()) criarTelaBloqueio(); }); } else if (!getPinAtual()) { criarTelaBloqueio(); }
})();
