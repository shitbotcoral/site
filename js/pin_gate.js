(() => {
  "use strict";

  const SESSION_PIN_KEY = "sb_hub_admin_pin";
  const API_STORAGE_KEY = "sb_hub_api_url";

  window.SHITBOT_HUB = window.SHITBOT_HUB || {};
  window.SHITBOT_HUB.AUTH = {
    getPin: () => sessionStorage.getItem(SESSION_PIN_KEY) || "",
    getApiUrl: () => (localStorage.getItem(API_STORAGE_KEY) || (window.SHITBOT_HUB.CONFIG && window.SHITBOT_HUB.CONFIG.API_URL) || "").trim(),
    logout: () => {
      sessionStorage.removeItem(SESSION_PIN_KEY);
      location.reload();
    }
  };

  function mostrarTelaBloqueio() {
    if (document.getElementById("sb-pin-lock")) return;
    const urlAtual = window.SHITBOT_HUB.AUTH.getApiUrl();
    let pinAtual = "";

    const wrap = document.createElement("div");
    wrap.id = "sb-pin-lock";
    Object.assign(wrap.style, {
      position: "fixed",
      inset: "0",
      zIndex: "999999",
      background: "#0A0A0C",
      color: "#F5F5F7",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      fontFamily: "'Archivo', system-ui, sans-serif"
    });

    const teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"];

    wrap.innerHTML = `
      <div style="width:100%;max-width:340px;background:#141418;border:1.5px solid rgba(255,255,255,0.16);border-radius:28px;padding:28px 22px;display:grid;gap:16px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.85);">
        <div style="display:grid;place-items:center;gap:10px;">
          <div style="width:48px;height:48px;border-radius:14px;background:rgba(225,29,58,0.15);border:1.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#E11D3A;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h1 style="font-style:italic;font-size:21px;font-weight:900;text-transform:uppercase;letter-spacing:-0.02em;margin:0;">ACESSO RESTRITO</h1>
        </div>

        <!-- Bolinhas do PIN -->
        <div id="sb-pin-dots" style="display:flex;justify-content:center;gap:10px;margin:2px 0;">
          ${[0,1,2,3,4,5].map(i => `<span data-dot="${i}" style="width:11px;height:11px;border-radius:50%;background:rgba(255,255,255,0.18);transition:all 0.15s ease;"></span>`).join("")}
        </div>

        <div style="font-size:10.5px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#A6A7B0;">PIN MASTER</div>

        <!-- Teclado Numerico Circular -->
        <div id="sb-keypad" style="display:grid;grid-template-columns:repeat(3, 62px);justify-content:center;gap:12px;">
          ${teclas.map(k => {
            const isOk = k === "OK";
            const isClear = k === "C";
            return `
              <button type="button" data-key="${k}"
                style="width:62px;height:62px;border-radius:50%;background:${isOk ? '#E11D3A' : '#1C1C22'};border:1.5px solid ${isOk ? '#FFFFFF' : 'rgba(255,255,255,0.14)'};color:${isClear ? '#A6A7B0' : '#FFFFFF'};font-family:'Archivo',sans-serif;font-size:${isOk || isClear ? '13px' : '20px'};font-weight:900;cursor:pointer;transition:all 0.14s ease;">
                ${isClear ? '⌫' : k}
              </button>
            `;
          }).join("")}
        </div>

        <p id="sb-pin-erro" style="font-size:11.5px;font-weight:700;color:#ff7b8e;margin:0;min-height:16px;"></p>
      </div>
    `;

    document.body.appendChild(wrap);
    const erroEl = document.getElementById("sb-pin-erro");

    function atualizarBolinhas() {
      wrap.querySelectorAll("[data-dot]").forEach((dot, idx) => {
        if (idx < pinAtual.length) {
          dot.style.background = "#FFFFFF";
          dot.style.transform = "scale(1.15)";
        } else {
          dot.style.background = "rgba(255,255,255,0.18)";
          dot.style.transform = "scale(1)";
        }
      });
    }

    async function enviarPin() {
      if (pinAtual.length < 4) {
        erroEl.textContent = "Digite pelo menos 4 dígitos.";
        return;
      }
      erroEl.textContent = "Validando...";

      try {
        const res = await fetch(urlAtual, {
          method: "POST",
          body: JSON.stringify({ action: "validarPin", pin: pinAtual })
        });
        const data = await res.json();

        if (data && data.status === "sucesso") {
          localStorage.setItem(API_STORAGE_KEY, urlAtual);
          sessionStorage.setItem(SESSION_PIN_KEY, pinAtual);
          document.removeEventListener("keydown", onKeyDown);
          wrap.remove();
          if (window.SHITBOT_HUB.ADMIN && window.SHITBOT_HUB.ADMIN.carregarDados) {
            window.SHITBOT_HUB.ADMIN.carregarDados(data.criadoAgora ? "PIN Mestre criado!" : null);
          }
        } else {
          erroEl.textContent = (data && data.detalhe) || "PIN incorreto!";
          pinAtual = "";
          atualizarBolinhas();
        }
      } catch (err) {
        erroEl.textContent = "Erro de conexão com a planilha.";
      }
    }

    function acionarTecla(k, btnEl) {
      erroEl.textContent = "";
      if (btnEl && k !== "OK") {
        btnEl.style.background = "#E11D3A";
        btnEl.style.borderColor = "#FFFFFF";
        setTimeout(() => {
          btnEl.style.background = "#1C1C22";
          btnEl.style.borderColor = "rgba(255,255,255,0.14)";
        }, 160);
      }

      if (k === "C") {
        pinAtual = pinAtual.slice(0, -1);
        atualizarBolinhas();
      } else if (k === "OK") {
        enviarPin();
      } else if (pinAtual.length < 8) {
        pinAtual += k;
        atualizarBolinhas();
      }
    }

    wrap.querySelectorAll("[data-key]").forEach(btn => {
      btn.addEventListener("click", () => acionarTecla(btn.getAttribute("data-key"), btn));
    });

    function onKeyDown(e) {
      if (!document.getElementById("sb-pin-lock")) return;
      if (/^[0-9]$/.test(e.key)) {
        const b = wrap.querySelector(`[data-key="${e.key}"]`);
        acionarTecla(e.key, b);
      } else if (e.key === "Backspace") {
        acionarTecla("C");
      } else if (e.key === "Enter") {
        enviarPin();
      }
    }
    document.addEventListener("keydown", onKeyDown);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!window.SHITBOT_HUB.AUTH.getPin()) {
      mostrarTelaBloqueio();
    }
  });
})();
