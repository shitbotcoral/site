(() => {
  "use strict";
  const SESSION_PIN_KEY = "np_painel_mestre_pin";
  const URL_OFICIAL = (window.SHITLABS_CONFIG?.apiUrl || "https://script.google.com/macros/s/AKfycbzkmdPNVlX-ECt0VqDl8ieFTg6SAcX7rTpTPOpYO6tOjbiaPtZPs1Gr9cT5KfRth-KJ/exec");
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
          if (["painel", "atualizarStatus", "salvarConfigSite", "salvarProdutoLoja"].includes(obj.action) && !obj.pin) {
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
    Object.assign(wrap.style, { position: "fixed", inset: "0", zIndex: "999999", background: "#F3F3F5", color: "#0A0A0C", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", fontFamily: "system-ui, -apple-system, sans-serif" });
    wrap.innerHTML = `<div style="width:100%;max-width:350px;background:#FFFFFF;border:1px solid rgba(10,10,12,0.12);border-top:4px solid var(--sl-destaque, #E11D3A);border-radius:24px;padding:28px 22px;box-shadow:0 20px 50px rgba(10,10,12,0.10);display:grid;gap:14px;text-align:center;"><div style="display:flex;justify-content:center;"><div style="width:44px;height:44px;border-radius:14px;background:#0A0A0C;color:#FFFFFF;display:flex;align-items:center;justify-content:center;border-bottom:3px solid var(--sl-destaque, #E11D3A);"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></div></div><span style="font-size:12px;font-weight:900;letter-spacing:0.12em;text-transform:uppercase;color:var(--sl-destaque, #E11D3A);">PAINEL QG &bull; ACESSO RESTRITO</span><form id="np-pin-form" style="display:grid;gap:12px;"><input id="np-pin-input" type="password" inputmode="numeric" autocomplete="current-password" placeholder="&bull;&bull;&bull;&bull;&bull;&bull;" required style="width:100%;box-sizing:border-box;background:#F7F7F9;border:1.5px solid rgba(10,10,12,0.18);border-radius:14px;padding:14px;font-size:22px;font-weight:800;letter-spacing:0.28em;text-align:center;color:#0A0A0C;outline:none;"><p id="np-pin-erro" style="font-size:12px;font-weight:700;color:var(--sl-destaque, #E11D3A);margin:0;min-height:16px;"></p><button id="np-pin-btn" type="submit" style="width:100%;background:#0A0A0C;color:#FFFFFF;border:0;border-bottom:3px solid var(--sl-destaque, #E11D3A);border-radius:14px;padding:14px;font-size:13px;font-weight:800;cursor:pointer;text-transform:uppercase;letter-spacing:0.05em;">Desbloquear Painel</button></form></div>`;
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
