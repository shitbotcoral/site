window.NP = window.NP || {};

NP.etiquetas = (function () {
    function calcularResumoEstoque(listaPedidos) {
        let totalPecas = 0;
        const contagemTamanhos = {};

        listaPedidos.forEach(cli => {
            const analise = (cli.tamanhos && Object.keys(cli.tamanhos).length > 0)
                ? { qtdTotal: cli.qtd || 1, tamanhos: cli.tamanhos }
                : NP.parser.extrairTamanhosEQtd(cli.item);

            totalPecas += analise.qtdTotal;

            if (Object.keys(analise.tamanhos).length > 0) {
                Object.entries(analise.tamanhos).forEach(([tam, q]) => {
                    contagemTamanhos[tam] = (contagemTamanhos[tam] || 0) + q;
                });
            } else {
                contagemTamanhos["N/I"] = (contagemTamanhos["N/I"] || 0) + analise.qtdTotal;
            }
        });

        return { totalPecas, contagemTamanhos };
    }

    function renderizar(listaPedidos) {
        const area = document.getElementById("print-area");
        const resumoBox = document.getElementById("resumoSeparacaoEstoque");

        if (!listaPedidos || listaPedidos.length === 0) {
            resumoBox.innerHTML = `<span class="text-xs font-bold text-neutral-500">Nenhuma etiqueta na fila. Marque os pedidos na aba <strong>Planilha</strong> e clique em "Gerar Etiquetas".</span>`;
            area.innerHTML = `
                <div class="col-span-full border-2 border-dashed border-neutral-300 rounded-2xl p-12 text-center no-print">
                    <p class="font-display text-sm font-extrabold uppercase text-neutral-400">Fila de etiquetas vazia 🏷️</p>
                    <p class="text-xs text-neutral-500 mt-1">Selecione os clientes na aba Planilha para montar a folha A4.</p>
                </div>
            `;
            return;
        }

        // Guia de Separação por Tamanho
        const { totalPecas, contagemTamanhos } = calcularResumoEstoque(listaPedidos);
        const ordemTamanhos = ["PP", "P", "M", "G", "GG", "XG", "XXG", "N/I"];
        const badgesTamanhos = ordemTamanhos
            .filter(t => contagemTamanhos[t])
            .map(t => `<span class="bg-neutral-950 text-white font-mono px-2.5 py-1 rounded-lg text-xs font-extrabold">${contagemTamanhos[t]}x ${t}</span>`)
            .join(" ");

        resumoBox.innerHTML = `
            <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-extrabold uppercase text-neutral-700">📦 Guia de Separação (${listaPedidos.length} pacotes • <span class="text-red-600">${totalPecas} camisas</span>):</span>
                ${badgesTamanhos}
            </div>
            <span class="text-[11px] font-bold text-neutral-500 font-mono">Folhas A4: <strong>${Math.ceil(listaPedidos.length / 8)}</strong></span>
        `;

        // Grade de Etiquetas
        area.innerHTML = "";
        listaPedidos.forEach(cli => {
            const itemCurto = cli.item
                .replace(/Camisa Navio Pirata do Arruda/gi, 'Navio Pirata')
                .replace(/Camisa Arruda minha casa/gi, 'Arruda');

            const corSeloEntrega = cli.entrega === 'MOTOQUEIRO FANTASMA' ? 'bg-red-600 print-bg-red' : 'bg-neutral-950 print-bg-black';

            const card = document.createElement("div");
            card.className = "etiqueta relative w-full border-2 border-neutral-950 rounded-xl p-3.5 bg-white flex flex-col justify-between shadow-xs";

            card.innerHTML = `
                <button onclick="NP.app.removerDaFila('etiquetas', '${cli.id}')" title="Remover etiqueta" class="no-print absolute -top-2.5 -right-2.5 w-6 h-6 bg-neutral-950 hover:bg-red-600 text-white rounded-full text-xs font-extrabold flex items-center justify-center shadow cursor-pointer">
                    ✕
                </button>

                <!-- Cabeçalho: ID + Modalidade + Item/Qtd -->
                <div class="border-b-2 border-neutral-950 pb-1.5 mb-1.5">
                    <div class="flex justify-between items-center gap-1">
                        <span class="font-display font-extrabold text-xl tracking-tight leading-none">${cli.id}</span>
                        <span class="font-extrabold text-[10px] text-white px-2 py-0.5 rounded uppercase tracking-wider ${corSeloEntrega}">
                            ${cli.entrega}
                        </span>
                    </div>
                    <div class="mt-1.5 flex items-center justify-between bg-neutral-100 px-2 py-1 rounded border border-neutral-300">
                        <span class="font-extrabold text-[11px] text-neutral-950 truncate" title="${cli.item}">${itemCurto}</span>
                        <span class="font-mono font-extrabold text-[11px] text-red-600 ml-2 whitespace-nowrap">(${cli.qtd} ${cli.qtd > 1 ? 'peças' : 'peça'})</span>
                    </div>
                </div>

                <!-- Cliente e Contato -->
                <div class="mb-1.5 text-neutral-950">
                    <p class="font-extrabold text-xs uppercase leading-tight truncate">${cli.nome}</p>
                    <p class="text-[11px] font-mono font-bold text-neutral-700 mt-0.5">📞 ${cli.whatsapp || 'Sem telefone'}</p>
                </div>

                <!-- Endereço -->
                <div class="flex-grow text-[11px] leading-snug mb-1.5 border-l-2 border-red-600 pl-2">
                    <p class="font-extrabold text-[9px] text-neutral-400 uppercase tracking-wider">Endereço de Entrega</p>
                    <p class="font-semibold text-neutral-900 line-clamp-3">${cli.endereco}</p>
                </div>

                <!-- Campo Observação (Placeholder invisível na impressão) -->
                <div class="border-t border-dashed border-neutral-400 pt-1 mt-auto">
                    <div class="flex items-center gap-1.5">
                        <span class="text-[9px] font-extrabold text-neutral-500 uppercase whitespace-nowrap">Obs:</span>
                        <input type="text" value="${cli.obs || ''}" onchange="NP.app.atualizarObsPedido('${cli.id}', this.value)" placeholder="Digite p/ imprimir ou deixe vazio p/ caneta..." class="obs-input w-full text-[11px] font-bold text-neutral-950 bg-neutral-50 border-b border-neutral-300 focus:border-red-600 outline-none px-1">
                    </div>
                </div>
            `;
            area.appendChild(card);
        });
    }

    return { renderizar };
})();
