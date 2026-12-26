/* Mapa do painel: estilos (Ruas, Detalhado, Satélite), botão Enquadrar e volta automática se um estilo falhar.
   "Ruas" (Esri) é o padrão de sempre. Os outros só entram se a pessoa escolher. */
window.NP = window.NP || {};
NP.mapa = (function () {
  const STORAGE_ESTILO = "np_painel_mapa_estilo_v1";
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  const ESTILOS = {
    ruas: { nome: "Ruas", camadas: [[ESRI + "World_Street_Map/MapServer/tile/{z}/{y}/{x}", { attribution: "Esri", maxZoom: 19 }]] },
    detalhado: { nome: "Detalhado", camadas: [["https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19 }]] },
    satelite: { nome: "Satélite", camadas: [
      [ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}", { attribution: "Esri, Maxar", maxZoom: 19 }],
      [ESRI + "Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 }]
    ] }
  };
  let map = null, atual = "", grupo = null, botoes = {};

  function aplicar(chave, salvar) {
    if (!map || !ESTILOS[chave] || chave === atual) return;
    if (grupo) map.removeLayer(grupo);
    atual = chave;
    const camadas = ESTILOS[chave].camadas.map(([url, opc]) => L.tileLayer(url, opc));
    grupo = L.layerGroup(camadas).addTo(map);
    // Se o fundo não carregar nenhuma imagem, volta sozinho pro estilo que funciona
    const meuGrupo = grupo;
    let carregou = false, erros = 0;
    camadas[0].on("tileload", () => { carregou = true; });
    camadas[0].on("tileerror", () => {
      erros++;
      if (carregou || erros < 4 || grupo !== meuGrupo) return;
      const reserva = chave === "ruas" ? "detalhado" : "ruas";
      if (aplicar.falhas[reserva]) return;
      aplicar.falhas[chave] = true;
      aplicar(reserva, false);
      if (NP.app) NP.app.toast(`Mapa ${ESTILOS[chave].nome} fora do ar. Voltei pro ${ESTILOS[reserva].nome}.`, "red");
    });
    Object.keys(botoes).forEach(k => { botoes[k].classList.toggle("is-on", k === chave); botoes[k].setAttribute("aria-pressed", String(k === chave)); });
    if (salvar) { aplicar.falhas = {}; localStorage.setItem(STORAGE_ESTILO, chave); }
  }
  aplicar.falhas = {};

  function criar(id, aoEnquadrar) {
    map = L.map(id).setView([-8.05428, -34.8813], 12);
    const Estilos = L.Control.extend({
      onAdd() {
        const div = L.DomUtil.create("div", "np-mapa-estilos");
        L.DomEvent.disableClickPropagation(div);
        Object.keys(ESTILOS).forEach(k => {
          const b = L.DomUtil.create("button", "", div);
          b.type = "button"; b.textContent = ESTILOS[k].nome;
          b.addEventListener("click", () => aplicar(k, true));
          botoes[k] = b;
        });
        return div;
      }
    });
    map.addControl(new Estilos({ position: "bottomleft" }));
    const Enquadrar = L.Control.extend({
      onAdd() {
        const div = L.DomUtil.create("div", "leaflet-bar");
        const b = L.DomUtil.create("a", "np-mapa-enquadrar", div);
        b.href = "#"; b.title = "Enquadrar todos os pinos"; b.setAttribute("role", "button"); b.setAttribute("aria-label", b.title);
        b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
        L.DomEvent.disableClickPropagation(div);
        b.addEventListener("click", e => { e.preventDefault(); aoEnquadrar(); });
        return div;
      }
    });
    map.addControl(new Enquadrar({ position: "topleft" }));
    const salvo = localStorage.getItem(STORAGE_ESTILO);
    aplicar(ESTILOS[salvo] ? salvo : "ruas", false);
    return map;
  }
  return { criar };
})();
