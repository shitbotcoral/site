(function(){
  const cfg = window.SHITLABS_CONFIG || {};
  const c = cfg.cores || {};
  const pri = c.primaria || "#0A0A0C";
  const dst = c.destaque || "#E11D3A";
  const bg  = c.fundo || "#F5F5F7";
  function getContrast(hex){
    const h = String(hex).replace("#","");
    if(h.length!==6) return "#FFFFFF";
    const r=parseInt(h.substr(0,2),16), g=parseInt(h.substr(2,2),16), b=parseInt(h.substr(4,2),16);
    return ((r*299 + g*587 + b*114)/1000) >= 155 ? "#0A0A0C" : "#FFFFFF";
  }
  const txtDst = getContrast(dst);
  const txtPri = getContrast(pri);
  const root = document.documentElement;
  root.style.setProperty("--sl-primaria", pri);
  root.style.setProperty("--sl-destaque", dst);
  root.style.setProperty("--sl-fundo", bg);
  root.style.setProperty("--sl-contraste-destaque", txtDst);
  root.style.setProperty("--sl-contraste-primaria", txtPri);
  const st = document.createElement("style");
  st.textContent = `
    body { background-color: var(--sl-fundo) !important; }
    .bg-\\[\\#E11D3A\\], .hover\\:bg-\\[\\#E11D3A\\]:hover { background-color: var(--sl-destaque) !important; color: var(--sl-contraste-destaque) !important; }
    .text-\\[\\#E11D3A\\] { color: var(--sl-destaque) !important; }
    .border-\\[\\#E11D3A\\] { border-color: var(--sl-destaque) !important; }
    .bg-\\[\\#0A0A0C\\], .hover\\:bg-\\[\\#0A0A0C\\]:hover { background-color: var(--sl-primaria) !important; color: var(--sl-contraste-primaria) !important; }
    .tab-btn.active { border-color: var(--sl-destaque) !important; color: var(--sl-destaque) !important; }
  `;
  document.head.appendChild(st);
  document.addEventListener("DOMContentLoaded", () => {
    if(cfg.nomeLoja){
      document.title = document.title.replace(/NP STORE/gi, cfg.nomeLoja);
      document.querySelectorAll("[data-sl-nome]").forEach(el => el.textContent = cfg.nomeLoja);
    }
  });
})();