window.NP = window.NP || {};

NP.lojaAdmin = (function () {
    const SITE_LOCAL_URL = "C:/Users/gabri/OneDrive/Área de Trabalho/NP-STORE-QG/SITE-NP-STORE/index.html";
    const PIN_STORAGE = "np_admin_pin_v7";
    const TAMANHOS = ["P", "M", "G", "GG", "XG", "XXG"];

    let configSite = {
        temaGlobal: "escuro",
        destaqueNoSite: "arruda",
        taxaCartaoPercentual: 5,
                        taxaMotoqueiro: Number(document.getElementById('cfgTaxaMotoqueiro')?.value ?? 10),
        pixAtivo: true,
        fita: [
            "PIX copia e cola",
            "Aceitamos cartão e PIX",
            "Motoqueiro Fantasma na Grande Recife",
            "Enviamos para todo o Brasil via Correios",
            "É tradição e também é moda"
        ]
    };
    let produtos = [];
    let pinAtual = localStorage.getItem(PIN_STORAGE) || "";
    let desbloqueado = !!pinAtual;
    let mostrarOcultos = false;

    function getApiUrl() {
        return localStorage.getItem("np_painel_sheets_api_url_v2")
            || "https://script.google.com/macros/s/AKfycbzkmdPNVlX-ECt0VqDl8ieFTg6SAcX7rTpTPOpYO6tOjbiaPtZPs1Gr9cT5KfRth-KJ/exec";
    }

    function notificar(msg, tipo = "ok") {
        if (window.NP && NP.app && typeof NP.app.toast === "function") {
            NP.app.toast(msg, tipo === "red" ? "red" : "info");
        } else {
            alert(msg);
        }
    }

    function moeda(v) {
        return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }

    function calcularPctDesconto(orig, atual) {
        const o = Number(orig) || 0;
        const a = Number(atual) || 0;
        if (o > a && a > 0) return Math.round(((o - a) / o) * 100);
        return 0;
    }

    async function carregarDadosLoja(silencioso = false) {
        renderizar();
        try {
            const url = getApiUrl();
            const sep = url.includes("?") ? "&" : "?";
            const resp = await fetch(url + sep + "action=painel");
            const data = await resp.json();
            if (data && data.ok) {
                if (data.configSite) configSite = data.configSite;
                if (Array.isArray(data.produtosLoja)) produtos = data.produtosLoja;
                renderizar();
                if (!silencioso) notificar("🌐 Dados da Loja sincronizados!");
            }
        } catch (err) {
            console.error("Erro ao carregar dados da loja:", err);
        }
    }

    async function validarPinDigitado() {
        const inp = document.getElementById("npPinInput");
        const pin = (inp ? inp.value : "").trim();
        if (pin.length < 4) {
            notificar("⚠️ Digite um PIN de pelo menos 4 dígitos.", "red");
            return;
        }
        const btn = document.getElementById("btnValidarPin");
        if (btn) { btn.disabled = true; btn.innerText = "Verificando..."; }

        try {
            const resp = await fetch(getApiUrl(), {
                method: "POST",
                body: JSON.stringify({ action: "validarPin", pin: pin })
            });
            const res = await resp.json();
            if (res && res.status === "sucesso") {
                pinAtual = pin;
                desbloqueado = true;
                localStorage.setItem(PIN_STORAGE, pin);
                notificar("🔓 Cofre desbloqueado! Edição em tempo real liberada.");
                renderizar();
            } else {
                notificar(res.detalhe || "🔒 PIN incorreto!", "red");
            }
        } catch (err) {
            notificar("❌ Erro de conexão com o Apps Script.", "red");
        } finally {
            if (btn) { btn.disabled = false; btn.innerText = "🔓 Desbloquear Painel da Loja"; }
        }
    }

    function bloquearCofre() {
        desbloqueado = false;
        pinAtual = "";
        localStorage.removeItem(PIN_STORAGE);
        renderizar();
    }

    async function salvarConfigGlobal() {
        const tema = document.getElementById("cfgTemaGlobal").value;
        const destaque = document.getElementById("cfgDestaqueSite").value;
        const taxa = parseFloat(document.getElementById("cfgTaxaCartao").value) || 0;
        const pix = document.getElementById("cfgPixAtivo").checked;
        const fitaRaw = document.getElementById("cfgFitaTexto").value;
        const fita = fitaRaw.split("\n").map(x => x.trim()).filter(Boolean);

        const btn = document.getElementById("btnSalvarCfgGlobal");
        btn.disabled = true; btn.innerText = "⏳ Salvando...";

        try {
            const resp = await fetch(getApiUrl(), {
                method: "POST",
                body: JSON.stringify({
                    action: "salvarConfigSite",
                    pin: pinAtual,
                    config: {
                        temaGlobal: tema,
                        destaqueNoSite: destaque,
                        taxaCartaoPercentual: taxa,
                        taxaMotoqueiro: Number(document.getElementById('cfgTaxaMotoqueiro')?.value ?? 10),
                        pixAtivo: pix,
                        fita: fita
                    }
                })
            });
            const res = await resp.json();
            if (res && res.status === "sucesso") {
                configSite = res.configSite;
                notificar("✅ Aparência e regras da loja atualizadas ao vivo!");
                await carregarDadosLoja(true);
            } else {
                notificar(res.detalhe || "Erro ao salvar configuração.", "red");
            }
        } catch (err) {
            notificar("❌ Falha ao conectar com a planilha.", "red");
        } finally {
            btn.disabled = false; btn.innerText = "💾 Salvar Aparência & Regras";
        }
    }

    function atualizarPreviewPromo(id) {
        const orig = parseFloat(document.getElementById("prod-orig-" + id)?.value) || 0;
        const atual = parseFloat(document.getElementById("prod-preco-" + id)?.value) || 0;
        const tagCustom = (document.getElementById("prod-tag-" + id)?.value || "").trim();
        const badge = document.getElementById("prod-promo-preview-" + id);
        if (!badge) return;

        const pct = calcularPctDesconto(orig, atual);
        if (pct > 0) {
            badge.className = "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#E11D3A] text-white ring-2 ring-white";
            badge.innerText = "🔥 " + (tagCustom || (pct + "% OFF")) + " (De " + moeda(orig) + " por " + moeda(atual) + ")";
        } else if (tagCustom) {
            badge.className = "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#E11D3A] text-white ring-2 ring-white";
            badge.innerText = "🔥 " + tagCustom;
        } else {
            badge.className = "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-neutral-400";
            badge.innerText = "Sem promoção ativa";
        }
    }

    function ajustarQtdInput(id, tam, delta) {
        const inp = document.getElementById("prod-est-" + id + "-" + tam);
        if (!inp) return;
        const novo = Math.max(0, (parseInt(inp.value, 10) || 0) + delta);
        inp.value = novo;
    }

    async function salvarProduto(id) {
        const nome = document.getElementById("prod-nome-" + id).value.trim();
        const preco = parseFloat(document.getElementById("prod-preco-" + id).value) || 0;
        const precoOriginal = parseFloat(document.getElementById("prod-orig-" + id).value) || 0;
        const tagPromo = document.getElementById("prod-tag-" + id).value.trim();
        const statusSite = document.getElementById("prod-status-" + id).value;
        const tipo = document.getElementById("prod-tipo-" + id).value;
        const tema = document.getElementById("prod-tema-" + id).value;
        const destaque = document.getElementById("prod-destaque-" + id).checked;
        const freteGratisRMR = document.getElementById("prod-freteGratisRMR-" + id).checked;
        const qtdFotos = parseInt(document.getElementById("prod-fotos-" + id).value, 10) || 2;
        const entregaPrevista = document.getElementById("prod-prev-" + id).value.trim();
        const encerraEm = document.getElementById("prod-encerra-" + id).value.trim();
        const ordem = parseInt(document.getElementById("prod-ordem-" + id).value, 10) || 1;
        const resumo = document.getElementById("prod-resumo-" + id).value.trim();
        const detalhes = document.getElementById("prod-detalhes-" + id).value.split("\n").map(x => x.trim()).filter(Boolean);

        const estoque = {};
        TAMANHOS.forEach(t => {
            estoque[t] = Math.max(0, parseInt(document.getElementById("prod-est-" + id + "-" + t)?.value, 10) || 0);
        });

        const btn = document.getElementById("btn-salvar-" + id);
        btn.disabled = true; btn.innerText = "⏳ Publicando...";

        try {
            const resp = await fetch(getApiUrl(), {
                method: "POST",
                body: JSON.stringify({
                    action: "salvarProdutoLoja",
                    pin: pinAtual,
                    produto: {
                        id, nome, preco, precoOriginal, tagPromo,
                        statusSite, tipo, tema, destaque, freteGratisRMR, qtdFotos,
                        entregaPrevista, encerraEm, ordem, resumo, detalhes, estoque
                    }
                })
            });
            const res = await resp.json();
            if (res && res.status === "sucesso") {
                notificar("✅ " + nome + " atualizado na loja em tempo real!");
                await carregarDadosLoja(true);
            } else {
                notificar(res.detalhe || "Erro ao salvar camisa.", "red");
            }
        } catch (err) {
            notificar("❌ Falha de comunicação com a planilha.", "red");
        } finally {
            btn.disabled = false; btn.innerText = "💾 Salvar Alterações";
        }
    }

    async function ocultarProduto(id, nome) {
        if (!confirm('Deseja ocultar "' + nome + '" da vitrine? O histórico de pedidos antigos na planilha será preservado.')) return;
        const sel = document.getElementById("prod-status-" + id);
        if (sel) sel.value = "oculto";
        await salvarProduto(id);
    }

    function abrirModalNovoProduto() {
        const m = document.getElementById("modalNovoProdLoja");
        if (m) { m.classList.remove("hidden"); m.classList.add("flex"); }
    }

    function fecharModalNovoProduto() {
        const m = document.getElementById("modalNovoProdLoja");
        if (m) { m.classList.add("hidden"); m.classList.remove("flex"); }
    }

    async function criarNovoProduto(e) {
        e.preventDefault();
        const id = document.getElementById("novoProdId").value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
        const nome = document.getElementById("novoProdNome").value.trim();
        const preco = parseFloat(document.getElementById("novoProdPreco").value) || 0;
        const tipo = document.getElementById("novoProdTipo").value;
        const tema = document.getElementById("novoProdTema").value;
        const qtdFotos = parseInt(document.getElementById("novoProdFotos").value, 10) || 2;

        if (!id || !nome || preco <= 0) {
            notificar("⚠️ Preencha ID, Nome e Preço corretamente.", "red");
            return;
        }

        const btn = document.getElementById("btnCriarNovoProd");
        btn.disabled = true; btn.innerText = "⏳ Criando...";

        try {
            const resp = await fetch(getApiUrl(), {
                method: "POST",
                body: JSON.stringify({
                    action: "salvarProdutoLoja",
                    pin: pinAtual,
                    produto: {
                        id, nome, preco, precoOriginal: 0, tagPromo: "",
                        statusSite: "ativo", tipo, tema, destaque: false, freteGratisRMR: false, qtdFotos,
                        resumo: tipo === "pre-venda"
                            ? "Pré-venda aberta. Garanta a sua agora e receba após a produção."
                            : "Pronta entrega. Motoqueiro Fantasma na Grande Recife ou Correios para todo o Brasil.",
                        estoque: { P: 0, M: 0, G: 0, GG: 0, XG: 0, XXG: 0 }
                    }
                })
            });
            const res = await resp.json();
            if (res && res.status === "sucesso") {
                fecharModalNovoProduto();
                notificar("🏴‍☠️ " + nome + " criado! Crie a pasta produtos/" + id + "/ com 1.png e 2.png.");
                await carregarDadosLoja(true);
            } else {
                notificar(res.detalhe || "Erro ao criar produto.", "red");
            }
        } catch (err) {
            notificar("❌ Erro ao conectar com a planilha.", "red");
        } finally {
            btn.disabled = false; btn.innerText = "Criar Camisa na Loja";
        }
    }

    function renderizar() {
        const root = document.getElementById("lojaAdminRoot");
        if (!root) return;

        if (!desbloqueado) {
            root.innerHTML = `
                <div class="bg-[#0A0A0C] text-[#F5F5F7] rounded-[28px] border border-white/15 p-8 sm:p-12 max-w-lg mx-auto my-6 shadow-2xl">
                    <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold mb-4">
                        <span class="w-2 h-2 rounded-full bg-[#E11D3A] ring-2 ring-white"></span>
                        <span>CONTROLE DA LOJA • NP STORE</span>
                    </div>
                    <h2 class="text-2xl sm:text-3xl font-black uppercase tracking-tight">Cofre de Edição ao Vivo</h2>
                    <p class="text-sm text-[#A6A7B0] mt-2 leading-relaxed">
                        A senha nunca fica salva no código. Digite seu <strong>PIN Mestre</strong> (se for o 1º acesso, o PIN digitado será gravado no cofre oculto do Google).
                    </p>
                    <div class="mt-6 space-y-3">
                        <input id="npPinInput" type="password" placeholder="Digite seu PIN Mestre (mín. 4 dígitos)"
                            onkeydown="if(event.key==='Enter') NP.lojaAdmin.validarPinDigitado()"
                            class="w-full bg-[#1B1B22] border border-white/20 focus:border-white rounded-2xl px-4 py-3.5 text-base font-mono text-white outline-none">
                        <button id="btnValidarPin" onclick="NP.lojaAdmin.validarPinDigitado()"
                            class="w-full bg-[#F5F5F7] hover:bg-white text-[#0A0A0C] font-extrabold text-sm uppercase tracking-wider py-4 rounded-full cursor-pointer transition-transform active:scale-95">
                            🔓 Desbloquear Painel da Loja
                        </button>
                    </div>
                </div>
            `;
            return;
        }

        const listaVisivel = produtos.filter(p => mostrarOcultos || p.statusSite !== "oculto");
        const opcoesDestaque = produtos.filter(p => p.statusSite !== "oculto" && p.statusSite !== "em-breve").map(p =>
            `<option value="${p.id}" ${configSite.destaqueNoSite === p.id ? "selected" : ""}>${p.nome} (${p.id})</option>`
        ).join("");

        const cardsHtml = listaVisivel.map(p => {
            const isClaro = p.tema === "claro";
            const cardBg = isClaro
                ? "bg-[#F3F3F5] text-[#0B0B0F] border-black/15"
                : "bg-[#121217] text-[#F5F5F7] border-white/15";
            const inputBg = isClaro
                ? "bg-white border-black/15 text-[#0B0B0F]"
                : "bg-[#1B1B22] border-white/15 text-[#F5F5F7]";
            const subTexto = isClaro ? "text-[#5A5B63]" : "text-[#A6A7B0]";
            const pctAtual = calcularPctDesconto(p.precoOriginal, p.preco);

            const gradeInputs = TAMANHOS.map(t => {
                const q = (p.estoque && p.estoque[t] !== undefined) ? p.estoque[t] : 0;
                return `
                    <div class="${inputBg} border rounded-xl p-2 text-center">
                        <span class="block text-[10px] font-black uppercase ${subTexto}">${t}</span>
                        <div class="flex items-center justify-center gap-1 mt-1">
                            <button type="button" onclick="NP.lojaAdmin.ajustarQtdInput('${p.id}','${t}',-1)" class="w-5 h-5 rounded bg-black/10 hover:bg-[#E11D3A] hover:text-white text-xs font-black cursor-pointer">-</button>
                            <input id="prod-est-${p.id}-${t}" type="number" min="0" value="${q}" class="w-9 text-center font-mono font-black text-xs bg-transparent outline-none">
                            <button type="button" onclick="NP.lojaAdmin.ajustarQtdInput('${p.id}','${t}',1)" class="w-5 h-5 rounded bg-black/10 hover:bg-[#E11D3A] hover:text-white text-xs font-black cursor-pointer">+</button>
                        </div>
                    </div>
                `;
            }).join("");

            return `
                <div class="${cardBg} border rounded-[26px] p-5 flex flex-col justify-between gap-4 shadow-xl transition-all">
                    <div class="space-y-4">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase ${isClaro ? 'bg-black text-white' : 'bg-white/10 text-white'}">
                                        pasta: produtos/${p.id}/
                                    </span>
                                    <span id="prod-promo-preview-${p.id}" class="${pctAtual > 0 || p.tagPromo ? 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#E11D3A] text-white ring-2 ring-white' : 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-neutral-400'}">
                                        ${pctAtual > 0 ? `🔥 ${p.tagPromo || (pctAtual + '% OFF')} (De ${moeda(p.precoOriginal)} por ${moeda(p.preco)})` : (p.tagPromo ? `🔥 ${p.tagPromo}` : 'Sem promoção ativa')}
                                    </span>
                                </div>
                                <input id="prod-nome-${p.id}" type="text" value="${p.nome}" class="font-black text-lg uppercase tracking-tight bg-transparent border-b border-dashed border-current/30 focus:border-[#E11D3A] outline-none w-full">
                            </div>
                            <button type="button" onclick="NP.lojaAdmin.ocultarProduto('${p.id}', '${p.nome.replace(/'/g, "\\'")}')" title="Ocultar produto da vitrine"
                                class="px-2.5 py-1.5 rounded-full text-[10px] font-extrabold uppercase bg-red-600/15 hover:bg-[#E11D3A] text-[#E11D3A] hover:text-white transition-colors cursor-pointer shrink-0">
                                👁️‍🗨️ Ocultar
                            </button>
                        </div>

                        <div class="grid grid-cols-3 gap-2">
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Preço Original (De)</label>
                                <input id="prod-orig-${p.id}" type="number" step="0.01" min="0" value="${p.precoOriginal || ''}" placeholder="0,00"
                                    oninput="NP.lojaAdmin.atualizarPreviewPromo('${p.id}')"
                                    class="w-full ${inputBg} border rounded-xl px-2.5 py-2 text-xs font-mono font-bold outline-none">
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Preço Atual (Por) *</label>
                                <input id="prod-preco-${p.id}" type="number" step="0.01" min="0" value="${p.preco}"
                                    oninput="NP.lojaAdmin.atualizarPreviewPromo('${p.id}')"
                                    class="w-full ${inputBg} border rounded-xl px-2.5 py-2 text-xs font-mono font-black outline-none">
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Tag Promo (Opcional)</label>
                                <input id="prod-tag-${p.id}" type="text" value="${p.tagPromo || ''}" placeholder="Auto: % OFF"
                                    oninput="NP.lojaAdmin.atualizarPreviewPromo('${p.id}')"
                                    class="w-full ${inputBg} border rounded-xl px-2.5 py-2 text-xs font-bold outline-none">
                            </div>
                        </div>

                        <div class="grid grid-cols-3 gap-2">
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Status</label>
                                <select id="prod-status-${p.id}" class="w-full ${inputBg} border rounded-xl px-2 py-2 text-xs font-bold outline-none">
                                    <option value="ativo" ${p.statusSite === 'ativo' ? 'selected' : ''}>🟢 Ativo</option>
                                    <option value="em-breve" ${p.statusSite === 'em-breve' ? 'selected' : ''}>⏳ Em breve</option>
                                    <option value="encerrado" ${p.statusSite === 'encerrado' ? 'selected' : ''}>🔴 Encerrado</option>
                                    <option value="oculto" ${p.statusSite === 'oculto' ? 'selected' : ''}>👻 Oculto</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Modalidade</label>
                                <select id="prod-tipo-${p.id}" class="w-full ${inputBg} border rounded-xl px-2 py-2 text-xs font-bold outline-none">
                                    <option value="pronta-entrega" ${p.tipo === 'pronta-entrega' ? 'selected' : ''}>⚡ Pronta Entrega</option>
                                    <option value="pre-venda" ${p.tipo === 'pre-venda' ? 'selected' : ''}>🧵 Pré-Venda</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Palco Card</label>
                                <select id="prod-tema-${p.id}" class="w-full ${inputBg} border rounded-xl px-2 py-2 text-xs font-bold outline-none">
                                    <option value="escuro" ${p.tema === 'escuro' ? 'selected' : ''}>🌑 Escuro</option>
                                    <option value="claro" ${p.tema === 'claro' ? 'selected' : ''}>☀️ Claro</option>
                                </select>
                            </div>
                        </div>

                        <div class="grid grid-cols-4 gap-2">
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Qtd Fotos</label>
                                <input id="prod-fotos-${p.id}" type="number" min="1" max="10" value="${p.qtdFotos || 2}" class="w-full ${inputBg} border rounded-xl px-2.5 py-2 text-xs font-mono font-bold outline-none">
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Ordem</label>
                                <input id="prod-ordem-${p.id}" type="number" min="1" value="${p.ordem || 1}" class="w-full ${inputBg} border rounded-xl px-2.5 py-2 text-xs font-mono font-bold outline-none">
                            </div>
                            <div class="col-span-2">
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Previsão (Pré-venda)</label>
                                <input id="prod-prev-${p.id}" type="text" value="${p.entregaPrevista || ''}" placeholder="Ex: 26 de novembro" class="w-full ${inputBg} border rounded-xl px-2.5 py-2 text-xs font-bold outline-none">
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-2 items-center">
                            <div>
                                <label class="block text-[10px] font-bold uppercase ${subTexto} mb-1">Cronômetro (ISO opcional)</label>
                                <input id="prod-encerra-${p.id}" type="text" value="${p.encerraEm || ''}" placeholder="2026-11-26T23:59:00-03:00" class="w-full ${inputBg} border rounded-xl px-2.5 py-1.5 text-[11px] font-mono outline-none">
                            </div>
                            <label class="flex items-center gap-2 cursor-pointer pt-4">
                                <input id="prod-destaque-${p.id}" type="checkbox" ${configSite.destaqueNoSite === p.id ? 'checked' : ''} class="w-4 h-4 accent-[#E11D3A]">
                                <span class="text-xs font-extrabold uppercase">⭐ Prioridade na Capa</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer pt-4">
                                <input id="prod-freteGratisRMR-${p.id}" type="checkbox" ${p.freteGratisRMR ? 'checked' : ''} class="w-4 h-4 accent-[#E11D3A]">
                                <span class="text-xs font-extrabold uppercase">🏍️ Frete Grátis RMR (Motoqueiro)</span>
                            </label>
                        </div>

                        <div class="space-y-2">
                            <input id="prod-resumo-${p.id}" type="text" value="${p.resumo || ''}" placeholder="Texto curto abaixo do preço..." class="w-full ${inputBg} border rounded-xl px-3 py-2 text-xs outline-none">
                            <textarea id="prod-detalhes-${p.id}" rows="2" placeholder="Detalhes (1 por linha)..." class="w-full ${inputBg} border rounded-xl px-3 py-2 text-xs outline-none">${(p.detalhes || []).join("\n")}</textarea>
                        </div>

                        <div>
                            <span class="block text-[10px] font-extrabold uppercase ${subTexto} mb-1.5">Estoque Disponível na Loja</span>
                            <div class="grid grid-cols-6 gap-1.5">${gradeInputs}</div>
                        </div>
                    </div>

                    <button id="btn-salvar-${p.id}" type="button" onclick="NP.lojaAdmin.salvarProduto('${p.id}')"
                        class="w-full py-3.5 rounded-full font-extrabold text-xs uppercase tracking-wider cursor-pointer transition-transform active:scale-95 ${isClaro ? 'bg-[#0B0B0F] text-white hover:bg-[#D0112B]' : 'bg-[#F5F5F7] text-[#0A0A0C] hover:bg-white'}">
                        💾 Salvar Alterações
                    </button>
                </div>
            `;
        }).join("");

        root.innerHTML = `
            <div class="bg-[#0A0A0C] text-[#F5F5F7] rounded-[28px] p-5 sm:p-7 border border-white/10 space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
                    <div>
                        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold mb-2">
                            <span class="w-2 h-2 rounded-full bg-[#22C55E]"></span>
                            <span>LOJA ONLINE • SINCRONIZADO EM TEMPO REAL</span>
                        </div>
                        <h2 class="text-2xl sm:text-3xl font-black uppercase tracking-tight">Editor da Vitrine NP Store</h2>
                    </div>

                    <div class="flex flex-wrap items-center gap-2.5">
                        ${SITE_LOCAL_URL ? `<a href="file:///${SITE_LOCAL_URL}" target="_blank" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-extrabold uppercase">👁️ Abrir Site</a>` : ""}
                        <button onclick="NP.lojaAdmin.abrirModalNovoProduto()" class="px-5 py-2.5 rounded-full bg-[#E11D3A] ring-2 ring-white text-white text-xs font-extrabold uppercase cursor-pointer">
                            + Nova Camisa
                        </button>
                        <button onclick="NP.lojaAdmin.bloquearCofre()" title="Trancar painel" class="px-3.5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">
                            🔒 Trancar
                        </button>
                    </div>
                </div>

                <div class="bg-[#121217] border border-white/10 rounded-[24px] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div class="lg:col-span-7 space-y-4">
                        <h3 class="text-sm font-black uppercase tracking-wider text-white">🎨 Aparência Global & Capa</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Cor Global do Site</label>
                                <select id="cfgTemaGlobal" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2.5 text-xs font-bold text-white outline-none">
                                    <option value="escuro" ${configSite.temaGlobal === 'escuro' ? 'selected' : ''}>🌑 Noite de Jogo (Escuro)</option>
                                    <option value="claro" ${configSite.temaGlobal === 'claro' ? 'selected' : ''}>☀️ Dia de Jogo (Claro)</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Destaque Principal (Capa)</label>
                                <select id="cfgDestaqueSite" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2.5 text-xs font-bold text-white outline-none">
                                    ${opcoesDestaque}
                                </select>
                            </div>
                            <div>
                                <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Taxa Cartão (%)</label>
                                <input id="cfgTaxaCartao" type="number" step="0.1" value="${configSite.taxaCartaoPercentual}" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-white outline-none">
                            </div>
                        <div>
                                <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">TAXA MOTOQUEIRO (R$)</label>
                                <input id="cfgTaxaMotoqueiro" type="number" step="0.1" value="${configSite.taxaMotoqueiro}" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-white outline-none">
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <label class="inline-flex items-center gap-2 cursor-pointer text-xs font-bold">
                                <input id="cfgPixAtivo" type="checkbox" ${configSite.pixAtivo ? 'checked' : ''} class="w-4 h-4 accent-[#22C55E]">
                                <span>⚡ Pagamento via PIX ativo no checkout</span>
                            </label>
                            <button id="btnSalvarCfgGlobal" onclick="NP.lojaAdmin.salvarConfigGlobal()"
                                class="px-5 py-2.5 rounded-full bg-[#F5F5F7] hover:bg-white text-[#0A0A0C] text-xs font-extrabold uppercase cursor-pointer">
                                💾 Salvar Aparência & Regras
                            </button>
                        </div>
                    </div>

                    <div class="lg:col-span-5 space-y-2">
                        <label class="block text-xs font-black uppercase tracking-wider text-white">📢 Frases da Fita Corrida (1 por linha)</label>
                        <textarea id="cfgFitaTexto" rows="4" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl p-3 text-xs text-white outline-none">${(configSite.fita || []).join("\n")}</textarea>
                    </div>
                </div>

                <div>
                    <div class="flex items-center justify-between mb-4">
                        <h3 class="text-base font-black uppercase tracking-tight">👕 Produtos na Vitrine (${listaVisivel.length})</h3>
                        <label class="inline-flex items-center gap-2 text-xs text-[#A6A7B0] cursor-pointer">
                            <input type="checkbox" ${mostrarOcultos ? 'checked' : ''} onchange="NP.lojaAdmin.toggleOcultos(this.checked)" class="accent-[#E11D3A]">
                            <span>Mostrar produtos ocultos</span>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        ${cardsHtml || '<p class="col-span-full text-center text-xs text-neutral-400 py-8">Sincronizando produtos da planilha... Se demorar, verifique se a v7.0 foi implantada no Apps Script.</p>'}
                    </div>
                </div>
            </div>

            <div id="modalNovoProdLoja" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm items-center justify-center p-4">
                <form onsubmit="NP.lojaAdmin.criarNovoProduto(event)" class="bg-[#121217] text-white border border-white/20 rounded-[28px] max-w-md w-full p-6 space-y-4 shadow-2xl">
                    <div class="flex items-center justify-between">
                        <h3 class="text-lg font-black uppercase">🏴‍☠️ Nova Camisa na Loja</h3>
                        <button type="button" onclick="NP.lojaAdmin.fecharModalNovoProduto()" class="w-8 h-8 rounded-full bg-white/10 font-bold cursor-pointer">✕</button>
                    </div>
                    <p class="text-xs text-[#A6A7B0]">Após criar aqui, crie a pasta <code class="text-white">produtos/&lt;id&gt;/</code> e coloque <code class="text-white">1.png</code> (frente) e <code class="text-white">2.png</code> (costas).</p>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">ID (Pasta) *</label>
                            <input id="novoProdId" type="text" required placeholder="ex: manto-2026" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-white">
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Preço (R$) *</label>
                            <input id="novoProdPreco" type="number" step="0.01" required placeholder="149.90" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-white">
                        </div>
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Nome da Camisa *</label>
                        <input id="novoProdNome" type="text" required placeholder="Ex: Manto Tricolor 2026" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-3 py-2 text-xs text-white">
                    </div>
                    <div class="grid grid-cols-3 gap-2">
                        <div>
                            <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Modalidade</label>
                            <select id="novoProdTipo" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-2 py-2 text-xs text-white">
                                <option value="pronta-entrega">Pronta Entrega</option>
                                <option value="pre-venda">Pré-Venda</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Palco</label>
                            <select id="novoProdTema" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-2 py-2 text-xs text-white">
                                <option value="escuro">🌑 Escuro</option>
                                <option value="claro">☀️ Claro</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold uppercase text-[#A6A7B0] mb-1">Qtd Fotos</label>
                            <input id="novoProdFotos" type="number" min="1" max="10" value="2" class="w-full bg-[#1B1B22] border border-white/15 rounded-xl px-2 py-2 text-xs font-mono text-white">
                        </div>
                    </div>
                    <button id="btnCriarNovoProd" type="submit" class="w-full py-3.5 rounded-full bg-[#E11D3A] ring-2 ring-white text-white font-extrabold text-xs uppercase cursor-pointer">
                        Criar Camisa na Loja
                    </button>
                </form>
            </div>
        `;
    }

    function toggleOcultos(val) {
        mostrarOcultos = val;
        renderizar();
    }

    document.addEventListener("DOMContentLoaded", () => {
        renderizar();
        carregarDadosLoja(true);
    });

    return {
        carregarDadosLoja,
        validarPinDigitado,
        bloquearCofre,
        salvarConfigGlobal,
        atualizarPreviewPromo,
        ajustarQtdInput,
        salvarProduto,
        ocultarProduto,
        abrirModalNovoProduto,
        fecharModalNovoProduto,
        criarNovoProduto,
        toggleOcultos,
        renderizar
    };
})();








