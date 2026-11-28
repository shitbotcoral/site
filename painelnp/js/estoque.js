window.NP = window.NP || {};

NP.estoque = (function () {
    const ORDEM_TAMANHOS = ["PP", "P", "M", "G", "GG", "XG", "XXG", "XGG", "G1", "G2", "G3"];
    let modoVisualizacao = "produtos"; // "produtos" | "grades"

    function ordenarTamanhos(listaGrades) {
        return [...listaGrades].sort((a, b) => {
            const ia = ORDEM_TAMANHOS.indexOf(a.tamanho);
            const ib = ORDEM_TAMANHOS.indexOf(b.tamanho);
            if (ia === -1 && ib === -1) return a.tamanho.localeCompare(b.tamanho);
            if (ia === -1) return 1;
            if (ib === -1) return -1;
            return ia - ib;
        });
    }

    function obterCatalogoConsolidado() {
        const apiEstoque = (NP.app && NP.app.getEstoqueApi) ? NP.app.getEstoqueApi() : [];
        const pedidos = (NP.app && NP.app.getTodosPedidos) ? NP.app.getTodosPedidos() : [];

        if (Array.isArray(apiEstoque) && apiEstoque.length > 0 && Array.isArray(apiEstoque[0].grades)) {
            return {
                fontePlanilha: true,
                produtos: apiEstoque.map(p => ({
                    id: String(p.id || p.nome).toLowerCase(),
                    nome: String(p.nome || p.id).trim(),
                    preco: Number(p.preco) || 0,
                    grades: ordenarTamanhos(p.grades.map(g => ({
                        tamanho: String(g.tamanho || "").toUpperCase(),
                        estoque: Number(g.estoque) || 0,
                        vendidos: Number(g.vendidos) || 0
                    })))
                }))
            };
        }

        // Fallback pelos pedidos caso ainda não tenha sincronizado a aba Estoque
        const mapa = {};
        pedidos.forEach(p => {
            if (/CANCELADO/i.test(p.status)) return;
            const blocos = String(p.item || "").split(/\s*\|\s*|\s*\+\s*/).map(s => s.trim()).filter(Boolean);

            blocos.forEach(bloco => {
                const partes = bloco.split(":");
                const nomeProd = partes[0].trim();
                const resto = partes[1] || bloco;
                const slugId = nomeProd.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");

                if (!mapa[slugId]) {
                    mapa[slugId] = { id: slugId, nome: nomeProd, preco: 0, gradesMap: {} };
                }

                const regex = /(\d+)\s*[x×]\s*(PP|P|M|G|GG|XG|XXG|XGG)\b/gi;
                let m;
                let achou = false;
                while ((m = regex.exec(resto)) !== null) {
                    achou = true;
                    const q = parseInt(m[1], 10) || 1;
                    const t = m[2].toUpperCase();
                    if (!mapa[slugId].gradesMap[t]) mapa[slugId].gradesMap[t] = { tamanho: t, estoque: 0, vendidos: 0 };
                    mapa[slugId].gradesMap[t].vendidos += q;
                }

                if (!achou) {
                    const mTam = resto.match(/\b(PP|P|M|G|GG|XG|XXG|XGG)\b/i);
                    const t = mTam ? mTam[1].toUpperCase() : "ÚNICO";
                    if (!mapa[slugId].gradesMap[t]) mapa[slugId].gradesMap[t] = { tamanho: t, estoque: 0, vendidos: 0 };
                    mapa[slugId].gradesMap[t].vendidos += (p.qtd || 1);
                }
            });
        });

        return {
            fontePlanilha: false,
            produtos: Object.values(mapa).map(item => ({
                id: item.id,
                nome: item.nome,
                preco: item.preco,
                grades: ordenarTamanhos(Object.values(item.gradesMap))
            }))
        };
    }

    function mudarModo(modo) {
        modoVisualizacao = modo;
        ["produtos", "grades"].forEach(m => {
            const btn = document.getElementById(`btnModo-${m}`);
            if (!btn) return;
            if (m === modo) {
                btn.className = "bg-neutral-950 text-white px-3.5 py-1.5 rounded-xl text-xs font-extrabold uppercase cursor-pointer transition-all";
            } else {
                btn.className = "bg-white hover:bg-neutral-100 text-neutral-950 border-2 border-neutral-950 px-3.5 py-1.5 rounded-xl text-xs font-extrabold uppercase cursor-pointer transition-all";
            }
        });
        renderizar();
    }

    function renderizar() {
        const { fontePlanilha, produtos } = obterCatalogoConsolidado();
        const container = document.getElementById("conteudoEstoqueDinamico");
        const badgeAbaTopo = document.getElementById("badge-estoque");
        if (!container) return;

        let totalEstoqueGeral = 0;
        let totalVendidosGeral = 0;

        produtos.forEach(p => {
            p.grades.forEach(g => {
                totalEstoqueGeral += (g.estoque || 0);
                totalVendidosGeral += (g.vendidos || 0);
            });
        });

        if (badgeAbaTopo) badgeAbaTopo.innerText = fontePlanilha ? totalEstoqueGeral : totalVendidosGeral;
        const elSaldo = document.getElementById("kpiEstoqueSaldo");
        const elVend = document.getElementById("kpiEstoqueVendidos");
        if (elSaldo) elSaldo.innerText = fontePlanilha ? totalEstoqueGeral : "—";
        if (elVend) elVend.innerText = totalVendidosGeral;

        if (produtos.length === 0) {
            container.innerHTML = `<div class="bg-white border-2 border-neutral-950 rounded-2xl p-8 text-center text-xs font-bold text-neutral-400">Nenhum dado carregado. Clique em 🔄 Atualizar.</div>`;
            return;
        }

        // =====================================================================
        // ABA 1: 3 CARDS COMPACTOS (Tamanho Esq | Estoque Centro | Vendeu Dir | Total)
        // =====================================================================
        if (modoVisualizacao === "produtos") {
            const cardsHtml = produtos.map(prod => {
                const somaEstoque = prod.grades.reduce((acc, g) => acc + (g.estoque || 0), 0);
                const somaVendeu = prod.grades.reduce((acc, g) => acc + (g.vendidos || 0), 0);

                const linhasHtml = prod.grades.map(g => {
                    const est = g.estoque;
                    let corEstoque = "text-emerald-700 bg-emerald-50 border-emerald-200";
                    if (est <= 0) corEstoque = "text-red-600 bg-red-50 border-red-200";
                    else if (est <= 3) corEstoque = "text-amber-700 bg-amber-50 border-amber-200";

                    return `
                        <div class="grid grid-cols-3 items-center px-3.5 py-2 text-xs hover:bg-neutral-50 transition-colors">
                            <div class="text-left">
                                <span class="inline-block font-mono font-extrabold text-neutral-950 bg-neutral-100 border border-neutral-300 px-2 py-0.5 rounded text-[11px]">
                                    ${g.tamanho}
                                </span>
                            </div>
                            <div class="text-center">
                                <span class="inline-block font-mono font-extrabold border px-2.5 py-0.5 rounded text-xs ${corEstoque}">
                                    ${fontePlanilha ? est : "—"}
                                </span>
                            </div>
                            <div class="text-right font-mono font-extrabold text-neutral-800 text-xs">
                                ${g.vendidos}
                            </div>
                        </div>
                    `;
                }).join("");

                return `
                    <div class="bg-white border-2 border-neutral-950 rounded-2xl overflow-hidden shadow-[4px_4px_0px_#0a0a0a] flex flex-col justify-between">
                        <div>
                            <!-- Cabeçalho: Nome do Produto -->
                            <div class="bg-neutral-950 text-white px-3.5 py-2.5 border-b-2 border-red-600">
                                <h3 class="font-display text-sm font-extrabold uppercase tracking-tight truncate" title="${prod.nome}">
                                    👕 ${prod.nome}
                                </h3>
                            </div>

                            <!-- Cabeçalho das 3 Colunas -->
                            <div class="grid grid-cols-3 px-3.5 py-1.5 bg-neutral-100 border-b border-neutral-300 text-[10px] font-extrabold uppercase text-neutral-600 tracking-wider">
                                <div class="text-left">Tamanho</div>
                                <div class="text-center">Estoque</div>
                                <div class="text-right">Vendeu</div>
                            </div>

                            <!-- Linhas dos Tamanhos -->
                            <div class="divide-y divide-neutral-200">
                                ${linhasHtml}
                            </div>
                        </div>

                        <!-- Rodapé Separado: TOTAL -->
                        <div class="grid grid-cols-3 items-center px-3.5 py-2.5 bg-neutral-950 text-white border-t-2 border-neutral-950 text-xs font-extrabold uppercase">
                            <div class="text-left tracking-wider text-[11px]">TOTAL</div>
                            <div class="text-center font-mono text-sm text-emerald-400">${fontePlanilha ? somaEstoque : "—"}</div>
                            <div class="text-right font-mono text-sm text-red-400">${somaVendeu}</div>
                        </div>
                    </div>
                `;
            }).join("");

            container.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                    ${cardsHtml}
                </div>
            `;
            return;
        }

        // =====================================================================
        // ABA 2: GRADES COMPLETAS (Gráficos de Camisas Mais Vendidas + Tamanhos)
        // =====================================================================
        const rankingCamisas = produtos.map(p => ({
            nome: p.nome,
            vendidos: p.grades.reduce((acc, g) => acc + (g.vendidos || 0), 0),
            estoque: p.grades.reduce((acc, g) => acc + (g.estoque || 0), 0)
        })).sort((a, b) => b.vendidos - a.vendidos);

        const mapaTamanhos = {};
        produtos.forEach(p => {
            p.grades.forEach(g => {
                if (!mapaTamanhos[g.tamanho]) {
                    mapaTamanhos[g.tamanho] = { tamanho: g.tamanho, vendidos: 0, estoque: 0 };
                }
                mapaTamanhos[g.tamanho].vendidos += (g.vendidos || 0);
                mapaTamanhos[g.tamanho].estoque += (g.estoque || 0);
            });
        });

        const rankingTamanhos = ordenarTamanhos(Object.values(mapaTamanhos));
        const maxCamisaVend = Math.max(...rankingCamisas.map(c => c.vendidos), 1);
        const maxTamVend = Math.max(...rankingTamanhos.map(t => t.vendidos), 1);

        const barrasCamisasHtml = rankingCamisas.map((c, idx) => {
            const pct = Math.round((c.vendidos / maxCamisaVend) * 100);
            const pctShare = totalVendidosGeral > 0 ? Math.round((c.vendidos / totalVendidosGeral) * 100) : 0;
            const corBarra = idx === 0 ? "bg-red-600" : "bg-neutral-950";

            return `
                <div class="space-y-1">
                    <div class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-extrabold text-neutral-950 truncate">
                            ${idx === 0 ? "🥇 " : idx === 1 ? "🥈 " : idx === 2 ? "🥉 " : ""}${c.nome}
                        </span>
                        <span class="font-mono font-extrabold text-red-600 shrink-0">
                            ${c.vendidos} un. <span class="text-neutral-400 text-[10px]">(${pctShare}%)</span>
                        </span>
                    </div>
                    <div class="w-full bg-neutral-100 border border-neutral-300 rounded-full h-4 overflow-hidden">
                        <div class="${corBarra} h-full rounded-full transition-all duration-300" style="width:${pct}%"></div>
                    </div>
                </div>
            `;
        }).join("");

        // Gráfico vertical responsivo dos tamanhos mais vendidos
        const colunasTamanhosHtml = rankingTamanhos.map(t => {
            const alturaPct = Math.max(8, Math.round((t.vendidos / maxTamVend) * 100));
            const ehMaisVendido = t.vendidos === maxTamVend && t.vendidos > 0;

            return `
                <div class="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-[42px]">
                    <span class="font-mono text-[11px] font-extrabold ${ehMaisVendido ? 'text-red-600' : 'text-neutral-800'}">
                        ${t.vendidos}
                    </span>
                    <div class="w-full max-w-[44px] h-36 bg-neutral-100 border border-neutral-300 rounded-xl flex items-end p-1 overflow-hidden">
                        <div class="w-full rounded-lg transition-all duration-300 ${ehMaisVendido ? 'bg-red-600' : 'bg-neutral-950'}" style="height:${alturaPct}%"></div>
                    </div>
                    <span class="font-mono text-xs font-extrabold bg-neutral-950 text-white px-2 py-0.5 rounded">
                        ${t.tamanho}
                    </span>
                    <span class="font-mono text-[10px] font-bold text-emerald-700">
                        est: ${fontePlanilha ? t.estoque : "—"}
                    </span>
                </div>
            `;
        }).join("");

        container.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <!-- Gráfico 1: Camisas que Mais Saíram -->
                <div class="lg:col-span-6 bg-white border-2 border-neutral-950 rounded-2xl overflow-hidden shadow-[4px_4px_0px_#0a0a0a]">
                    <div class="bg-neutral-950 text-white px-4 py-2.5 border-b-2 border-red-600 flex items-center justify-between">
                        <h3 class="font-display text-sm font-extrabold uppercase">🏆 Camisas que Mais Saíram</h3>
                        <span class="font-mono text-[11px] text-neutral-300">Total: ${totalVendidosGeral} un.</span>
                    </div>
                    <div class="p-4 space-y-4">
                        ${barrasCamisasHtml}
                    </div>
                </div>

                <!-- Gráfico 2: Tamanhos que Mais Saíram -->
                <div class="lg:col-span-6 bg-white border-2 border-neutral-950 rounded-2xl overflow-hidden shadow-[4px_4px_0px_#0a0a0a]">
                    <div class="bg-neutral-950 text-white px-4 py-2.5 border-b-2 border-red-600 flex items-center justify-between">
                        <h3 class="font-display text-sm font-extrabold uppercase">📏 Tamanhos que Mais Saíram</h3>
                        <span class="font-mono text-[11px] text-neutral-300">Geral da Loja</span>
                    </div>
                    <div class="p-4 flex items-end justify-between gap-2 overflow-x-auto">
                        ${colunasTamanhosHtml}
                    </div>
                </div>
            </div>
        `;
    }

    return { renderizar, mudarModo };
})();
