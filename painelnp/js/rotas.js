window.NP = window.NP || {};

NP.rotas = (function () {
    const STORAGE_ROTAS = "np_painel_rotas_v3";
    const STORAGE_GEO = "np_painel_geocache_v3";
    const STORAGE_BASES = "np_painel_bases_rotas_v1";
    const STORAGE_AGUARDANDO = "np_painel_aguardando_conf_v1";
    const MAX_PARADAS_ROTA = 8;

    const CORES_ROTAS = [
        { nome: "Vermelho", emoji: "🔴", hex: "#dc2626" },
        { nome: "Preto",    emoji: "⚫", hex: "#0a0a0a" },
        { nome: "Azul",     emoji: "🔵", hex: "#2563eb" },
        { nome: "Verde",    emoji: "🟢", hex: "#16a34a" },
        { nome: "Roxo",     emoji: "🟣", hex: "#7c3aed" },
        { nome: "Laranja",  emoji: "🟠", hex: "#ea580c" }
    ];

    let map = null;
    let layerPinos = null;
    let layerLinha = null;
    let rotaFocada = "TODAS";
    let integrarRotas = false;
    let mapaExpandido = false;
    let precisaEnquadrarMapa = true;
    let draggedPedidoId = null;
    let geocodingAtivo = false;
    let pedidoAjustePinoId = null;
    let modoCliqueMapaPinoId = null;
    let renderDesenhoToken = 0;
    let detalhesAbertos = new Set();
    let metricasCache = {};
    let geometriaRuaCache = {};

    let basesState = {
        partida: { texto: "", travado: false, lat: null, lng: null },
        destino: { texto: "", travado: false, lat: null, lng: null }
    };

    let rotasData = [
        { id: "rota-fixa-1", nome: "ROTA 1", fixa: true, pedidos: [] },
        { id: "rota-fixa-2", nome: "ROTA 2", fixa: true, pedidos: [] }
    ];
    let aguardandoConfirmacao = [];
    let geoCache = {};

    function init() {
        try {
            const savedRotas = JSON.parse(localStorage.getItem(STORAGE_ROTAS) || "null");
            if (Array.isArray(savedRotas) && savedRotas.length >= 2) {
                savedRotas[0].fixa = true;
                savedRotas[1].fixa = true;
                rotasData = savedRotas;
            }
            geoCache = JSON.parse(localStorage.getItem(STORAGE_GEO) || "{}");
            const savedBases = JSON.parse(localStorage.getItem(STORAGE_BASES) || "null");
            if (savedBases && savedBases.partida && savedBases.destino) {
                basesState = savedBases;
            }
            aguardandoConfirmacao = JSON.parse(localStorage.getItem(STORAGE_AGUARDANDO) || "[]");
            atualizarUIControleBases();

            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape") {
                    if (modoCliqueMapaPinoId) cancelarCliqueNoMapa();
                    else if (mapaExpandido) toggleExpandirMapa();
                }
            });
        } catch (e) {
            console.error("Erro ao carregar rotas:", e);
        }
    }

    function salvarEstadoRotas() {
        localStorage.setItem(STORAGE_ROTAS, JSON.stringify(rotasData));
        localStorage.setItem(STORAGE_GEO, JSON.stringify(geoCache));
        localStorage.setItem(STORAGE_BASES, JSON.stringify(basesState));
        localStorage.setItem(STORAGE_AGUARDANDO, JSON.stringify(aguardandoConfirmacao));
    }

    function normalizarTexto(s) {
        return String(s || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[’'`]/g, "'")
            .trim();
    }

    function extrairCidadeEsperada(enderecoBruto) {
        const norm = normalizarTexto(enderecoBruto);
        const cidadesConhecidas = [
            "recife", "olinda", "jaboatao", "paulista", "camaragibe",
            "cabo de santo agostinho", "sao lourenco", "igarassu",
            "abreu e lima", "moreno", "itamaraca", "bezerros", "caruaru", "goiana"
        ];
        for (const cid of cidadesConhecidas) {
            if (norm.includes(cid)) return cid;
        }
        return "";
    }

    function verificarDivergenciaCidade(enderecoOriginal, enderecoEncontrado) {
        if (!enderecoEncontrado) return false;
        const cidEsp = extrairCidadeEsperada(enderecoOriginal);
        if (!cidEsp) return false;
        const encNorm = normalizarTexto(enderecoEncontrado);
        return !encNorm.includes(cidEsp);
    }

    function centralizarNaPartida() {
        if (!map) return;
        if (basesState.partida.travado && basesState.partida.lat && basesState.partida.lng) {
            map.setView([basesState.partida.lat, basesState.partida.lng], 15);
            NP.app.toast("🏁 Centralizado no Ponto de Partida.");
        } else {
            NP.app.toast("⚠️ Trave um Ponto de Partida primeiro!", "red");
        }
    }

    function toggleExpandirMapa() {
        const card = document.getElementById("cardMapaContainer");
        const btn = document.getElementById("btnExpandirMapa");
        if (!card || !btn) return;

        mapaExpandido = !mapaExpandido;
        if (mapaExpandido) {
            card.classList.add("mapa-fullscreen");
            btn.innerHTML = "✕ Reduzir";
        } else {
            card.classList.remove("mapa-fullscreen");
            btn.innerHTML = "⛶ Expandir";
        }
        setTimeout(() => { if (map) map.invalidateSize(); }, 120);
    }

    function atualizarUIControleBases() {
        const inPartida = document.getElementById("inputPontoPartida");
        const btnPartida = document.getElementById("btnTravarPartida");
        if (inPartida && btnPartida) {
            inPartida.value = basesState.partida.texto || "";
            if (basesState.partida.travado) {
                inPartida.disabled = true;
                btnPartida.innerHTML = "🔓 Destravar";
                btnPartida.className = "bg-neutral-700 hover:bg-neutral-950 text-white px-3 py-1.5 rounded-xl text-xs font-extrabold uppercase whitespace-nowrap cursor-pointer transition-all";
            } else {
                inPartida.disabled = false;
                btnPartida.innerHTML = "🔒 Travar";
                btnPartida.className = "bg-neutral-950 hover:bg-red-600 text-white px-3 py-1.5 rounded-xl text-xs font-extrabold uppercase whitespace-nowrap cursor-pointer transition-all";
            }
        }

        const inDestino = document.getElementById("inputPontoDestino");
        const btnDestino = document.getElementById("btnTravarDestino");
        if (inDestino && btnDestino) {
            inDestino.value = basesState.destino.texto || "";
            if (basesState.destino.travado) {
                inDestino.disabled = true;
                btnDestino.innerHTML = "🔓 Destravar";
                btnDestino.className = "bg-neutral-700 hover:bg-neutral-950 text-white px-3 py-1.5 rounded-xl text-xs font-extrabold uppercase whitespace-nowrap cursor-pointer transition-all";
            } else {
                inDestino.disabled = false;
                btnDestino.innerHTML = "🔒 Travar";
                btnDestino.className = "bg-neutral-950 hover:bg-red-600 text-white px-3 py-1.5 rounded-xl text-xs font-extrabold uppercase whitespace-nowrap cursor-pointer transition-all";
            }
        }
    }

    async function toggleTravarBase(tipo) {
        const isPartida = tipo === "partida";
        const input = document.getElementById(isPartida ? "inputPontoPartida" : "inputPontoDestino");
        const base = basesState[tipo];
        if (!input) return;

        if (base.travado) {
            base.travado = false;
            salvarEstadoRotas();
            atualizarUIControleBases();
            input.focus();
            desenharPinosNoMapa();
            NP.app.toast(`🔓 ${isPartida ? 'Partida' : 'Destino'} destravado.`);
            return;
        }

        const endereco = input.value.trim();
        if (!endereco) {
            NP.app.toast(`⚠️ Digite o endereço de ${isPartida ? 'partida' : 'destino'}!`, "red");
            input.focus();
            return;
        }

        NP.app.toast(`🔎 Localizando ${isPartida ? 'partida' : 'destino'}...`);
        const coords = await geocodificarEndereco(endereco);
        base.texto = endereco;
        base.travado = true;
        base.lat = coords ? coords.lat : null;
        base.lng = coords ? coords.lng : null;
        salvarEstadoRotas();
        atualizarUIControleBases();
        precisaEnquadrarMapa = true;
        desenharPinosNoMapa();

        if (coords) NP.app.toast(`${isPartida ? '🏁 Partida' : '🎯 Destino'} travado no mapa!`);
        else NP.app.toast("⚠️ Endereço travado (usará o texto no Maps).");
    }

    function toggleTravarPartida() { toggleTravarBase("partida"); }
    function toggleTravarDestino() { toggleTravarBase("destino"); }

    function toggleIntegrarRotas(forcarEstado = null) {
        integrarRotas = forcarEstado !== null ? forcarEstado : !integrarRotas;
        const btn = document.getElementById("btnIntegrarRotas");
        if (btn) {
            if (integrarRotas) {
                btn.innerHTML = "🔗 Integrar Rotas: ON";
                btn.className = "bg-red-600 text-white border-2 border-red-600 px-3 py-1.5 rounded-xl text-[11px] font-extrabold uppercase cursor-pointer transition-all";
            } else {
                btn.innerHTML = "🔗 Integrar Rotas: OFF";
                btn.className = "bg-white hover:bg-neutral-100 text-neutral-950 border-2 border-neutral-950 px-3 py-1.5 rounded-xl text-[11px] font-extrabold uppercase cursor-pointer transition-all";
            }
        }
        renderizarTudo();
    }

    function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    async function obterRotaRealRuas(pontosLatLng) {
        if (!pontosLatLng || pontosLatLng.length < 2) return null;
        const chave = pontosLatLng.map(p => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(";");
        if (geometriaRuaCache[chave] && metricasCache[chave]) {
            return { coordsRua: geometriaRuaCache[chave], metrica: metricasCache[chave] };
        }

        let kmEst = 0;
        for (let i = 0; i < pontosLatLng.length - 1; i++) {
            kmEst += calcularDistanciaKm(pontosLatLng[i][0], pontosLatLng[i][1], pontosLatLng[i + 1][0], pontosLatLng[i + 1][1]) * 1.32;
        }
        const fallbackMetrica = {
            km: kmEst.toFixed(1),
            min: Math.max(5, Math.round((kmEst / 26) * 60))
        };

        try {
            const coordsStr = pontosLatLng.map(p => `${p[1]},${p[0]}`).join(";");
            const resp = await fetch(`https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`);
            const data = await resp.json();
            if (data && data.code === "Ok" && data.routes && data.routes[0]) {
                const route = data.routes[0];
                const metrica = {
                    km: (route.distance / 1000).toFixed(1),
                    min: Math.max(3, Math.round(route.duration / 60))
                };
                const coordsRua = route.geometry.coordinates.map(c => [c[1], c[0]]);
                geometriaRuaCache[chave] = coordsRua;
                metricasCache[chave] = metrica;
                return { coordsRua, metrica };
            }
        } catch (_) {}

        geometriaRuaCache[chave] = pontosLatLng;
        metricasCache[chave] = fallbackMetrica;
        return { coordsRua: pontosLatLng, metrica: fallbackMetrica };
    }

    async function atualizarMetricasVisuais() {
        const pontosCombinados = [];
        if (basesState.partida.travado && basesState.partida.lat) {
            pontosCombinados.push([basesState.partida.lat, basesState.partida.lng]);
        }

        for (let idx = 0; idx < rotasData.length; idx++) {
            const rota = rotasData[idx];
            const elMetric = document.getElementById(`metrica-${rota.id}`);
            const ptsRota = [];

            if (idx === 0 && basesState.partida.travado && basesState.partida.lat) {
                ptsRota.push([basesState.partida.lat, basesState.partida.lng]);
            }

            rota.pedidos.forEach(id => {
                const g = geoCache[id];
                if (g && g.lat) {
                    ptsRota.push([g.lat, g.lng]);
                    pontosCombinados.push([g.lat, g.lng]);
                }
            });

            if (ptsRota.length >= 2) {
                const res = await obterRotaRealRuas(ptsRota);
                if (elMetric && res && res.metrica) {
                    elMetric.innerText = `• ${res.metrica.km} km (~${res.metrica.min} min)`;
                }
            } else if (elMetric) {
                elMetric.innerText = "";
            }
        }

        if (basesState.destino.travado && basesState.destino.lat && pontosCombinados.length > 0) {
            pontosCombinados.push([basesState.destino.lat, basesState.destino.lng]);
        }

        const barraComb = document.getElementById("resumoMetricasCombinadas");
        if (barraComb) {
            if (integrarRotas && pontosCombinados.length >= 2) {
                const resTotal = await obterRotaRealRuas(pontosCombinados);
                if (resTotal && resTotal.metrica) {
                    barraComb.innerHTML = `<span>🔗 Trajeto Combinado Total</span><span>${resTotal.metrica.km} km • ~${resTotal.metrica.min} min</span>`;
                    barraComb.classList.remove("hidden");
                }
            } else {
                barraComb.classList.add("hidden");
            }
        }
    }

    function otimizarSequencia2Opt(lista, inicioCoord, fimCoord) {
        if (lista.length < 4) return lista;
        const dist = (a, b) => calcularDistanciaKm(a.lat, a.lng, b.lat, b.lng);
        const custoCaminho = (arr) => {
            let total = 0;
            if (inicioCoord) total += dist(inicioCoord, arr[0]);
            for (let i = 0; i < arr.length - 1; i++) total += dist(arr[i], arr[i + 1]);
            if (fimCoord) total += dist(arr[arr.length - 1], fimCoord);
            return total;
        };

        let rota = [...lista];
        let melhorou = true;
        let iteracoes = 0;
        while (melhorou && iteracoes < 25) {
            melhorou = false;
            iteracoes++;
            let melhorCusto = custoCaminho(rota);
            for (let i = 0; i < rota.length - 1; i++) {
                for (let j = i + 1; j < rota.length; j++) {
                    const nova = [...rota.slice(0, i), ...rota.slice(i, j + 1).reverse(), ...rota.slice(j + 1)];
                    const novoCusto = custoCaminho(nova);
                    if (novoCusto < melhorCusto - 0.01) {
                        rota = nova;
                        melhorCusto = novoCusto;
                        melhorou = true;
                    }
                }
            }
        }
        return rota;
    }

    async function sugerirRotasAutomaticas() {
        const { pool } = getPedidosElegiveis();
        if (pool.length === 0) {
            NP.app.toast("⚠️ Nenhum pedido livre em 'Pronto p/ Envio'!", "red");
            return;
        }

        const semGeo = pool.filter(p => !geoCache[p.id]);
        if (semGeo.length > 0) {
            NP.app.toast(`🔎 Localizando ${semGeo.length} endereço(s)...`);
            await geocodificarPendentes();
        }

        const comGeo = pool.filter(p => geoCache[p.id]);
        const semGeoFinal = pool.filter(p => !geoCache[p.id]);
        if (comGeo.length === 0) {
            NP.app.toast("⚠️ Nenhum pedido possui pino válido no mapa.", "red");
            return;
        }

        let refLat = -8.05428;
        let refLng = -34.8813;
        if (basesState.partida.travado && basesState.partida.lat) {
            refLat = basesState.partida.lat;
            refLng = basesState.partida.lng;
        } else {
            for (let i = rotasData.length - 1; i >= 0; i--) {
                const peds = rotasData[i].pedidos;
                if (peds.length > 0 && geoCache[peds[peds.length - 1]]) {
                    refLat = geoCache[peds[peds.length - 1]].lat;
                    refLng = geoCache[peds[peds.length - 1]].lng;
                    break;
                }
            }
        }

        const restantes = [...comGeo];
        const cadeia = [];
        let atualLat = refLat;
        let atualLng = refLng;
        while (restantes.length > 0) {
            let melhorIdx = 0;
            let menorDist = Infinity;
            for (let i = 0; i < restantes.length; i++) {
                const g = geoCache[restantes[i].id];
                const d = calcularDistanciaKm(atualLat, atualLng, g.lat, g.lng);
                if (d < menorDist) { menorDist = d; melhorIdx = i; }
            }
            const escolhido = restantes.splice(melhorIdx, 1)[0];
            cadeia.push(escolhido);
            atualLat = geoCache[escolhido.id].lat;
            atualLng = geoCache[escolhido.id].lng;
        }

        const coordsCadeia = cadeia.map(c => ({ cli: c, lat: geoCache[c.id].lat, lng: geoCache[c.id].lng }));
        const inicioCoord = (basesState.partida.travado && basesState.partida.lat) ? { lat: basesState.partida.lat, lng: basesState.partida.lng } : null;
        const fimCoord = (basesState.destino.travado && basesState.destino.lat) ? { lat: basesState.destino.lat, lng: basesState.destino.lng } : null;

        const otimizados = otimizarSequencia2Opt(coordsCadeia, inicioCoord, fimCoord).map(x => x.cli);
        const filaFinal = [...otimizados, ...semGeoFinal];
        const idsAlocadosAgora = [];

        for (const cli of filaFinal) {
            let rotaAlvo = rotasData.find(r => r.pedidos.length < MAX_PARADAS_ROTA);
            if (!rotaAlvo) {
                const usados = new Set(rotasData.map(r => parseInt(r.nome.replace(/\D/g, ""), 10) || 0));
                let num = 3;
                while (usados.has(num)) num++;
                rotaAlvo = { id: "rota-" + Date.now() + "-" + num, nome: `ROTA ${num}`, fixa: false, pedidos: [] };
                rotasData.push(rotaAlvo);
            }
            rotaAlvo.pedidos.push(cli.id);
            idsAlocadosAgora.push(cli.id);
        }

        salvarEstadoRotas();
        precisaEnquadrarMapa = true;
        toggleIntegrarRotas(true);
        focarRotaNoMapa("TODAS");

        await NP.app.alterarStatusListaIds(idsAlocadosAgora, "🏍️ MOTOQUEIRO FANTASMA", "Sugestão de Rotas");
    }

    async function limparTodasAsRotas() {
        const todosIdsNasRotas = [];
        rotasData.forEach(r => {
            r.pedidos.forEach(id => todosIdsNasRotas.push(id));
            r.pedidos = [];
        });

        if (todosIdsNasRotas.length === 0) {
            NP.app.toast("⚠️ As rotas já estão vazias!", "red");
            return;
        }

        salvarEstadoRotas();
        renderizarTudo();
        await NP.app.alterarStatusListaIds(todosIdsNasRotas, "🎁 PRONTO P/ ENVIO", "Limpar Rotas");
    }

    function primeiroNome(nomeCompleto) {
        if (!nomeCompleto) return "Cliente";
        const p = String(nomeCompleto).trim().split(/\s+/)[0];
        return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    }

    function extrairBairroECidade(enderecoBruto) {
        if (!enderecoBruto) return "Local não informado";
        let e = String(enderecoBruto)
            .replace(/\b\d{5}-?\d{3}\b/g, "")
            .replace(/-PE\b/gi, "")
            .trim()
            .replace(/,\s*$/, "");

        const partesTraco = e.split(/\s+-\s+/);
        if (partesTraco.length >= 2) {
            const posTraco = partesTraco[partesTraco.length - 1].trim();
            return posTraco.split(",").map(s => s.trim()).filter(Boolean).slice(0, 2).join(", ");
        }

        const partesVirgula = e.split(",").map(s => s.trim()).filter(Boolean);
        if (partesVirgula.length >= 2) return partesVirgula.slice(-2).join(", ");
        return e.slice(0, 32);
    }

    function toggleDetalhesCard(pedId) {
        if (detalhesAbertos.has(pedId)) detalhesAbertos.delete(pedId);
        else detalhesAbertos.add(pedId);
        renderizarTudo();
    }

    function getPedidosElegiveis() {
        const todos = (NP.app && NP.app.getTodosPedidos) ? NP.app.getTodosPedidos() : [];
        const idsAlocados = new Set();
        rotasData.forEach(r => r.pedidos.forEach(id => idsAlocados.add(id)));
        aguardandoConfirmacao.forEach(id => idsAlocados.add(id));

        let alterou = false;
        rotasData.forEach(r => {
            const filtrados = r.pedidos.filter(id => {
                const p = todos.find(x => x.id === id);
                return p && !/ENTREGUE|CANCELADO/i.test(p.status);
            });
            if (filtrados.length !== r.pedidos.length) { r.pedidos = filtrados; alterou = true; }
        });

        const aguardandoFiltrado = aguardandoConfirmacao.filter(id => {
            const p = todos.find(x => x.id === id);
            return p && !/ENTREGUE|CANCELADO/i.test(p.status);
        });
        if (aguardandoFiltrado.length !== aguardandoConfirmacao.length) {
            aguardandoConfirmacao = aguardandoFiltrado;
            alterou = true;
        }

        if (alterou) salvarEstadoRotas();

        const pool = todos.filter(p => {
            if (idsAlocados.has(p.id)) return false;
            return p.entrega === "MOTOQUEIRO FANTASMA" && p.status.includes("PRONTO P/ ENVIO");
        });

        return { todos, pool };
    }

    function atualizarBadgeAba() {
        const { pool } = getPedidosElegiveis();
        let totalEmRota = 0;
        rotasData.forEach(r => totalEmRota += r.pedidos.length);
        const badge = document.getElementById("badge-rotas");
        if (badge) badge.innerText = pool.length + totalEmRota + aguardandoConfirmacao.length;
    }

    function aoAbrirAba() {
        if (!map) {
            inicializarMapa();
            precisaEnquadrarMapa = true;
        }
        setTimeout(() => {
            if (map) map.invalidateSize();
            renderizarTudo();
            geocodificarPendentes();
        }, 120);
    }

    function inicializarMapa() {
        const el = document.getElementById("mapaRecife");
        if (!el || typeof L === "undefined") return;
        map = L.map("mapaRecife").setView([-8.05428, -34.8813], 12);
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
            attribution: "Tiles &copy; Esri",
            maxZoom: 19
        }).addTo(map);
        layerPinos = L.layerGroup().addTo(map);
        layerLinha = L.layerGroup().addTo(map);
    }

    // =========================================================================
    // MOTOR DE GEOCODIFICAÇÃO: ARCGIS WORLD GEOCODER + PHOTON + NOMINATIM
    // =========================================================================
    function limparTextoEndereco(enderecoBruto) {
        return String(enderecoBruto || "")
            .replace(/[’'`]/g, "'")
            .replace(/\b(APT|APTO|APARTAMENTO|BLOCO|BL|SALA|GRUPO|LOJA|ANDAR|EDF|EDIFICIO|EDIFÍCIO|COND|CONDOMINIO|CONDOMÍNIO|PROXIMO|PRÓXIMO|AO LADO|DE FRENTE|VIZINHO)\s+[A-Z0-9-]+/gi, "")
            .replace(/\s+/g, " ")
            .trim();
    }

    async function consultarArcGIS(textoBusca, cidadeEsperada = "") {
        try {
            const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&singleLine=${encodeURIComponent(textoBusca)}&countryCode=BRA&location=-34.8813,-8.05428&maxLocations=5`;
            const resp = await fetch(url);
            const data = await resp.json();
            if (!data || !Array.isArray(data.candidates) || data.candidates.length === 0) return [];

            // Filtra apenas candidatos em Pernambuco
            let candidatos = data.candidates.filter(c => {
                const addrNorm = normalizarTexto(c.address);
                return addrNorm.includes("pernambuco") || addrNorm.includes(", pe");
            });

            if (candidatos.length === 0) candidatos = data.candidates;

            // Se sabemos a cidade esperada (ex: "recife"), prioriza candidatos daquela cidade
            if (cidadeEsperada) {
                const daCidade = candidatos.filter(c => normalizarTexto(c.address).includes(cidadeEsperada));
                if (daCidade.length > 0) candidatos = daCidade;
            }

            return candidatos.map(c => ({
                lat: c.location.y,
                lng: c.location.x,
                matchedAddress: c.address,
                score: Math.round(c.score || 0),
                fonte: "ArcGIS"
            }));
        } catch (err) {
            console.warn("ArcGIS erro:", err);
            return [];
        }
    }

    async function consultarPhoton(textoBusca, cidadeEsperada = "") {
        try {
            const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(textoBusca)}&lat=-8.05428&lon=-34.8813&limit=5`;
            const resp = await fetch(url);
            const data = await resp.json();
            if (!data || !Array.isArray(data.features) || data.features.length === 0) return [];

            let feats = data.features.filter(f => {
                const p = f.properties || {};
                const full = normalizarTexto(`${p.name || ""} ${p.street || ""} ${p.district || ""} ${p.city || ""} ${p.state || ""}`);
                return !cidadeEsperada || full.includes(cidadeEsperada);
            });

            if (feats.length === 0) return [];

            return feats.map(f => {
                const p = f.properties || {};
                const label = [p.street || p.name, p.housenumber, p.district, p.city, p.state].filter(Boolean).join(", ");
                return {
                    lat: f.geometry.coordinates[1],
                    lng: f.geometry.coordinates[0],
                    matchedAddress: label || textoBusca,
                    score: 85,
                    fonte: "Photon"
                };
            });
        } catch (_) {
            return [];
        }
    }

    async function geocodificarEndereco(enderecoTexto) {
        const cidadeEsp = extrairCidadeEsperada(enderecoTexto);
        const limpo = limparTextoEndereco(enderecoTexto);
        // Remove CEP caso o cliente tenha digitado CEP de outra cidade (ex: SC-024)
        const semCep = limpo.replace(/\b\d{5}-?\d{3}\b/g, "").replace(/,\s*$/, "").trim();

        // 1ª Tentativa: ArcGIS com endereço limpo (sem CEP potencialmente errado, mas com rua + número + bairro + cidade)
        let cands = await consultarArcGIS(semCep, cidadeEsp);
        if (cands.length > 0 && cands[0].score >= 75) return cands[0];

        // 2ª Tentativa: ArcGIS com endereço completo original
        if (limpo !== semCep) {
            const candsFull = await consultarArcGIS(limpo, cidadeEsp);
            if (candsFull.length > 0 && candsFull[0].score >= 75) return candsFull[0];
        }

        // 3ª Tentativa: Photon (OpenStreetMap) com viés em Recife
        const candsPhoton = await consultarPhoton(semCep, cidadeEsp);
        if (candsPhoton.length > 0) return candsPhoton[0];

        // 4ª Tentativa: Retorna o melhor candidato que o ArcGIS tiver encontrado
        if (cands.length > 0) return cands[0];
        return null;
    }

    async function geocodificarPendentes() {
        if (geocodingAtivo) return;
        const { todos, pool } = getPedidosElegiveis();
        const idsAlvo = new Set(pool.map(p => p.id));
        rotasData.forEach(r => r.pedidos.forEach(id => idsAlvo.add(id)));

        const listaParaBuscar = [...idsAlvo]
            .map(id => todos.find(p => p.id === id))
            .filter(p => p && !geoCache[p.id]);

        const statusEl = document.getElementById("statusGeocode");
        if (listaParaBuscar.length === 0) {
            if (statusEl) statusEl.innerText = "Pinos OK ✓";
            desenharPinosNoMapa();
            return;
        }

        geocodingAtivo = true;
        for (let i = 0; i < listaParaBuscar.length; i++) {
            const p = listaParaBuscar[i];
            if (statusEl) statusEl.innerText = `Localizando ${i + 1}/${listaParaBuscar.length}...`;
            try {
                const res = await geocodificarEndereco(p.endereco);
                if (res) {
                    geoCache[p.id] = {
                        lat: res.lat,
                        lng: res.lng,
                        matchedAddress: res.matchedAddress,
                        score: res.score,
                        manual: false
                    };
                    salvarEstadoRotas();
                    desenharPinosNoMapa();
                }
            } catch (err) {
                console.warn("Falha geocode:", p.id, err);
            }
            await new Promise(r => setTimeout(r, 250));
        }

        geocodingAtivo = false;
        if (statusEl) statusEl.innerText = "Pinos OK ✓";
        renderizarTudo();
    }

    // =========================================================================
    // MODAL DE CONFERÊNCIA E AJUSTE DE PINO + CLIQUE DIRETO NO MAPA
    // =========================================================================
    function ajustarPinoManual(pedidoId) {
        const { todos } = getPedidosElegiveis();
        const cli = todos.find(p => p.id === pedidoId);
        if (!cli) return;

        pedidoAjustePinoId = pedidoId;
        document.getElementById("subtituloModalPino").innerText = `${cli.id} — ${cli.nome}`;
        document.getElementById("enderecoOriginalModalPino").innerText = cli.endereco;

        const g = geoCache[pedidoId];
        const elEnc = document.getElementById("enderecoEncontradoModalPino");
        if (g) {
            elEnc.innerText = g.matchedAddress
                ? `${g.matchedAddress} (${g.lat.toFixed(5)}, ${g.lng.toFixed(5)})`
                : `Coordenadas manuais (${g.lat.toFixed(5)}, ${g.lng.toFixed(5)})`;
        } else {
            elEnc.innerText = "⚠️ Ainda não localizado";
        }

        document.getElementById("inputBuscaRuaPino").value = limparTextoEndereco(cli.endereco);
        document.getElementById("listaCandidatosPino").innerHTML = "";

        const modal = document.getElementById("modalAjustarPino");
        modal.classList.remove("hidden");
        modal.classList.add("flex");
    }

    function fecharModalPino() {
        const modal = document.getElementById("modalAjustarPino");
        if (modal) {
            modal.classList.add("hidden");
            modal.classList.remove("flex");
        }
        pedidoAjustePinoId = null;
    }

    function abrirConferenciaGoogleMaps() {
        const end = document.getElementById("enderecoOriginalModalPino")?.innerText || "";
        if (!end) return;
        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(end)}`, "_blank");
    }

    async function buscarCandidatosPino() {
        if (!pedidoAjustePinoId) return;
        const termo = document.getElementById("inputBuscaRuaPino").value.trim();
        const listaEl = document.getElementById("listaCandidatosPino");
        if (!termo) { NP.app.toast("⚠️ Digite um endereço para buscar!", "red"); return; }

        listaEl.innerHTML = `<div class="text-[11px] font-bold text-neutral-500 py-2">🔎 Buscando opções no ArcGIS e Photon...</div>`;
        const cidEsp = extrairCidadeEsperada(termo);
        const [cArc, cPho] = await Promise.all([
            consultarArcGIS(termo, cidEsp),
            consultarPhoton(termo, cidEsp)
        ]);
        const todosCands = [...cArc, ...cPho].slice(0, 5);

        if (todosCands.length === 0) {
            listaEl.innerHTML = `<div class="text-[11px] font-bold text-red-600 py-2">Nenhum resultado. Use o botão "🖱️ Clicar no Mapa" abaixo!</div>`;
            return;
        }

        listaEl.innerHTML = todosCands.map((c, idx) => `
            <button onclick="NP.rotas.selecionarCandidatoPino(${c.lat}, ${c.lng}, '${c.matchedAddress.replace(/'/g, "\\'")}')"
                    class="w-full text-left bg-neutral-50 hover:bg-emerald-50 border border-neutral-300 hover:border-emerald-600 rounded-xl p-2 transition-all cursor-pointer flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-neutral-900 leading-snug">${c.matchedAddress}</span>
                <span class="font-mono text-[10px] font-extrabold bg-neutral-950 text-white px-2 py-0.5 rounded shrink-0">${c.fonte} ${c.score}%</span>
            </button>
        `).join("");
    }

    function selecionarCandidatoPino(lat, lng, matchedAddress) {
        if (!pedidoAjustePinoId) return;
        const idSalvo = pedidoAjustePinoId;
        geoCache[idSalvo] = {
            lat: Number(lat),
            lng: Number(lng),
            matchedAddress: matchedAddress,
            score: 100,
            manual: true
        };
        salvarEstadoRotas();
        fecharModalPino();
        renderizarTudo();
        if (map) map.setView([Number(lat), Number(lng)], 16);
        NP.app.toast(`✅ Pino de ${idSalvo} atualizado!`);
    }

    function ativarCliqueNoMapaParaPino() {
        if (!pedidoAjustePinoId || !map) return;
        modoCliqueMapaPinoId = pedidoAjustePinoId;
        fecharModalPino();

        const mapaEl = document.getElementById("mapaRecife");
        if (mapaEl) mapaEl.style.cursor = "crosshair";
        NP.app.toast(`🖱️ Clique no mapa exatamente onde fica ${modoCliqueMapaPinoId}!`, "info");

        map.once("click", function (e) {
            if (!modoCliqueMapaPinoId) return;
            const idAlvo = modoCliqueMapaPinoId;
            modoCliqueMapaPinoId = null;
            if (mapaEl) mapaEl.style.cursor = "";

            geoCache[idAlvo] = {
                lat: e.latlng.lat,
                lng: e.latlng.lng,
                matchedAddress: "Marcado manualmente no mapa",
                score: 100,
                manual: true
            };
            salvarEstadoRotas();
            renderizarTudo();
            NP.app.toast(`✅ Pino de ${idAlvo} cravado no mapa!`);
        });
    }

    function cancelarCliqueNoMapa() {
        modoCliqueMapaPinoId = null;
        const mapaEl = document.getElementById("mapaRecife");
        if (mapaEl) mapaEl.style.cursor = "";
    }

    // =========================================================================
    // DESENHO DO MAPA (TRAÇADOS REAIS SEGUINDO AS RUAS + CORES DAS ROTAS)
    // =========================================================================
    async function desenharPinosNoMapa() {
        if (!map || !layerPinos || !layerLinha) return;
        const meuToken = ++renderDesenhoToken;

        layerPinos.clearLayers();
        layerLinha.clearLayers();

        const { todos, pool } = getPedidosElegiveis();
        const bounds = [];

        const legendaEl = document.getElementById("legendaMapa");
        if (legendaEl) {
            const itensLeg = [];
            if (basesState.partida.travado && basesState.partida.lat) itensLeg.push(`<span class="inline-flex items-center gap-1 text-neutral-600">🏁 Saída</span>`);
            if (basesState.destino.travado && basesState.destino.lat) itensLeg.push(`<span class="inline-flex items-center gap-1 text-neutral-600">🎯 Fim</span>`);
            itensLeg.push(`<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-neutral-400 inline-block"></span> Pronto (${pool.length})</span>`);
            rotasData.forEach((r, idx) => {
                const cor = CORES_ROTAS[idx % CORES_ROTAS.length];
                itensLeg.push(`<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:${cor.hex}"></span> ${r.nome} (${r.pedidos.length}/${MAX_PARADAS_ROTA})</span>`);
            });
            legendaEl.innerHTML = itensLeg.join("");
        }

        let coordPartida = null;
        if (basesState.partida.travado && basesState.partida.lat && basesState.partida.lng) {
            coordPartida = [basesState.partida.lat, basesState.partida.lng];
            const iconPartida = L.divIcon({
                className: "",
                html: `<div class="np-pin" style="width:26px;height:26px;background:#525252;border-color:#e5e5e5;font-size:12px;opacity:0.95;">🏁</div>`,
                iconSize: [26, 26], iconAnchor: [13, 13]
            });
            layerPinos.addLayer(L.marker(coordPartida, { icon: iconPartida, zIndexOffset: 900 })
                .bindPopup(`<strong>🏁 PONTO DE PARTIDA</strong><br><span style="font-size:11px">${basesState.partida.texto}</span>`));
            bounds.push(coordPartida);
        }

        let coordDestino = null;
        if (basesState.destino.travado && basesState.destino.lat && basesState.destino.lng) {
            coordDestino = [basesState.destino.lat, basesState.destino.lng];
            const iconDestino = L.divIcon({
                className: "",
                html: `<div class="np-pin" style="width:26px;height:26px;background:#525252;border-color:#e5e5e5;font-size:12px;opacity:0.95;">🎯</div>`,
                iconSize: [26, 26], iconAnchor: [13, 13]
            });
            layerPinos.addLayer(L.marker(coordDestino, { icon: iconDestino, zIndexOffset: 900 })
                .bindPopup(`<strong>🎯 PONTO DE DESTINO</strong><br><span style="font-size:11px">${basesState.destino.texto}</span>`));
            bounds.push(coordDestino);
        }

        if (rotaFocada === "TODAS") {
            pool.forEach(cli => {
                const geo = geoCache[cli.id];
                if (!geo) return;
                const numCurto = cli.id.replace(/\D/g, "");
                const icon = L.divIcon({
                    className: "",
                    html: `<div class="np-pin" style="width:26px;height:26px;background:#737373;">${numCurto}</div>`,
                    iconSize: [26, 26], iconAnchor: [13, 13]
                });
                layerPinos.addLayer(L.marker([geo.lat, geo.lng], { icon })
                    .bindPopup(`<strong>${cli.id} - ${cli.nome}</strong><br><span style="font-size:11px">${cli.item}</span><br><span style="font-size:11px;color:#525252">${cli.endereco}</span>`));
                bounds.push([geo.lat, geo.lng]);
            });
        }

        let ultimaCoordRotaAnterior = null;
        let ultimaCoordGeral = null;
        const trechosParaDesenhar = [];

        rotasData.forEach((rota, idx) => {
            const cor = CORES_ROTAS[idx % CORES_ROTAS.length];
            const coordsEntregas = [];

            rota.pedidos.forEach((pedId, seqIdx) => {
                const cli = todos.find(p => p.id === pedId);
                const geo = geoCache[pedId];
                if (!cli || !geo) return;

                const coordAtual = [geo.lat, geo.lng];
                coordsEntregas.push(coordAtual);

                if (rotaFocada === "TODAS" || rotaFocada === rota.id) {
                    const numPedido = cli.id.replace(/\D/g, "");
                    const ordemEntrega = seqIdx + 1;

                    const icon = L.divIcon({
                        className: "",
                        html: `
                            <div class="np-pin-wrapper" style="width:30px;height:30px;">
                                <div class="np-pin" style="width:30px;height:30px;background:${cor.hex};">${numPedido}</div>
                                <span class="np-pin-order-badge">${ordemEntrega}</span>
                            </div>
                        `,
                        iconSize: [30, 30], iconAnchor: [15, 15]
                    });

                    layerPinos.addLayer(L.marker(coordAtual, { icon })
                        .bindPopup(`<strong>[${rota.nome} • ${ordemEntrega}ª Parada]</strong><br><strong>${cli.id} - ${cli.nome}</strong><br><span style="font-size:11px">${cli.item}</span><br><span style="font-size:11px">${cli.endereco}</span>`));
                    bounds.push(coordAtual);
                }
            });

            if (coordsEntregas.length > 0) {
                const deveDesenharEstaRota = (rotaFocada === "TODAS" || rotaFocada === rota.id);
                if (deveDesenharEstaRota) {
                    if (integrarRotas && ultimaCoordRotaAnterior) {
                        trechosParaDesenhar.push({
                            pts: [ultimaCoordRotaAnterior, coordsEntregas[0]],
                            cor: cor.hex, weight: 4.5, opacity: 0.85, dashArray: "6, 8"
                        });
                    } else if (coordPartida) {
                        trechosParaDesenhar.push({
                            pts: [coordPartida, coordsEntregas[0]],
                            cor: "#737373", weight: 3.5, opacity: 0.7, dashArray: "6, 8"
                        });
                    }

                    if (coordsEntregas.length > 1) {
                        trechosParaDesenhar.push({
                            pts: coordsEntregas,
                            cor: cor.hex, weight: 5.5, opacity: 0.92, dashArray: null
                        });
                    }

                    if (rotaFocada === rota.id && coordDestino) {
                        trechosParaDesenhar.push({
                            pts: [coordsEntregas[coordsEntregas.length - 1], coordDestino],
                            cor: "#737373", weight: 3.5, opacity: 0.7, dashArray: "6, 8"
                        });
                    }
                }

                ultimaCoordRotaAnterior = coordsEntregas[coordsEntregas.length - 1];
                ultimaCoordGeral = coordsEntregas[coordsEntregas.length - 1];
            }
        });

        if (rotaFocada === "TODAS" && coordDestino && ultimaCoordGeral) {
            trechosParaDesenhar.push({
                pts: [ultimaCoordGeral, coordDestino],
                cor: "#737373", weight: 3.5, opacity: 0.7, dashArray: "6, 8"
            });
        }

        if (precisaEnquadrarMapa && bounds.length > 0) {
            map.fitBounds(bounds, { padding: [32, 32], maxZoom: 15 });
            precisaEnquadrarMapa = false;
        }

        for (const t of trechosParaDesenhar) {
            const res = await obterRotaRealRuas(t.pts);
            if (meuToken !== renderDesenhoToken) return; // Evita sobrepor traçado antigo
            const caminho = (res && res.coordsRua) ? res.coordsRua : t.pts;
            const opts = { color: t.cor, weight: t.weight, opacity: t.opacity, lineJoin: "round", lineCap: "round" };
            if (t.dashArray) opts.dashArray = t.dashArray;
            layerLinha.addLayer(L.polyline(caminho, opts));
        }
    }

    function focarRotaNoMapa(rotaId) {
        rotaFocada = rotaId;
        precisaEnquadrarMapa = true;
        const tituloEl = document.getElementById("tituloMapaFoco");
        const btnTodas = document.getElementById("btnFocoTodas");

        if (rotaId === "TODAS") {
            if (tituloEl) tituloEl.innerText = "🗺️ Mapa Geral • Recife";
            if (btnTodas) btnTodas.className = "bg-neutral-950 text-white px-3 py-1.5 rounded-xl text-[11px] font-extrabold uppercase cursor-pointer transition-all";
        } else {
            const rota = rotasData.find(r => r.id === rotaId);
            if (tituloEl && rota) tituloEl.innerText = `🎯 ${rota.nome} (${rota.pedidos.length}/${MAX_PARADAS_ROTA})`;
            if (btnTodas) btnTodas.className = "bg-white hover:bg-neutral-100 text-neutral-950 border-2 border-neutral-950 px-3 py-1.5 rounded-xl text-[11px] font-extrabold uppercase cursor-pointer transition-all";
        }
        renderizarTudo();
    }

    function criarNovaRota() {
        const usados = new Set(rotasData.map(r => parseInt(r.nome.replace(/\D/g, ""), 10) || 0));
        let num = 3;
        while (usados.has(num)) num++;

        const nova = { id: "rota-" + Date.now(), nome: `ROTA ${num}`, fixa: false, pedidos: [] };
        rotasData.push(nova);
        salvarEstadoRotas();
        renderizarTudo();
        NP.app.toast(`➕ ${nova.nome} criada!`);
    }

    function removerRota(rotaId) {
        const rota = rotasData.find(r => r.id === rotaId);
        if (!rota || rota.fixa) return;
        if (rota.pedidos.length > 0) {
            NP.app.toast("⚠️ Esvazie os pedidos da rota antes de excluir!", "red");
            return;
        }
        rotasData = rotasData.filter(r => r.id !== rotaId);
        if (rotaFocada === rotaId) rotaFocada = "TODAS";
        salvarEstadoRotas();
        renderizarTudo();
        NP.app.toast(`🗑️ ${rota.nome} removida!`);
    }

    function onDragStart(event, pedidoId) {
        draggedPedidoId = pedidoId;
        event.dataTransfer.setData("text/plain", pedidoId);
        setTimeout(() => { if (event.target && event.target.classList) event.target.classList.add("card-dragging"); }, 0);
    }

    function onDragEnd(event) {
        if (event.target && event.target.classList) event.target.classList.remove("card-dragging");
        document.querySelectorAll(".drop-indicator-top").forEach(el => el.classList.remove("drop-indicator-top"));
    }

    function onCardDragOver(event) {
        event.preventDefault();
        event.stopPropagation();
        document.querySelectorAll(".drop-indicator-top").forEach(el => {
            if (el !== event.currentTarget) el.classList.remove("drop-indicator-top");
        });
        if (event.currentTarget && event.currentTarget.dataset.pedId !== draggedPedidoId) {
            event.currentTarget.classList.add("drop-indicator-top");
        }
    }

    function onCardDragLeave(event) {
        if (event.currentTarget) event.currentTarget.classList.remove("drop-indicator-top");
    }

    async function onCardDrop(event, targetRotaId, targetPedId) {
        event.preventDefault();
        event.stopPropagation();
        onDragEnd(event);
        document.querySelectorAll(".drag-over").forEach(el => el.classList.remove("drag-over"));

        const pedId = draggedPedidoId || event.dataTransfer.getData("text/plain");
        if (!pedId || pedId === targetPedId) return;
        await alocarPedidoNaRota(pedId, targetRotaId, targetPedId);
    }

    function allowDrop(event) {
        event.preventDefault();
        if (event.currentTarget && event.currentTarget.classList) event.currentTarget.classList.add("drag-over");
    }

    function leaveDrop(event) {
        if (event.currentTarget && event.currentTarget.classList) event.currentTarget.classList.remove("drag-over");
    }

    async function dropNaRota(event, rotaId) {
        event.preventDefault();
        leaveDrop(event);
        onDragEnd(event);
        const pedId = draggedPedidoId || event.dataTransfer.getData("text/plain");
        if (!pedId) return;
        await alocarPedidoNaRota(pedId, rotaId, null);
    }

    async function dropNoPool(event) {
        event.preventDefault();
        leaveDrop(event);
        onDragEnd(event);
        const pedId = draggedPedidoId || event.dataTransfer.getData("text/plain");
        if (!pedId) return;
        await devolverPedidoAoPool(pedId);
    }

    async function alocarPedidoNaRota(pedId, rotaId, antesDePedId = null) {
        const destino = rotasData.find(r => r.id === rotaId);
        if (!destino) return;

        if (!destino.pedidos.includes(pedId) && destino.pedidos.length >= MAX_PARADAS_ROTA) {
            NP.app.toast(`⚠️ Máximo de ${MAX_PARADAS_ROTA} paradas na ${destino.nome}!`, "red");
            renderizarTudo();
            return;
        }

        rotasData.forEach(r => { r.pedidos = r.pedidos.filter(id => id !== pedId); });
        aguardandoConfirmacao = aguardandoConfirmacao.filter(id => id !== pedId);

        if (antesDePedId && destino.pedidos.includes(antesDePedId)) {
            const idxAlvo = destino.pedidos.indexOf(antesDePedId);
            destino.pedidos.splice(idxAlvo, 0, pedId);
        } else {
            destino.pedidos.push(pedId);
        }

        salvarEstadoRotas();
        renderizarTudo();

        const { todos } = getPedidosElegiveis();
        const cli = todos.find(p => p.id === pedId);
        if (cli && cli.status !== "🏍️ MOTOQUEIRO FANTASMA") {
            await NP.app.alterarStatusPlanilha(pedId, "🏍️ MOTOQUEIRO FANTASMA", `Alocado na ${destino.nome}`);
        }
    }

    async function devolverPedidoAoPool(pedId) {
        let estavaEmRotaOuAguardando = false;
        rotasData.forEach(r => {
            if (r.pedidos.includes(pedId)) {
                r.pedidos = r.pedidos.filter(id => id !== pedId);
                estavaEmRotaOuAguardando = true;
            }
        });
        if (aguardandoConfirmacao.includes(pedId)) {
            aguardandoConfirmacao = aguardandoConfirmacao.filter(id => id !== pedId);
            estavaEmRotaOuAguardando = true;
        }

        if (estavaEmRotaOuAguardando) {
            salvarEstadoRotas();
            renderizarTudo();
            await NP.app.alterarStatusPlanilha(pedId, "🎁 PRONTO P/ ENVIO", "Retornado para Pronto p/ Envio");
        }
    }

    function moverOrdemNaRota(rotaId, pedId, direcao) {
        const rota = rotasData.find(r => r.id === rotaId);
        if (!rota) return;
        const idx = rota.pedidos.indexOf(pedId);
        const novoIdx = idx + direcao;
        if (idx < 0 || novoIdx < 0 || novoIdx >= rota.pedidos.length) return;

        const temp = rota.pedidos[idx];
        rota.pedidos[idx] = rota.pedidos[novoIdx];
        rota.pedidos[novoIdx] = temp;
        salvarEstadoRotas();
        renderizarTudo();
    }

    function enviarZapConfirmacaoEntrega(pedId) {
        const { todos } = getPedidosElegiveis();
        const cli = todos.find(p => p.id === pedId);
        if (!cli) return;

        const msg = `Fala ${primeiroNome(cli.nome)}, tudo certo? 🏴‍☠️🇾🇪\n\nPassando pra confirmar se o seu pedido *${cli.id}* (${cli.item}) já foi entregue certinho pelo nosso motoqueiro!\n\nQualquer coisa é só falar por aqui. Tamo junto! 🔥`;
        const link = NP.templates.gerarLinkWhatsApp(cli.whatsapp, msg);
        window.open(link, "_blank");
    }

    function moverParaAguardandoConfirmacao(pedId) {
        rotasData.forEach(r => { r.pedidos = r.pedidos.filter(id => id !== pedId); });
        if (!aguardandoConfirmacao.includes(pedId)) {
            aguardandoConfirmacao.push(pedId);
        }
        salvarEstadoRotas();
        renderizarTudo();
        NP.app.toast(`⏳ ${pedId} aguardando confirmação.`);
    }

    function abrirModalConfirmarEntrega(pedId) {
        const { todos } = getPedidosElegiveis();
        const cli = todos.find(p => p.id === pedId);
        if (!cli) return;

        const modal = document.getElementById("modalConfirmarEntrega");
        const detalhes = document.getElementById("detalhesModalEntrega");
        const btnSim = document.getElementById("btnConfirmarEntregaSim");
        const btnZap = document.getElementById("btnZapModalEntrega");
        if (!modal || !detalhes || !btnSim) return;

        detalhes.innerHTML = `
            <div class="flex items-center justify-between border-b border-neutral-200 pb-1.5">
                <span class="font-mono font-extrabold text-red-600 text-sm">${cli.id}</span>
                <span class="font-mono text-[11px] text-neutral-500">${cli.whatsapp}</span>
            </div>
            <p class="font-extrabold text-neutral-950 text-sm pt-1">${cli.nome}</p>
            <p class="font-bold text-red-600">👕 ${cli.item} (${cli.qtd} ${cli.qtd > 1 ? 'peças' : 'peça'})</p>
            <p class="text-neutral-600 leading-snug">📍 ${cli.endereco}</p>
        `;

        if (btnZap) btnZap.onclick = () => enviarZapConfirmacaoEntrega(pedId);
        btnSim.onclick = () => confirmarEntregaDefinitiva(pedId);
        modal.classList.remove("hidden");
        modal.classList.add("flex");
    }

    function fecharModalEntrega() {
        const modal = document.getElementById("modalConfirmarEntrega");
        if (modal) {
            modal.classList.add("hidden");
            modal.classList.remove("flex");
        }
    }

    async function confirmarEntregaDefinitiva(pedId) {
        fecharModalEntrega();
        aguardandoConfirmacao = aguardandoConfirmacao.filter(id => id !== pedId);
        rotasData.forEach(r => { r.pedidos = r.pedidos.filter(id => id !== pedId); });
        salvarEstadoRotas();
        renderizarTudo();
        await NP.app.alterarStatusPlanilha(pedId, "🤝 ENTREGUE", "Entrega Confirmada");
    }

    function gerarUrlGoogleMaps(rota, idxRota) {
        const { todos } = getPedidosElegiveis();
        const listaEnderecos = rota.pedidos
            .map(id => todos.find(p => p.id === id))
            .filter(Boolean)
            .map(cli => {
                const geo = geoCache[cli.id];
                return (geo && geo.lat && geo.lng) ? `${geo.lat},${geo.lng}` : cli.endereco;
            });

        if (listaEnderecos.length === 0) return "";

        let origem = "";
        if (integrarRotas && idxRota > 0) {
            for (let k = idxRota - 1; k >= 0; k--) {
                const pedsAnt = rotasData[k].pedidos;
                if (pedsAnt.length > 0) {
                    const ultId = pedsAnt[pedsAnt.length - 1];
                    const ultCli = todos.find(p => p.id === ultId);
                    const ultGeo = geoCache[ultId];
                    if (ultGeo && ultGeo.lat) origem = `${ultGeo.lat},${ultGeo.lng}`;
                    else if (ultCli) origem = encodeURIComponent(ultCli.endereco);
                    break;
                }
            }
        }

        if (!origem && basesState.partida.travado) {
            origem = (basesState.partida.lat && basesState.partida.lng)
                ? `${basesState.partida.lat},${basesState.partida.lng}`
                : encodeURIComponent(basesState.partida.texto);
        }

        let destinoFinal = "";
        let paradas = [...listaEnderecos];

        const ehUltimaRotaComPedidos = rotasData.slice(idxRota + 1).every(r => r.pedidos.length === 0);
        if (basesState.destino.travado && (rotaFocada === rota.id || ehUltimaRotaComPedidos)) {
            destinoFinal = (basesState.destino.lat && basesState.destino.lng)
                ? `${basesState.destino.lat},${basesState.destino.lng}`
                : encodeURIComponent(basesState.destino.texto);
        } else {
            destinoFinal = encodeURIComponent(paradas.pop());
        }

        const waypoints = paradas.map(e => encodeURIComponent(e)).join("|");

        let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${destinoFinal}`;
        if (origem) url += `&origin=${origem}`;
        if (waypoints) url += `&waypoints=${waypoints}`;
        return url;
    }

    function abrirGoogleMapsRota(rotaId) {
        const idx = rotasData.findIndex(r => r.id === rotaId);
        const rota = rotasData[idx];
        if (!rota || rota.pedidos.length === 0) {
            NP.app.toast("⚠️ Adicione pelo menos 1 pedido na rota!", "red");
            return;
        }
        window.open(gerarUrlGoogleMaps(rota, idx), "_blank");
    }

    function compartilharRotaWhatsApp(rotaId) {
        const { todos } = getPedidosElegiveis();
        const partida = basesState.partida.travado ? basesState.partida.texto : "Localização atual (GPS)";

        if (integrarRotas) {
            const rotasAtivas = rotasData.map((r, i) => ({ r, i })).filter(x => x.r.pedidos.length > 0);
            if (rotasAtivas.length === 0) {
                NP.app.toast("⚠️ Nenhuma rota preenchida!", "red");
                return;
            }

            const totalParadas = rotasAtivas.reduce((acc, x) => acc + x.r.pedidos.length, 0);
            const linhas = [
                `🏍️ *ROTEIRO INTEGRADO — MOTOQUEIRO FANTASMA (NP STORE)* 🏴‍☠️🇾🇪`,
                `🏁 *Saída:* ${partida}`,
                `📦 *Total:* ${totalParadas} entregas em ${rotasAtivas.length} bloco(s)`
            ];

            let contadorGlobal = 1;
            rotasAtivas.forEach(({ r, i }) => {
                const linkMapsBloco = gerarUrlGoogleMaps(r, i);
                linhas.push(``);
                linhas.push(`==============================`);
                linhas.push(`📍 *${r.nome} (${r.pedidos.length} paradas)*`);
                linhas.push(`🗺️ *GPS ${r.nome}:* ${linkMapsBloco}`);
                linhas.push(`==============================`);

                r.pedidos.forEach(id => {
                    const cli = todos.find(p => p.id === id);
                    if (!cli) return;
                    linhas.push(``);
                    linhas.push(`*${contadorGlobal}ª PARADA — ${cli.id}*`);
                    linhas.push(`👤 ${cli.nome}`);
                    linhas.push(`📞 ${cli.whatsapp}`);
                    linhas.push(`👕 ${cli.item} (${cli.qtd} ${cli.qtd > 1 ? 'peças' : 'peça'})`);
                    linhas.push(`📍 ${cli.endereco}`);
                    contadorGlobal++;
                });
            });

            window.open(`https://web.whatsapp.com/send?text=${encodeURIComponent(linhas.join("\n"))}`, "_blank");
            return;
        }

        const idx = rotasData.findIndex(r => r.id === rotaId);
        const rota = rotasData[idx];
        if (!rota || rota.pedidos.length === 0) {
            NP.app.toast("⚠️ Adicione pelo menos 1 pedido na rota!", "red");
            return;
        }

        const linkMaps = gerarUrlGoogleMaps(rota, idx);
        const linhas = [
            `🏍️ *${rota.nome} — MOTOQUEIRO FANTASMA (NP STORE)* 🏴‍☠️🇾🇪`,
            `🏁 *Saída:* ${partida}`,
            `🗺️ *Rota completa no GPS:* ${linkMaps}`,
            ``,
            `*SEQUÊNCIA DE ENTREGAS (${rota.pedidos.length} paradas):*`
        ];

        rota.pedidos.forEach((id, seqIdx) => {
            const cli = todos.find(p => p.id === id);
            if (!cli) return;
            linhas.push(``);
            linhas.push(`*${seqIdx + 1}ª PARADA — ${cli.id}*`);
            linhas.push(`👤 ${cli.nome}`);
            linhas.push(`📞 ${cli.whatsapp}`);
            linhas.push(`👕 ${cli.item} (${cli.qtd} ${cli.qtd > 1 ? 'peças' : 'peça'})`);
            linhas.push(`📍 ${cli.endereco}`);
        });

        window.open(`https://web.whatsapp.com/send?text=${encodeURIComponent(linhas.join("\n"))}`, "_blank");
    }

    function avisarClientesDaRota(rotaId) {
        const rota = rotasData.find(r => r.id === rotaId);
        if (!rota || rota.pedidos.length === 0) {
            NP.app.toast("⚠️ Rota vazia!", "red");
            return;
        }
        NP.app.enviarListaIdsParaDisparador(rota.pedidos);
    }

    function calcularResumoCarga(listaPedidos) {
        let totalPecas = 0;
        const tamanhos = {};
        listaPedidos.forEach(cli => {
            totalPecas += (cli.qtd || 1);
            if (cli.tamanhos) {
                Object.entries(cli.tamanhos).forEach(([t, q]) => { tamanhos[t] = (tamanhos[t] || 0) + q; });
            }
        });
        return {
            totalPecas,
            resumoTam: Object.entries(tamanhos).map(([t, q]) => `${q}x ${t}`).join(" • ")
        };
    }

    function badgeStatusPino(cli) {
        const g = geoCache[cli.id];
        if (!g) {
            return `<button onclick="NP.rotas.ajustarPinoManual('${cli.id}')" title="Sem pino no mapa (clique para localizar)" class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold cursor-pointer">⚠️</button>`;
        }
        if (!g.manual && verificarDivergenciaCidade(cli.endereco, g.matchedAddress)) {
            return `<button onclick="NP.rotas.ajustarPinoManual('${cli.id}')" title="ALERTA: Cidade encontrada (${g.matchedAddress}) diverge do pedido! Clique para ajustar" class="text-[10px] px-1.5 py-0.5 rounded bg-red-600 text-white font-extrabold cursor-pointer animate-pulse">🚨 Conferir</button>`;
        }
        return `<button onclick="NP.rotas.ajustarPinoManual('${cli.id}')" title="Pino OK: ${g.matchedAddress || 'Manual'} (clique para conferir/ajustar)" class="text-[10px] px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold cursor-pointer">📍</button>`;
    }

    function renderizarTudo() {
        const { todos, pool } = getPedidosElegiveis();
        atualizarBadgeAba();

        const poolEl = document.getElementById("listaPoolPronto");
        const badgePool = document.getElementById("badgePoolRotas");
        if (badgePool) badgePool.innerText = pool.length;

        if (poolEl) {
            if (pool.length === 0) {
                poolEl.innerHTML = `<div class="text-center py-4 text-[11px] font-bold text-neutral-400">Nenhum pedido aguardando rota.</div>`;
            } else {
                poolEl.innerHTML = pool.map(cli => {
                    const aberto = detalhesAbertos.has(cli.id);
                    const bairroCidade = extrairBairroECidade(cli.endereco);
                    const opcoesRotas = rotasData.map((r, idx) => {
                        const cor = CORES_ROTAS[idx % CORES_ROTAS.length];
                        const lotada = r.pedidos.length >= MAX_PARADAS_ROTA;
                        return `<option value="${r.id}" ${lotada ? 'disabled' : ''}>${cor.emoji} ${r.nome} (${r.pedidos.length}/${MAX_PARADAS_ROTA})${lotada ? ' LOTADA' : ''}</option>`;
                    }).join("");

                    return `
                        <div draggable="true" ondragstart="NP.rotas.onDragStart(event, '${cli.id}')" ondragend="NP.rotas.onDragEnd(event)" class="card-rota-draggable bg-white border-2 border-neutral-300 hover:border-neutral-950 rounded-xl p-2 transition-all">
                            <div class="flex items-start justify-between gap-1">
                                <div class="min-w-0">
                                    <div class="flex items-center gap-1">
                                        <span class="font-mono font-extrabold text-red-600 text-[11px] shrink-0">${cli.id}</span>
                                        <span class="font-extrabold text-xs text-neutral-950 truncate">${primeiroNome(cli.nome)}</span>
                                    </div>
                                    <p class="text-[10px] font-bold text-neutral-500 truncate leading-tight mt-0.5">${bairroCidade}</p>
                                </div>
                                <div class="flex items-center gap-1 shrink-0">
                                    ${badgeStatusPino(cli)}
                                    <button onclick="NP.rotas.toggleDetalhesCard('${cli.id}')" class="bg-neutral-100 hover:bg-neutral-200 text-neutral-800 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase cursor-pointer">
                                        ${aberto ? 'Fechar' : 'Dados'}
                                    </button>
                                </div>
                            </div>

                            ${aberto ? `
                                <div class="mt-1.5 pt-1.5 border-t border-dashed border-neutral-200 text-[10px] space-y-0.5 bg-neutral-50 p-1.5 rounded-lg">
                                    <p class="font-bold text-neutral-950">${cli.nome}</p>
                                    <p class="font-mono text-neutral-600">📞 ${cli.whatsapp}</p>
                                    <p class="font-bold text-red-600">👕 ${cli.item} (${cli.qtd}x)</p>
                                    <p class="text-neutral-600 leading-snug">📍 ${cli.endereco}</p>
                                </div>
                            ` : ''}

                            <div class="mt-1.5">
                                <select onchange="if(this.value) NP.rotas.alocarPedidoNaRota('${cli.id}', this.value)" class="w-full bg-neutral-950 text-white text-[10px] font-extrabold uppercase rounded-lg px-2 py-1 cursor-pointer outline-none">
                                    <option value="">+ Mover p/ Rota...</option>
                                    ${opcoesRotas}
                                </select>
                            </div>
                        </div>
                    `;
                }).join("");
            }
        }

        const aguardandoEl = document.getElementById("listaAguardandoConfirmacao");
        const badgeAguardando = document.getElementById("badgeAguardandoConf");
        const listaAguardandoObjs = aguardandoConfirmacao.map(id => todos.find(p => p.id === id)).filter(Boolean);
        if (badgeAguardando) badgeAguardando.innerText = listaAguardandoObjs.length;

        if (aguardandoEl) {
            if (listaAguardandoObjs.length === 0) {
                aguardandoEl.innerHTML = `<div class="text-center py-5 text-[10px] font-bold text-emerald-700/60">Nenhuma entrega aguardando confirmação.</div>`;
            } else {
                aguardandoEl.innerHTML = listaAguardandoObjs.map(cli => `
                    <div class="bg-white border border-emerald-300 rounded-xl p-2 flex items-center justify-between gap-1.5 shadow-2xs">
                        <div class="min-w-0">
                            <div class="flex items-center gap-1">
                                <span class="font-mono font-extrabold text-[11px] text-emerald-700">${cli.id}</span>
                                <span class="font-extrabold text-xs text-neutral-950 truncate">${primeiroNome(cli.nome)}</span>
                            </div>
                            <p class="text-[9px] font-bold text-neutral-500 truncate">${extrairBairroECidade(cli.endereco)}</p>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button onclick="NP.rotas.enviarZapConfirmacaoEntrega('${cli.id}')" title="Mandar WhatsApp confirmando recebimento" class="bg-neutral-950 hover:bg-red-600 text-white px-2 py-1 rounded-lg text-[9px] font-extrabold uppercase cursor-pointer transition-all">
                                📲 Zap
                            </button>
                            <button onclick="NP.rotas.abrirModalConfirmarEntrega('${cli.id}')" title="Confirmar Entrega na Planilha" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded-lg text-[9px] font-extrabold uppercase cursor-pointer transition-all">
                                ✅ Ok
                            </button>
                            <button onclick="NP.rotas.devolverPedidoAoPool('${cli.id}')" title="Devolver para Pronto p/ Envio" class="bg-white hover:bg-red-50 text-red-600 border border-red-300 px-1.5 py-1 rounded-lg text-[9px] font-extrabold cursor-pointer">
                                ↩
                            </button>
                        </div>
                    </div>
                `).join("");
            }
        }

        const containerRotas = document.getElementById("containerRotas");
        if (containerRotas) {
            containerRotas.innerHTML = rotasData.map((rota, idx) => {
                const cor = CORES_ROTAS[idx % CORES_ROTAS.length];
                const pedidosRota = rota.pedidos.map(id => todos.find(p => p.id === id)).filter(Boolean);
                const carga = calcularResumoCarga(pedidosRota);
                const estaFocada = rotaFocada === rota.id;
                const lotada = pedidosRota.length >= MAX_PARADAS_ROTA;

                const cardsHtml = pedidosRota.length === 0
                    ? `<div class="border-2 border-dashed border-neutral-300 rounded-xl p-4 text-center text-[11px] font-bold text-neutral-400">Arraste pedidos para montar a ${rota.nome}</div>`
                    : pedidosRota.map((cli, seqIdx) => {
                        const aberto = detalhesAbertos.has(cli.id);
                        const bairroCidade = extrairBairroECidade(cli.endereco);
                        return `
                            <div draggable="true"
                                 data-ped-id="${cli.id}"
                                 ondragstart="NP.rotas.onDragStart(event, '${cli.id}')"
                                 ondragend="NP.rotas.onDragEnd(event)"
                                 ondragover="NP.rotas.onCardDragOver(event)"
                                 ondragleave="NP.rotas.onCardDragLeave(event)"
                                 ondrop="NP.rotas.onCardDrop(event, '${rota.id}', '${cli.id}')"
                                 class="card-rota-draggable bg-white border-2 border-neutral-950 rounded-xl p-2 transition-all">
                                <div class="flex items-center justify-between gap-1.5">
                                    <div class="flex items-center gap-2 min-w-0">
                                        <span class="w-5 h-5 rounded-md font-mono font-extrabold text-[10px] flex items-center justify-center shrink-0" style="background:${cor.hex};color:#fff;">
                                            ${seqIdx + 1}
                                        </span>
                                        <div class="min-w-0">
                                            <div class="flex items-center gap-1.5">
                                                <span class="font-mono font-extrabold text-[11px] text-red-600 shrink-0">${cli.id}</span>
                                                <span class="font-extrabold text-xs text-neutral-950 truncate">${primeiroNome(cli.nome)}</span>
                                            </div>
                                            <p class="text-[10px] font-bold text-neutral-500 truncate leading-tight">${bairroCidade}</p>
                                        </div>
                                    </div>

                                    <div class="flex items-center gap-1 shrink-0">
                                        <div class="flex flex-col gap-0.5">
                                            <button onclick="NP.rotas.moverOrdemNaRota('${rota.id}', '${cli.id}', -1)" ${seqIdx === 0 ? 'disabled' : ''} class="px-1 bg-neutral-100 hover:bg-neutral-200 disabled:opacity-30 rounded text-[9px] font-black leading-tight cursor-pointer">↑</button>
                                            <button onclick="NP.rotas.moverOrdemNaRota('${rota.id}', '${cli.id}', 1)" ${seqIdx === pedidosRota.length - 1 ? 'disabled' : ''} class="px-1 bg-neutral-100 hover:bg-neutral-200 disabled:opacity-30 rounded text-[9px] font-black leading-tight cursor-pointer">↓</button>
                                        </div>
                                        <button onclick="NP.rotas.toggleDetalhesCard('${cli.id}')" class="bg-neutral-100 hover:bg-neutral-200 text-neutral-900 px-1.5 py-1 rounded text-[9px] font-extrabold uppercase cursor-pointer">
                                            ${aberto ? 'Fechar' : 'Dados'}
                                        </button>
                                        ${badgeStatusPino(cli)}
                                        <button onclick="NP.rotas.moverParaAguardandoConfirmacao('${cli.id}')" title="Enviar para Aguardando Confirmação de Entrega" class="bg-emerald-600 hover:bg-emerald-700 text-white px-1.5 py-1 rounded text-[10px] font-extrabold uppercase cursor-pointer">
                                            🤝
                                        </button>
                                        <button onclick="NP.rotas.devolverPedidoAoPool('${cli.id}')" title="Devolver para Pronto p/ Envio" class="bg-white hover:bg-red-50 text-red-600 border border-red-300 px-1.5 py-1 rounded text-[10px] font-extrabold cursor-pointer">↩</button>
                                    </div>
                                </div>

                                ${aberto ? `
                                    <div class="mt-2 pt-2 border-t border-dashed border-neutral-200 text-[10px] space-y-0.5 bg-neutral-50 p-2 rounded-lg">
                                        <p class="font-bold text-neutral-950">${cli.nome} <span class="font-mono text-neutral-500">• ${cli.whatsapp}</span></p>
                                        <p class="font-bold text-red-600">👕 ${cli.item} (${cli.qtd} ${cli.qtd > 1 ? 'peças' : 'peça'})</p>
                                        <p class="text-neutral-700 leading-snug">📍 ${cli.endereco}</p>
                                    </div>
                                ` : ''}
                            </div>
                        `;
                    }).join("");

                return `
                    <div class="rota-dropzone bg-white border-2 ${estaFocada ? 'border-red-600 shadow-[4px_4px_0px_#dc2626]' : 'border-neutral-950 shadow-[3px_3px_0px_#0a0a0a]'} rounded-2xl overflow-hidden transition-all"
                         ondragover="NP.rotas.allowDrop(event)"
                         ondragleave="NP.rotas.leaveDrop(event)"
                         ondrop="NP.rotas.dropNaRota(event, '${rota.id}')">
                        <div class="px-3 py-2 text-white flex flex-wrap items-center justify-between gap-1.5" style="background:${cor.hex};">
                            <div onclick="NP.rotas.focarRotaNoMapa('${rota.id}')" class="cursor-pointer flex items-center gap-1.5">
                                <span class="font-display text-xs font-extrabold uppercase tracking-wide">🏍️ ${rota.nome}</span>
                                <span class="${lotada ? 'bg-amber-400 text-neutral-950' : 'bg-white/20 text-white'} text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded">
                                    ${pedidosRota.length}/${MAX_PARADAS_ROTA} • ${carga.totalPecas} un. <span id="metrica-${rota.id}"></span>
                                </span>
                            </div>

                            <div class="flex flex-wrap items-center gap-1">
                                <button onclick="NP.rotas.focarRotaNoMapa('${rota.id}')" title="Focar no Mapa" class="bg-white/15 hover:bg-white/30 text-white px-2 py-0.5 rounded text-[9px] font-extrabold uppercase cursor-pointer">
                                    🎯 Mapa
                                </button>
                                <button onclick="NP.rotas.abrirGoogleMapsRota('${rota.id}')" title="Abrir Rota no Google Maps" class="bg-white text-neutral-950 hover:bg-neutral-100 px-2 py-0.5 rounded text-[9px] font-extrabold uppercase cursor-pointer">
                                    🗺️ Maps
                                </button>
                                <button onclick="NP.rotas.compartilharRotaWhatsApp('${rota.id}')" title="Enviar Rota pro Motoqueiro" class="bg-neutral-950 text-white hover:bg-neutral-800 px-2 py-0.5 rounded text-[9px] font-extrabold uppercase cursor-pointer">
                                    📲 Motoq.
                                </button>
                                <button onclick="NP.rotas.avisarClientesDaRota('${rota.id}')" title="Avisar Clientes no Disparador" class="bg-white/15 hover:bg-white/30 text-white px-2 py-0.5 rounded text-[9px] font-extrabold uppercase cursor-pointer">
                                    💬 Zap
                                </button>
                                ${!rota.fixa ? `<button onclick="NP.rotas.removerRota('${rota.id}')" title="Excluir rota extra" class="bg-black/40 hover:bg-black/70 text-white px-1.5 py-0.5 rounded text-[9px] font-extrabold cursor-pointer">✕</button>` : ''}
                            </div>
                        </div>

                        ${carga.resumoTam ? `
                            <div class="bg-neutral-100 px-3 py-1 border-b border-neutral-200 text-[10px] font-extrabold text-neutral-800">
                                🎒 Mochila: <span class="font-mono text-red-600">${carga.resumoTam}</span>
                            </div>
                        ` : ''}

                        <div class="p-2 space-y-1.5 bg-neutral-50/40">
                            ${cardsHtml}
                        </div>
                    </div>
                `;
            }).join("");
        }

        desenharPinosNoMapa();
        atualizarMetricasVisuais();
    }

    document.addEventListener("DOMContentLoaded", init);

    return {
        aoAbrirAba, centralizarNaPartida, toggleExpandirMapa,
        toggleTravarPartida, toggleTravarDestino,
        toggleIntegrarRotas, sugerirRotasAutomaticas, limparTodasAsRotas,
        geocodificarPendentes, ajustarPinoManual, fecharModalPino,
        abrirConferenciaGoogleMaps, buscarCandidatosPino, selecionarCandidatoPino,
        ativarCliqueNoMapaParaPino,
        toggleDetalhesCard, focarRotaNoMapa, criarNovaRota, removerRota,
        onDragStart, onDragEnd, onCardDragOver, onCardDragLeave, onCardDrop,
        allowDrop, leaveDrop, dropNaRota, dropNoPool, alocarPedidoNaRota,
        devolverPedidoAoPool, moverOrdemNaRota,
        enviarZapConfirmacaoEntrega, moverParaAguardandoConfirmacao,
        abrirModalConfirmarEntrega, fecharModalEntrega, confirmarEntregaDefinitiva,
        abrirGoogleMapsRota, compartilharRotaWhatsApp, avisarClientesDaRota, renderizarTudo
    };
})();
