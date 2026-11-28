window.NP = window.NP || {};

NP.app = (function () {
    const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbzkmdPNVlX-ECt0VqDl8ieFTg6SAcX7rTpTPOpYO6tOjbiaPtZPs1Gr9cT5KfRth-KJ/exec";

    const STORAGE_KEYS = {
        API_URL: "np_painel_sheets_api_url_v2",
        AUTO_SYNC: "np_painel_autosync_v2",
        PEDIDOS: "np_painel_pedidos_v3",
        ESTOQUE: "np_painel_estoque_v1",
        FILA_DISPARO: "np_painel_fila_disparo_v3",
        FILA_ETIQUETAS: "np_painel_fila_etiquetas_v3",
        ENVIADOS: "np_painel_enviados_v3",
        RASTREIOS: "np_painel_rastreios_v3",
        TEMPLATE_ATUAL: "np_painel_template_v3",
        HISTORICO_LOGS: "np_painel_historico_logs_v1"
    };

    const STATUS_LISTA = [
        "💰 CONFERIR PAGAMENTO",
        "✅ PAGO",
        "🧵 EM PRODUÇÃO",
        "🎁 PRONTO P/ ENVIO",
        "🏍️ MOTOQUEIRO FANTASMA",
        "📦 CORREIOS",
        "🤝 ENTREGUE",
        "🚫 CANCELADO"
    ];

    const ENTREGAS_LISTA = [
        { id: "MOTOQUEIRO FANTASMA", label: "🏍️ Motoqueiro" },
        { id: "APP", label: "📱 APP" },
        { id: "RETIRADA", label: "🤝 Retirada" },
        { id: "CORREIOS", label: "📦 Correios" }
    ];

    let state = {
        abaAtiva: "pedidos",
        apiUrl: DEFAULT_API_URL,
        autoSync: true,
        syncTimer: null,
        pedidos: [],
        estoqueApi: [],
        filaDisparo: [],
        filaEtiquetas: [],
        enviados: {},
        rastreios: {},
        historicoLogs: [],
        selecionadosPedidos: new Set(),
        ordenacao: "id-asc",
        entregasOcultas: new Set(),
        statusOcultos: new Set(["🤝 ENTREGUE", "🚫 CANCELADO"]),
        filtroStatusInicializado: false
    };

    let toastTimerId = null;

    function init() {
        carregarStorage();
        const textareaMsg = document.getElementById("templateMensagem");
        if (textareaMsg) {
            textareaMsg.value = localStorage.getItem(STORAGE_KEYS.TEMPLATE_ATUAL) || NP.templates.MODELOS.rota_hoje;
        }

        atualizarBadges();
        renderizarPedidos();
        if (NP.estoque) NP.estoque.renderizar();
        renderizarFilaDisparador();
        renderizarFilaEtiquetas();
        if (NP.rotas) NP.rotas.renderizarTudo();

        if (state.apiUrl) {
            sincronizarPlanilha(false);
            iniciarAutoSync();
        } else {
            abrirModalConfig();
        }
    }

    function carregarStorage() {
        try {
            const savedUrl = localStorage.getItem(STORAGE_KEYS.API_URL);
            state.apiUrl = (savedUrl && savedUrl.startsWith("http")) ? savedUrl : DEFAULT_API_URL;
            state.autoSync = localStorage.getItem(STORAGE_KEYS.AUTO_SYNC) !== "false";
            state.pedidos = JSON.parse(localStorage.getItem(STORAGE_KEYS.PEDIDOS) || "[]");
            state.estoqueApi = JSON.parse(localStorage.getItem(STORAGE_KEYS.ESTOQUE) || "[]");
            state.filaDisparo = JSON.parse(localStorage.getItem(STORAGE_KEYS.FILA_DISPARO) || "[]");
            state.filaEtiquetas = JSON.parse(localStorage.getItem(STORAGE_KEYS.FILA_ETIQUETAS) || "[]");
            state.enviados = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENVIADOS) || "{}");
            state.rastreios = JSON.parse(localStorage.getItem(STORAGE_KEYS.RASTREIOS) || "{}");
            state.historicoLogs = JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORICO_LOGS) || "[]").slice(0, 100);
        } catch (e) {
            console.error("Erro ao ler storage:", e);
        }
    }

    function salvarStorage() {
        try {
            localStorage.setItem(STORAGE_KEYS.PEDIDOS, JSON.stringify(state.pedidos));
            localStorage.setItem(STORAGE_KEYS.ESTOQUE, JSON.stringify(state.estoqueApi));
            localStorage.setItem(STORAGE_KEYS.FILA_DISPARO, JSON.stringify(state.filaDisparo));
            localStorage.setItem(STORAGE_KEYS.FILA_ETIQUETAS, JSON.stringify(state.filaEtiquetas));
            localStorage.setItem(STORAGE_KEYS.ENVIADOS, JSON.stringify(state.enviados));
            localStorage.setItem(STORAGE_KEYS.RASTREIOS, JSON.stringify(state.rastreios));
            localStorage.setItem(STORAGE_KEYS.HISTORICO_LOGS, JSON.stringify(state.historicoLogs.slice(0, 100)));
        } catch (err) {
            console.warn("Aviso de armazenamento:", err);
            try {
                state.historicoLogs = state.historicoLogs.slice(0, 30);
                localStorage.setItem(STORAGE_KEYS.HISTORICO_LOGS, JSON.stringify(state.historicoLogs));
            } catch (_) {}
        }
        atualizarBadges();
    }

    // Pílula Única no Topo Direito (Substitui a anterior sem empilhar)
    function toast(mensagem, tipo = "info", undoCallback = null) {
        const container = document.getElementById("toast-container");
        if (!container) return;

        if (toastTimerId) {
            clearTimeout(toastTimerId);
            toastTimerId = null;
        }
        container.innerHTML = "";

        const el = document.createElement("div");
        const bg = tipo === "red" ? "bg-red-600 text-white" : "bg-neutral-950 text-white border-l-4 border-red-600";
        el.className = `pointer-events-auto toast-enter ${bg} px-3 py-1.5 rounded-lg shadow-lg text-[11px] font-bold flex items-center justify-between gap-2.5 max-w-sm`;

        const span = document.createElement("span");
        span.className = "truncate";
        span.innerText = mensagem;
        el.appendChild(span);

        if (typeof undoCallback === "function") {
            const btnUndo = document.createElement("button");
            btnUndo.className = "bg-white text-neutral-950 hover:bg-neutral-200 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 cursor-pointer transition-all";
            btnUndo.innerText = "↩️ Desfazer";
            btnUndo.onclick = () => {
                if (toastTimerId) clearTimeout(toastTimerId);
                undoCallback();
                el.remove();
            };
            el.appendChild(btnUndo);
        }

        container.appendChild(el);
        const tempo = undoCallback ? 4500 : 2500;
        toastTimerId = setTimeout(() => {
            if (!el.parentNode) return;
            el.style.opacity = "0";
            el.style.transition = "opacity 0.2s";
            setTimeout(() => { if (el.parentNode) el.remove(); }, 200);
        }, tempo);
    }

    function registrarLogAlteracao({ pedidoId, clienteNome, origem, de, para }) {
        const agora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const entry = {
            logId: "log-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
            hora: agora,
            pedidoId,
            clienteNome,
            origem,
            de,
            para
        };
        state.historicoLogs = [entry, ...state.historicoLogs].slice(0, 100);
        salvarStorage();

        const drawer = document.getElementById("drawerHistorico");
        if (drawer && !drawer.classList.contains("hidden")) {
            renderizarHistorico();
        }
    }

    function abrirHistorico() {
        renderizarHistorico();
        const drawer = document.getElementById("drawerHistorico");
        if (drawer) {
            drawer.classList.remove("hidden");
            drawer.classList.add("flex");
        }
    }

    function fecharHistorico() {
        const drawer = document.getElementById("drawerHistorico");
        if (drawer) {
            drawer.classList.add("hidden");
            drawer.classList.remove("flex");
        }
    }

    function limparHistorico() {
        state.historicoLogs = [];
        salvarStorage();
        renderizarHistorico();
    }

    async function reverterLog(logId) {
        const entry = state.historicoLogs.find(l => l.logId === logId);
        if (!entry) return;
        await alterarStatusPlanilha(entry.pedidoId, entry.de, "Reversão via Histórico");
    }

    function renderizarHistorico() {
        const listaEl = document.getElementById("listaHistoricoLogs");
        const countEl = document.getElementById("contadorLogs");
        if (countEl) countEl.innerText = `${state.historicoLogs.length}/100 registros`;
        if (!listaEl) return;

        if (state.historicoLogs.length === 0) {
            listaEl.innerHTML = `<tr><td colspan="4" class="text-center py-12 text-xs font-bold text-neutral-400">Nenhuma alteração registrada ainda.</td></tr>`;
            return;
        }

        listaEl.innerHTML = state.historicoLogs.map(log => {
            const corOrigem = log.origem === "Planilha Externa"
                ? "bg-amber-100 text-amber-800"
                : "bg-neutral-950 text-white";
            const podeReverter = !log.pedidoId.startsWith("LOTE") && log.de !== "Vários status";
            return `
                <tr class="hover:bg-neutral-50 transition-colors">
                    <td class="p-2.5 font-mono text-[11px] text-neutral-500 whitespace-nowrap align-top">${log.hora}</td>
                    <td class="p-2.5 align-top">
                        <div class="flex items-center gap-1.5">
                            <span class="font-mono font-extrabold text-red-600">${log.pedidoId}</span>
                            <span class="text-[9px] px-1.5 py-0.5 rounded font-extrabold uppercase ${corOrigem}">${log.origem}</span>
                        </div>
                        <p class="font-bold text-neutral-950 mt-0.5 break-words max-w-[200px]">${log.clienteNome}</p>
                    </td>
                    <td class="p-2.5 text-[11px] align-top">
                        <span class="block text-neutral-400 line-through">${log.de}</span>
                        <span class="block font-extrabold text-neutral-950">➔ ${log.para}</span>
                    </td>
                    <td class="p-2.5 text-right whitespace-nowrap align-top">
                        ${podeReverter ? `
                            <button onclick="NP.app.reverterLog('${log.logId}')" class="bg-white hover:bg-red-600 text-neutral-950 hover:text-white border-2 border-neutral-950 hover:border-red-600 px-2.5 py-1 rounded-xl text-[10px] font-extrabold uppercase transition-all cursor-pointer">
                                ↩️ Reverter
                            </button>
                        ` : `<span class="text-[10px] text-neutral-400 font-bold">Lote</span>`}
                    </td>
                </tr>
            `;
        }).join("");
    }

    function abrirModalConfig() {
        document.getElementById("inputApiUrl").value = state.apiUrl;
        document.getElementById("checkAutoSync").checked = state.autoSync;
        const modal = document.getElementById("modalConfig");
        modal.classList.remove("hidden");
        modal.classList.add("flex");
    }

    function fecharModalConfig() {
        const modal = document.getElementById("modalConfig");
        modal.classList.add("hidden");
        modal.classList.remove("flex");
    }

    function salvarConfigApi() {
        const url = document.getElementById("inputApiUrl").value.trim();
        const auto = document.getElementById("checkAutoSync").checked;
        if (!url || !url.startsWith("http")) {
            toast("⚠️ Cole uma URL válida do Google Apps Script!", "red");
            return;
        }
        state.apiUrl = url;
        state.autoSync = auto;
        localStorage.setItem(STORAGE_KEYS.API_URL, url);
        localStorage.setItem(STORAGE_KEYS.AUTO_SYNC, String(auto));
        fecharModalConfig();
        iniciarAutoSync();
        sincronizarPlanilha(true);
    }

    function iniciarAutoSync() {
        if (state.syncTimer) clearInterval(state.syncTimer);
        if (state.autoSync && state.apiUrl) {
            state.syncTimer = setInterval(() => sincronizarPlanilha(false), 30000);
        }
    }

    async function sincronizarPlanilha(notificar = true) {
        if (!state.apiUrl) {
            abrirModalConfig();
            return;
        }

        const dot = document.getElementById("statusSyncDot");
        const txt = document.getElementById("textoUltimaSync");
        const icon = document.getElementById("iconSync");

        if (dot) dot.className = "w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping inline-block";
        if (icon) icon.classList.add("animate-spin");

        try {
            const sep = state.apiUrl.includes("?") ? "&" : "?";
            const resp = await fetch(state.apiUrl + sep + "action=painel");
            const data = await resp.json();

            if (!data || !data.ok || !Array.isArray(data.pedidos)) {
                throw new Error("Formato inválido retornado pela planilha");
            }

            if (Array.isArray(data.estoque)) {
                state.estoqueApi = data.estoque;
            }

            const mapaAnterior = {};
            state.pedidos.forEach(p => { mapaAnterior[p.id] = p; });
            const tinhaCacheAnterior = state.pedidos.length > 0;

            state.pedidos = data.pedidos.map(raw => {
                const normalizado = NP.parser.normalizarPedidoApi(raw);
                const anterior = mapaAnterior[normalizado.id];

                if (anterior) {
                    if (anterior.obs) normalizado.obs = anterior.obs;
                    if (tinhaCacheAnterior && anterior.status !== normalizado.status) {
                        registrarLogAlteracao({
                            pedidoId: normalizado.id,
                            clienteNome: normalizado.nome,
                            origem: "Planilha Externa",
                            de: anterior.status,
                            para: normalizado.status
                        });
                    }
                }

                if (normalizado.rastreio) {
                    state.rastreios[normalizado.id] = normalizado.rastreio;
                }
                return normalizado;
            });

            if (!state.filtroStatusInicializado) {
                state.pedidos.forEach(p => {
                    if (/ENTREGUE|CANCELADO/i.test(p.status)) {
                        state.statusOcultos.add(p.status);
                    }
                });
                state.filtroStatusInicializado = true;
            }

            salvarStorage();
            renderizarPedidos();
            if (NP.estoque) NP.estoque.renderizar();
            if (state.abaAtiva === "etiquetas") renderizarFilaEtiquetas();
            if (state.abaAtiva === "disparador") renderizarFilaDisparador();
            if (NP.rotas) NP.rotas.renderizarTudo();

            const agora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            if (dot) dot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block";
            if (txt) txt.innerText = `Sincronizado ao vivo às ${agora} (${state.pedidos.length} pedidos)`;

            if (notificar) toast(`✅ Sincronizado! (${state.pedidos.length} pedidos)`);
        } catch (err) {
            console.error(err);
            if (dot) dot.className = "w-2.5 h-2.5 rounded-full bg-red-600 inline-block";
            if (txt) txt.innerText = "Erro ao sincronizar — verifique a conexão";
            if (notificar) toast("❌ Falha ao conectar com a planilha!", "red");
        } finally {
            if (icon) icon.classList.remove("animate-spin");
        }
    }

    async function alterarStatusPlanilha(id, novoStatus, origemLog = "Painel") {
        const cli = state.pedidos.find(p => p.id === id);
        if (!cli) return;

        const statusAnterior = cli.status;
        if (statusAnterior === novoStatus) return;

        cli.status = novoStatus;
        salvarStorage();
        renderizarPedidos();
        if (NP.rotas) NP.rotas.renderizarTudo();

        registrarLogAlteracao({
            pedidoId: id,
            clienteNome: cli.nome,
            origem: origemLog,
            de: statusAnterior,
            para: novoStatus
        });

        try {
            const resp = await fetch(state.apiUrl, {
                method: "POST",
                body: JSON.stringify({ action: "atualizarStatus", id: id, status: novoStatus })
            });
            const res = await resp.json();
            if (res && res.status === "sucesso") {
                toast(`${id} ➔ ${novoStatus}`, "info", () => alterarStatusPlanilha(id, statusAnterior, "Desfazer"));
            } else {
                throw new Error((res && res.detalhe) || "Erro desconhecido");
            }
        } catch (err) {
            console.error(err);
            cli.status = statusAnterior;
            salvarStorage();
            renderizarPedidos();
            if (NP.rotas) NP.rotas.renderizarTudo();
            toast("❌ Erro ao gravar na planilha!", "red");
        }
    }

    // Alteração em lote segura (1 único registro no Histórico + gravação sequencial sem LockService collision)
    async function alterarStatusListaIds(listaIds, novoStatus, origemLog = "Lote") {
        if (!Array.isArray(listaIds) || listaIds.length === 0) return;

        const anteriores = [];
        listaIds.forEach(id => {
            const cli = state.pedidos.find(p => p.id === id);
            if (cli && cli.status !== novoStatus) {
                anteriores.push({ id: cli.id, nome: cli.nome, statusAntigo: cli.status });
                cli.status = novoStatus;
            }
        });

        if (anteriores.length === 0) return;

        salvarStorage();
        renderizarPedidos();
        if (NP.rotas) NP.rotas.renderizarTudo();

        registrarLogAlteracao({
            pedidoId: `LOTE (${anteriores.length})`,
            clienteNome: anteriores.map(x => x.id).join(", "),
            origem: origemLog,
            de: "Vários status",
            para: novoStatus
        });

        toast(`⏳ Gravando ${anteriores.length} pedidos na planilha...`);

        for (const item of anteriores) {
            try {
                await fetch(state.apiUrl, {
                    method: "POST",
                    body: JSON.stringify({ action: "atualizarStatus", id: item.id, status: novoStatus })
                });
            } catch (e) {
                console.error("Erro lote:", item.id, e);
            }
        }

        toast(
            `${anteriores.length} pedidos ➔ ${novoStatus}`,
            "info",
            async () => {
                for (const item of anteriores) {
                    await alterarStatusPlanilha(item.id, item.statusAntigo, "Desfazer Lote");
                }
            }
        );
    }

    function atualizarBadges() {
        const bPed = document.getElementById("badge-pedidos");
        const bDisp = document.getElementById("badge-disparador");
        const bEtiq = document.getElementById("badge-etiquetas");
        const bHist = document.getElementById("badge-historico");
        if (bPed) bPed.innerText = state.pedidos.length;
        if (bDisp) bDisp.innerText = state.filaDisparo.length;
        if (bEtiq) bEtiq.innerText = state.filaEtiquetas.length;
        if (bHist) bHist.innerText = state.historicoLogs.length;
    }

    function mudarAba(aba) {
        state.abaAtiva = aba;
        document.querySelectorAll(".tab-view").forEach(v => v.classList.add("hidden"));
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));

        document.getElementById(`view-${aba}`).classList.remove("hidden");
        document.getElementById(`tab-btn-${aba}`).classList.add("active");

        if (aba === "pedidos") renderizarPedidos();
        if (aba === "estoque" && NP.estoque) NP.estoque.renderizar();
        if (aba === "disparador") renderizarFilaDisparador();
        if (aba === "etiquetas") renderizarFilaEtiquetas();
        if (aba === "rotas" && NP.rotas) NP.rotas.aoAbrirAba();
    }

    function alterarOrdenacao(tipo) {
        state.ordenacao = tipo;
        document.querySelectorAll(".sort-btn").forEach(b => {
            b.classList.remove("active", "border-neutral-950");
            b.classList.add("border-neutral-300", "bg-white");
        });
        const btnAtivo = document.getElementById(`sort-${tipo}`);
        if (btnAtivo) {
            btnAtivo.classList.add("active", "border-neutral-950");
            btnAtivo.classList.remove("border-neutral-300", "bg-white");
        }
        renderizarPedidos();
    }

    function toggleOcultarEntrega(entregaId) {
        if (state.entregasOcultas.has(entregaId)) state.entregasOcultas.delete(entregaId);
        else state.entregasOcultas.add(entregaId);
        renderizarPedidos();
    }

    function limparFiltroEntrega() {
        state.entregasOcultas.clear();
        renderizarPedidos();
    }

    function renderizarChipsEntrega() {
        const container = document.getElementById("containerFiltrosEntrega");
        if (!container) return;
        const entregasPresentes = [...new Set([...ENTREGAS_LISTA.map(e => e.id), ...state.pedidos.map(p => p.entrega)])];

        container.innerHTML = entregasPresentes.map(ent => {
            const meta = ENTREGAS_LISTA.find(x => x.id === ent);
            const label = meta ? meta.label : ent;
            const oculto = state.entregasOcultas.has(ent);
            const classes = oculto
                ? "bg-neutral-100 text-neutral-400 border-neutral-200 line-through"
                : "bg-neutral-950 text-white border-neutral-950";
            return `
                <button onclick="NP.app.toggleOcultarEntrega('${ent.replace(/'/g, "\\'")}')" class="${classes} border px-2.5 py-1 rounded-xl text-[10px] font-extrabold uppercase cursor-pointer transition-all">
                    ${label}
                </button>
            `;
        }).join("");
    }

    function toggleOcultarStatus(status) {
        if (state.statusOcultos.has(status)) state.statusOcultos.delete(status);
        else state.statusOcultos.add(status);
        renderizarPedidos();
    }

    function renderizarChipsStatus() {
        const container = document.getElementById("containerFiltrosStatus");
        if (!container) return;
        const statusUnicos = [...new Set(state.pedidos.map(p => p.status))];

        if (statusUnicos.length === 0) {
            container.innerHTML = `<span class="text-[11px] text-neutral-400 italic">Nenhum status carregado</span>`;
            return;
        }

        container.innerHTML = statusUnicos.map(st => {
            const oculto = state.statusOcultos.has(st);
            const classes = oculto
                ? "bg-neutral-100 text-neutral-400 border-neutral-200 line-through"
                : "bg-white text-neutral-950 border-neutral-950";
            return `
                <button onclick="NP.app.toggleOcultarStatus('${st.replace(/'/g, "\\'")}')" class="${classes} border-2 px-2.5 py-1 rounded-xl text-[10px] font-extrabold uppercase cursor-pointer transition-all">
                    ${oculto ? '🚫' : '👁️'} ${st}
                </button>
            `;
        }).join("");
    }

    function getPedidosFiltradosEOrdenados() {
        const busca = (document.getElementById("filtroBusca")?.value || "").toLowerCase().trim();

        let lista = state.pedidos.filter(p => {
            if (state.statusOcultos.has(p.status)) return false;
            if (state.entregasOcultas.has(p.entrega)) return false;
            if (busca) {
                const alvo = `${p.id} ${p.nome} ${p.item} ${p.endereco} ${p.whatsapp} ${p.rastreio || ""}`.toLowerCase();
                if (!alvo.includes(busca)) return false;
            }
            return true;
        });

        lista.sort((a, b) => {
            if (state.ordenacao === "nome-asc") return a.nome.localeCompare(b.nome, "pt-BR");
            if (state.ordenacao === "nome-desc") return b.nome.localeCompare(a.nome, "pt-BR");
            const numA = parseInt(a.id.replace(/\D/g, ""), 10) || 0;
            const numB = parseInt(b.id.replace(/\D/g, ""), 10) || 0;
            if (state.ordenacao === "id-desc") return numB - numA;
            return numA - numB;
        });

        return lista;
    }

    function formatarBadgeEntrega(entrega) {
        if (entrega === "MOTOQUEIRO FANTASMA") {
            return `<span class="inline-block px-2 py-0.5 rounded bg-red-600 text-white text-[9px] font-extrabold uppercase leading-tight text-center">MOTOQUEIRO<br>FANTASMA</span>`;
        }
        return `<span class="inline-block px-2 py-1 rounded bg-neutral-950 text-white text-[9px] font-extrabold uppercase leading-tight text-center">${entrega}</span>`;
    }

    function atualizarCabecalhoStatusLote() {
        const th = document.getElementById("thStatusColuna");
        if (!th) return;
        const qtd = state.selecionadosPedidos.size;
        if (qtd === 0) {
            th.innerHTML = `Status (Planilha)`;
            return;
        }
        const opcoes = STATUS_LISTA.map(st => `<option value="${st}">${st}</option>`).join("");
        th.innerHTML = `
            <select onchange="if(this.value) NP.app.alterarStatusEmLote(this.value)" class="bg-red-600 text-white rounded-xl px-2 py-1 text-[10px] font-extrabold uppercase cursor-pointer outline-none shadow-xs">
                <option value="">⚡ Mudar (${qtd}) para...</option>
                ${opcoes}
            </select>
        `;
    }

    async function alterarStatusEmLote(novoStatus) {
        const ids = Array.from(state.selecionadosPedidos);
        if (ids.length === 0 || !novoStatus) return;

        state.selecionadosPedidos.clear();
        const checkAll = document.getElementById("checkTodosPedidos");
        if (checkAll) checkAll.checked = false;

        await alterarStatusListaIds(ids, novoStatus, "Lote Status");
    }

    function renderizarPedidos() {
        atualizarCabecalhoStatusLote();
        renderizarChipsEntrega();
        renderizarChipsStatus();
        const tbody = document.getElementById("tbodyPedidos");
        if (!tbody) return;
        const lista = getPedidosFiltradosEOrdenados();

        document.getElementById("kpiVisiveis").innerText = lista.length;
        document.getElementById("kpiCamisas").innerText = lista.reduce((acc, p) => acc + (p.qtd || 1), 0);
        const qtdMoto = lista.filter(p => p.entrega === "MOTOQUEIRO FANTASMA").length;
        document.getElementById("kpiMotoqueiro").innerText = qtdMoto;
        document.getElementById("kpiOutros").innerText = lista.length - qtdMoto;
        document.getElementById("countSelecionados").innerText = state.selecionadosPedidos.size;

        if (lista.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" class="p-10 text-center text-neutral-400 font-bold">Nenhum pedido visível com os filtros atuais.</td></tr>`;
            return;
        }

        tbody.innerHTML = lista.map(cli => {
            const checked = state.selecionadosPedidos.has(cli.id) ? "checked" : "";
            const telValido = NP.parser.validarTelefone(cli.whatsapp);
            const naFilaMsg = state.filaDisparo.includes(cli.id);
            const naFilaEtiq = state.filaEtiquetas.includes(cli.id);
            const jaEnviado = !!state.enviados[cli.id];
            const rowBg = checked ? "bg-red-50" : "bg-white group-hover:bg-neutral-50";

            const opcoesStatus = [...new Set([cli.status, ...STATUS_LISTA])].map(st =>
                `<option value="${st}" ${st === cli.status ? 'selected' : ''}>${st}</option>`
            ).join("");

            const itemLimpo = cli.item
                .replace(/Camisa Arruda minha casa:\s*/gi, 'Arruda: ')
                .replace(/Camisa Navio Pirata do Arruda:\s*/gi, 'Navio Pirata: ');

            return `
                <tr class="group transition-colors ${checked ? 'bg-red-50/70' : 'hover:bg-neutral-50'}">
                    <td class="sticky left-0 z-10 ${rowBg} p-2.5 border-r border-neutral-200 whitespace-nowrap">
                        <div class="flex items-center gap-2">
                            <input type="checkbox" ${checked} onchange="NP.app.toggleSelecionarPedido('${cli.id}', this.checked)" class="w-4 h-4 accent-red-600 cursor-pointer">
                            <div>
                                <span class="font-mono font-extrabold text-red-600 block leading-none">${cli.id}</span>
                                ${jaEnviado ? '<span class="inline-block mt-1 text-[9px] bg-neutral-200 text-neutral-700 px-1 rounded font-bold">✓ Zap</span>' : ''}
                            </div>
                        </div>
                    </td>
                    <td class="p-2.5 font-bold text-neutral-950 max-w-[165px]">
                        <span class="line-clamp-2 leading-snug" title="${cli.nome}">${cli.nome}</span>
                    </td>
                    <td class="p-2.5 font-mono text-[11px] whitespace-nowrap ${telValido ? 'text-neutral-700 font-semibold' : 'text-red-600 font-extrabold'}">
                        ${cli.whatsapp || '⚠️ Sem nº'}
                    </td>
                    <td class="p-2.5 max-w-[165px]">
                        <span class="font-bold text-neutral-950 line-clamp-2 leading-snug" title="${cli.item}">${itemLimpo}</span>
                        <span class="text-[9px] font-mono font-extrabold text-red-600 uppercase">${cli.qtd} ${cli.qtd > 1 ? 'peças' : 'peça'}</span>
                    </td>
                    <td class="p-2.5 text-center whitespace-nowrap">
                        ${formatarBadgeEntrega(cli.entrega)}
                    </td>
                    <td class="p-2.5">
                        <select onchange="NP.app.alterarStatusPlanilha('${cli.id}', this.value, 'Tabela Planilha')" title="Alterar status direto na planilha" class="max-w-[155px] bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-xl px-2 py-1 text-[10px] font-extrabold text-neutral-900 cursor-pointer outline-none truncate">
                            ${opcoesStatus}
                        </select>
                    </td>
                    <td class="p-2.5 text-neutral-600 text-[11px] max-w-[180px]">
                        <span class="line-clamp-2 leading-snug" title="${cli.endereco}">${cli.endereco}</span>
                    </td>
                    <td class="sticky right-0 z-10 ${rowBg} p-2.5 text-center whitespace-nowrap border-l border-neutral-200 shadow-[-4px_0_8px_rgba(0,0,0,0.04)]">
                        <div class="inline-flex items-center gap-1">
                            <button onclick="NP.app.enviarIndividualPara('disparador', '${cli.id}')" class="${naFilaMsg ? 'bg-neutral-950 text-white' : 'bg-white hover:bg-neutral-950 text-neutral-950 hover:text-white'} border-2 border-neutral-950 px-2 py-1 rounded-xl text-[10px] font-extrabold uppercase transition-all cursor-pointer">
                                📲 ${naFilaMsg ? 'Fila' : 'Msg'}
                            </button>
                            <button onclick="NP.app.enviarIndividualPara('etiquetas', '${cli.id}')" class="${naFilaEtiq ? 'bg-red-600 text-white' : 'bg-white hover:bg-red-600 text-red-600 hover:text-white'} border-2 border-red-600 px-2 py-1 rounded-xl text-[10px] font-extrabold uppercase transition-all cursor-pointer">
                                🏷️ ${naFilaEtiq ? 'Fila' : 'Etiq'}
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function toggleSelecionarPedido(id, isChecked) {
        if (isChecked) state.selecionadosPedidos.add(id);
        else state.selecionadosPedidos.delete(id);
        renderizarPedidos();
    }

    function toggleSelecionarTodosPedidos(master) {
        const visiveis = getPedidosFiltradosEOrdenados();
        visiveis.forEach(p => {
            if (master.checked) state.selecionadosPedidos.add(p.id);
            else state.selecionadosPedidos.delete(p.id);
        });
        renderizarPedidos();
    }

    function enviarIndividualPara(destino, id) {
        const fila = destino === "disparador" ? state.filaDisparo : state.filaEtiquetas;
        if (!fila.includes(id)) {
            if (destino === "disparador") delete state.enviados[id];
            fila.push(id);
            salvarStorage();
            renderizarPedidos();
            toast(`✅ ${id} enviado para ${destino.toUpperCase()}!`);
        } else {
            mudarAba(destino);
        }
    }

    function enviarSelecionadosPara(destino) {
        if (state.selecionadosPedidos.size === 0) {
            toast("⚠️ Selecione pelo menos 1 pedido!", "red");
            return;
        }
        const fila = destino === "disparador" ? state.filaDisparo : state.filaEtiquetas;
        let adicionados = 0;

        state.selecionadosPedidos.forEach(id => {
            if (!fila.includes(id)) {
                if (destino === "disparador") delete state.enviados[id];
                fila.push(id);
                adicionados++;
            }
        });

        state.selecionadosPedidos.clear();
        document.getElementById("checkTodosPedidos").checked = false;
        salvarStorage();
        renderizarPedidos();
        toast(`🚀 ${adicionados} pedido(s) enviados para ${destino.toUpperCase()}!`);
        mudarAba(destino);
    }

    function enviarListaIdsParaDisparador(listaIds) {
        let adicionados = 0;
        listaIds.forEach(id => {
            if (!state.filaDisparo.includes(id)) {
                delete state.enviados[id];
                state.filaDisparo.push(id);
                adicionados++;
            }
        });
        salvarStorage();
        toast(`📲 ${adicionados} cliente(s) enviados para o Disparador!`);
        mudarAba("disparador");
    }

    function removerDaFila(destino, id) {
        if (destino === "disparador") {
            state.filaDisparo = state.filaDisparo.filter(item => item !== id);
            delete state.enviados[id];
            salvarStorage();
            renderizarFilaDisparador();
        } else {
            state.filaEtiquetas = state.filaEtiquetas.filter(item => item !== id);
            salvarStorage();
            renderizarFilaEtiquetas();
        }
    }

    function limparFila(destino) {
        if (destino === "disparador") {
            state.filaDisparo.forEach(id => delete state.enviados[id]);
            state.filaDisparo = [];
            salvarStorage();
            renderizarFilaDisparador();
        } else {
            state.filaEtiquetas = [];
            salvarStorage();
            renderizarFilaEtiquetas();
        }
        toast(`🗑️ Fila de ${destino} limpa!`);
    }

    function aplicarTemplatePronto(chave) {
        const modelo = NP.templates.MODELOS[chave];
        if (modelo) {
            const textarea = document.getElementById("templateMensagem");
            textarea.value = modelo;
            localStorage.setItem(STORAGE_KEYS.TEMPLATE_ATUAL, modelo);
            renderizarFilaDisparador();
            toast("📝 Template aplicado!");
        }
    }

    function inserirTag(tag) {
        const textarea = document.getElementById("templateMensagem");
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        textarea.value = textarea.value.substring(0, start) + tag + textarea.value.substring(end);
        textarea.focus();
        textarea.selectionStart = textarea.selectionEnd = start + tag.length;
        renderizarFilaDisparador();
    }

    function atualizarRastreio(id, codigo) {
        state.rastreios[id] = codigo.trim().toUpperCase();
        salvarStorage();
        const cli = state.pedidos.find(p => p.id === id);
        if (cli) {
            const template = document.getElementById("templateMensagem").value;
            const linkWp = NP.templates.gerarLinkWhatsApp(cli.whatsapp, NP.templates.compilarMensagem(template, cli, state.rastreios[id]));
            const btn = document.getElementById(`btn-send-${id}`);
            if (btn) btn.setAttribute("onclick", `NP.app.dispararIndividual('${id}', '${linkWp}')`);
        }
    }

    function renderizarFilaDisparador() {
        const tbody = document.getElementById("tbodyDisparador");
        if (!tbody) return;
        const template = document.getElementById("templateMensagem").value;
        localStorage.setItem(STORAGE_KEYS.TEMPLATE_ATUAL, template);

        const clientesFila = state.filaDisparo
            .map(id => state.pedidos.find(p => p.id === id))
            .filter(Boolean);

        document.getElementById("contadorFilaDisparo").innerText = `${clientesFila.length} na fila`;
        const masterCheck = document.getElementById("selectAllDisparo");
        if (masterCheck) masterCheck.checked = false;

        if (clientesFila.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="p-10 text-center text-neutral-400 font-bold">Fila vazia. Selecione clientes na aba <strong>Planilha</strong> para disparar.</td></tr>`;
            atualizarBotaoDisparo();
            return;
        }

        tbody.innerHTML = clientesFila.map(cli => {
            const rastreioSalvo = state.rastreios[cli.id] || cli.rastreio || "";
            const msgCompilada = NP.templates.compilarMensagem(template, cli, rastreioSalvo);
            const linkWp = NP.templates.gerarLinkWhatsApp(cli.whatsapp, msgCompilada);
            const estaEnviado = !!state.enviados[cli.id];

            return `
                <tr id="tr-disp-${cli.id}" class="transition-colors ${estaEnviado ? 'bg-neutral-100 opacity-60' : 'bg-white hover:bg-neutral-50'}">
                    <td class="p-3 text-center">
                        <input type="checkbox" onchange="NP.app.atualizarBotaoDisparo()" data-id="${cli.id}" class="disparo-checkbox w-4 h-4 accent-red-600 cursor-pointer">
                    </td>
                    <td class="p-3 font-mono font-extrabold text-red-600 whitespace-nowrap">${cli.id}</td>
                    <td class="p-3 font-bold text-neutral-950">
                        ${cli.nome}
                        <span class="block text-[10px] font-mono text-neutral-500">${cli.whatsapp}</span>
                    </td>
                    <td class="p-3">
                        <span class="block max-w-[170px] truncate font-semibold text-neutral-700" title="${cli.item}">${cli.item}</span>
                        <input type="text" value="${rastreioSalvo}" oninput="NP.app.atualizarRastreio('${cli.id}', this.value)" placeholder="Rastreio BR (auto via OBS)" class="mt-1 w-40 bg-neutral-50 border border-neutral-300 focus:border-red-600 rounded px-2 py-0.5 text-[10px] font-mono uppercase outline-none">
                    </td>
                    <td class="p-3 text-center whitespace-nowrap">
                        <div class="inline-flex items-center gap-2">
                            <button id="btn-send-${cli.id}" onclick="NP.app.dispararIndividual('${cli.id}', '${linkWp}')" class="bg-red-600 hover:bg-neutral-950 text-white px-3 py-1.5 rounded-xl text-[10px] font-extrabold uppercase transition-all cursor-pointer">
                                Enviar 🚀
                            </button>
                            <label class="inline-flex items-center gap-1 cursor-pointer text-[10px] font-extrabold text-neutral-700">
                                <input type="checkbox" id="check-ok-${cli.id}" ${estaEnviado ? 'checked' : ''} onchange="NP.app.marcarEnviado('${cli.id}', this.checked)" class="w-4 h-4 accent-neutral-950 cursor-pointer">
                                OK
                            </label>
                            <button onclick="NP.app.removerDaFila('disparador', '${cli.id}')" title="Remover da fila" class="text-neutral-400 hover:text-red-600 font-extrabold px-1 cursor-pointer">✕</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        atualizarBotaoDisparo();
    }

    function marcarEnviado(id, status) {
        state.enviados[id] = status;
        salvarStorage();
        const tr = document.getElementById(`tr-disp-${id}`);
        if (tr) {
            if (status) tr.classList.add("bg-neutral-100", "opacity-60");
            else tr.classList.remove("bg-neutral-100", "opacity-60");
        }
    }

    function atualizarBotaoDisparo() {
        const marcados = document.querySelectorAll(".disparo-checkbox:checked");
        const btn = document.getElementById("btnDisparoMassa");
        if (!btn) return;
        btn.innerHTML = marcados.length > 0
            ? `🚀 Disparar Próximo (${marcados.length} marcados)`
            : `🚀 Disparar Próximo Marcado`;
    }

    function toggleSelecionarTodosDisparo(master) {
        document.querySelectorAll(".disparo-checkbox").forEach(cb => { cb.checked = master.checked; });
        atualizarBotaoDisparo();
    }

    function dispararIndividual(id, link) {
        window.open(link, "_blank");
        marcarEnviado(id, true);
        const checkOk = document.getElementById(`check-ok-${id}`);
        if (checkOk) checkOk.checked = true;
        const cbFila = document.querySelector(`.disparo-checkbox[data-id="${id}"]`);
        if (cbFila) cbFila.checked = false;
        atualizarBotaoDisparo();
    }

    function dispararSequencial() {
        const marcados = Array.from(document.querySelectorAll(".disparo-checkbox:checked"));
        if (marcados.length === 0) {
            toast("⚠️ Marque pelo menos um cliente na fila!", "red");
            return;
        }
        const id = marcados[0].getAttribute("data-id");
        const cli = state.pedidos.find(p => p.id === id);
        if (!cli) return;

        const template = document.getElementById("templateMensagem").value;
        const link = NP.templates.gerarLinkWhatsApp(cli.whatsapp, NP.templates.compilarMensagem(template, cli, state.rastreios[id] || cli.rastreio || ""));
        dispararIndividual(id, link);
    }

    function renderizarFilaEtiquetas() {
        const clientesEtiq = state.filaEtiquetas
            .map(id => state.pedidos.find(p => p.id === id))
            .filter(Boolean);
        NP.etiquetas.renderizar(clientesEtiq);
    }

    function atualizarObsPedido(id, novaObs) {
        const cli = state.pedidos.find(p => p.id === id);
        if (cli) {
            cli.obs = novaObs;
            salvarStorage();
        }
    }

    function getTodosPedidos() { return state.pedidos; }
    function getEstoqueApi() { return state.estoqueApi; }

    document.addEventListener("DOMContentLoaded", init);

    return {
        toast,
        abrirHistorico, fecharHistorico, limparHistorico, reverterLog,
        abrirModalConfig, fecharModalConfig, salvarConfigApi,
        sincronizarPlanilha, alterarStatusPlanilha, alterarStatusEmLote, alterarStatusListaIds,
        mudarAba, alterarOrdenacao,
        toggleOcultarEntrega, limparFiltroEntrega, toggleOcultarStatus,
        renderizarPedidos, toggleSelecionarPedido, toggleSelecionarTodosPedidos,
        enviarIndividualPara, enviarSelecionadosPara, enviarListaIdsParaDisparador,
        removerDaFila, limparFila, aplicarTemplatePronto, inserirTag,
        atualizarRastreio, renderizarFilaDisparador, marcarEnviado,
        atualizarBotaoDisparo, toggleSelecionarTodosDisparo,
        dispararIndividual, dispararSequencial, atualizarObsPedido,
        getTodosPedidos, getEstoqueApi
    };
})();
