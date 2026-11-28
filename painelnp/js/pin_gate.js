/* ==========================================================================
   PAINEL NP STORE — Bloqueio Minimalista (Branco, Preto e Vermelho)
   ========================================================================== */
(() => {
  "use strict";

  const SESSION_PIN_KEY = "np_painel_mestre_pin";
  const URL_PADRAO = "https://script.google.com/macros/s/AKfycbzkmdPNVlX-ECt0VqDl8ieFTg6SAcX7rTpTPOpYO6tOjbiaPtZPs1Gr9cT5KfRth-KJ/exec";

  function getApiUrl() {
    for (let i = 0; i < localStorage.length; i++) {
      const val = localStorage.getItem(localStorage.key(i)) || "";
      if (val.includes("script.google.com/macros/s/") && val.includes("/exec")) {
        return val.replace(/^"|"$/g, "");
      }
    }
    return URL_PADRAO;
  }

  function getPinAtual() {
    return sessionStorage.getItem(SESSION_PIN_KEY) || "";
  }

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async function (resource, init) {
    const urlStr = typeof resource === "string" ? resource : (resource && resource.url ? resource.url : "");
    if (urlStr.includes("script.google.com/macros/s/")) {
      const pin = getPinAtual();
      const baseExec = urlStr.split("?")[0];

      if (urlStr.includes("action=painel") && (!init || !init.method || init.method.toUpperCase() === "GET")) {
        return fetchOriginal(baseExec, {
          method: "POST",
          body: JSON.stringify({ action: "painel", pin: pin })
        });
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
    Object.assign(wrap.style, {
      position: "fixed",
      inset: "0",
      zIndex: "999999",
      background: "#F3F3F5",
      color: "#0A0A0C",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      fontFamily: "system-ui, -apple-system, sans-serif"
    });

    wrap.innerHTML = `
      <div style="width:100%;max-width:340px;background:#FFFFFF;border:1px solid rgba(10,10,12,0.12);border-top:4px solid #E11D3A;border-radius:20px;padding:28px 22px;box-shadow:0 20px 50px rgba(10,10,12,0.10);display:grid;gap:16px;text-align:center;">
        <span style="font-size:13px;font-weight:900;letter-spacing:0.12em;text-transform:uppercase;color:#E11D3A;">ACESSO RESTRITO</span>

        <form id="np-pin-form" style="display:grid;gap:12px;">
          <input id="np-pin-input" type="password" inputmode="numeric" autocomplete="current-password" placeholder="••••••" required
            style="width:100%;box-sizing:border-box;background:#F7F7F9;border:1.5px solid rgba(10,10,12,0.18);border-radius:14px;padding:14px;font-size:22px;font-weight:800;letter-spacing:0.28em;text-align:center;color:#0A0A0C;outline:none;">
          <p id="np-pin-erro" style="font-size:12px;font-weight:700;color:#E11D3A;margin:0;min-height:14px;"></p>
          <button id="np-pin-btn" type="submit"
            style="width:100%;background:#0A0A0C;color:#FFFFFF;border:0;border-bottom:3px solid #E11D3A;border-radius:14px;padding:14px;font-size:13px;font-weight:800;cursor:pointer;text-transform:uppercase;letter-spacing:0.05em;">
            Desbloquear Painel
          </button>
        </form>
      </div>
    `;

    document.body.appendChild(wrap);

    const input = document.getElementById("np-pin-input");
    const erroEl = document.getElementById("np-pin-erro");
    const btn = document.getElementById("np-pin-btn");
    setTimeout(() => input && input.focus(), 100);

    document.getElementById("np-pin-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pinDigitado = (input.value || "").trim();
      if (pinDigitado.length < 4) {
        erroEl.textContent = "PIN inválido.";
        return;
      }

      erroEl.textContent = "";
      btn.disabled = true;
      btn.textContent = "Validando...";

      try {
        const res = await fetchOriginal(getApiUrl(), {
          method: "POST",
          body: JSON.stringify({ action: "validarPin", pin: pinDigitado })
        });
        const data = await res.json();

        if (data && data.status === "sucesso") {
          sessionStorage.setItem(SESSION_PIN_KEY, pinDigitado);
          try { sessionStorage.setItem("np_admin_pin", pinDigitado); } catch (err) {}
          wrap.remove();

          const btnSync = Array.from(document.querySelectorAll("button")).find(b => /sincronizar/i.test(b.textContent || ""));
          if (btnSync) btnSync.click();
        } else {
          erroEl.textContent = (data && data.detalhe) || "PIN incorreto!";
          btn.disabled = false;
          btn.textContent = "Desbloquear Painel";
          input.value = "";
          input.focus();
        }
      } catch (err) {
        erroEl.textContent = "Erro de conexão.";
        btn.disabled = false;
        btn.textContent = "Desbloquear Painel";
      }
    });
  }

  function iniciarTrava() {
    if (!getPinAtual()) {
      criarTelaBloqueio();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciarTrava);
  } else {
    iniciarTrava();
  }
})();
