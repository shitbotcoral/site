window.NP = window.NP || {};
NP.estoque = (function () {
  const ORDEM = ["PP", "P", "M", "G", "GG", "XG", "XXG", "XGG", "G1", "G2", "G3"];
  // Produto de teste: não entra em conta nenhuma nem aparece no painel (a planilha não muda).
  function ehTeste(id) { return String(id || "").trim().toLowerCase() === "teste"; }
  function ordenar(lista) { return [...lista].sort((a, b) => { const ia = ORDEM.indexOf(a.tamanho); const ib = ORDEM.indexOf(b.tamanho); if (ia === -1 && ib === -1) return a.tamanho.localeCompare(b.tamanho); if (ia === -1) return 1; if (ib === -1) return -1; return ia - ib; }); }
  function consolidar() { const api = (NP.app && NP.app.getEstoqueApi) ? NP.app.getEstoqueApi() : []; const peds = (NP.app && NP.app.getTodosPedidos) ? NP.app.getTodosPedidos() : []; if (Array.isArray(api) && api.length > 0 && Array.isArray(api[0].grades)) { return { fonte: true, produtos: api.filter(p => !ehTeste(p.id || p.nome)).map(p => ({ id: String(p.id || p.nome).toLowerCase(), nome: String(p.nome || p.id).trim(), preco: Number(p.preco) || 0, grades: ordenar(p.grades.map(g => ({ tamanho: String(g.tamanho || "").toUpperCase(), estoque: Number(g.estoque) || 0, vendidos: Number(g.vendidos) || 0 }))) })) }; } const mapa = {}; peds.forEach(p => { if (/CANCELADO/i.test(p.status)) return; String(p.item || "").split(/\s*\|\s*|\s*\+\s*/).map(s => s.trim()).filter(Boolean).forEach(bl => { const pt = bl.split(":"); const nome = pt[0].trim(); const resto = pt[1] || bl; const slug = nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-"); if (!mapa[slug]) mapa[slug] = { id: slug, nome, preco: 0, g: {} }; const rx = /(\d+)\s*[x\u00D7]\s*(PP|P|M|G|GG|XG|XXG|XGG)\b/gi; let m, ok = false; while ((m = rx.exec(resto)) !== null) { ok = true; const q = parseInt(m[1], 10) || 1; const t = m[2].toUpperCase(); if (!mapa[slug].g[t]) mapa[slug].g[t] = { tamanho: t, estoque: 0, vendidos: 0 }; mapa[slug].g[t].vendidos += q; } if (!ok) { const mt = resto.match(/\b(PP|P|M|G|GG|XG|XXG|XGG)\b/i); const t = mt ? mt[1].toUpperCase() : "UNICO"; if (!mapa[slug].g[t]) mapa[slug].g[t] = { tamanho: t, estoque: 0, vendidos: 0 }; mapa[slug].g[t].vendidos += (p.qtd || 1); } }); }); return { fonte: false, produtos: Object.values(mapa).filter(i => !ehTeste(i.id)).map(i => ({ id: i.id, nome: i.nome, preco: i.preco, grades: ordenar(Object.values(i.g)) })) }; }
  const soma = (lista, campo) => lista.reduce((a, g) => a + (g[campo] || 0), 0);
  const moeda = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const kpi = (rotulo, valor, extra) => `<div class="kpi-card ${extra || ""}"><span class="block text-[10.5px] font-bold text-neutral-500">${rotulo}</span><strong class="font-display font-black text-xl sm:text-2xl mt-0.5 block">${valor}</strong></div>`;
  const barra = (rotulo, valor, max) => `<div class="space-y-1"><div class="flex justify-between gap-2 text-xs"><span class="font-extrabold truncate">${rotulo}</span><span class="font-mono font-extrabold whitespace-nowrap">${valor} un.</span></div><div class="w-full bg-[#F3F3F5] rounded-full h-2.5 overflow-hidden"><div class="bg-[#0A0A0C] h-full rounded-full" style="width:${Math.round((valor / max) * 100)}%"></div></div></div>`;
  function renderizar() {
    const { fonte, produtos } = consolidar();
    const todas = produtos.flatMap(p => p.grades);
    const saldo = soma(todas, "estoque"), vendidos = soma(todas, "vendidos");
    const badge = document.getElementById("badge-estoque");
    if (badge) badge.innerText = fonte ? saldo : vendidos;
    const box = document.getElementById("resumoEstoqueLoja");
    if (!box) return;
    const acabando = fonte ? produtos.flatMap(p => p.grades.filter(g => g.estoque > 0 && g.estoque <= 3).map(g => `${NP.esc(p.nome)} ${NP.esc(g.tamanho)} (${g.estoque})`)) : [];
    box.innerHTML = `<div class="bg-white border border-black/10 rounded-3xl p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2"><h3 class="font-display text-base font-black uppercase">Estoque</h3><button type="button" onclick="NP.estoque.abrirInfo()" class="px-4 py-2 rounded-full border border-black/15 hover:border-[#0A0A0C] bg-white text-xs font-extrabold uppercase cursor-pointer">Mais vendidos</button></div>
      <div class="grid grid-cols-3 gap-2 np-kpi3">${kpi("Saldo", fonte ? saldo : "-")}${kpi("Vendidos", vendidos)}${kpi("Acabando", fonte ? acabando.length : "-")}</div>
      ${acabando.length ? `<p class="text-[11px] font-bold text-amber-700">Acabando: ${acabando.join(" · ")}</p>` : ""}</div>`;
  }
  function fecharInfo() { const m = document.getElementById("modalInfoEstoque"); if (m) m.remove(); }
  function abrirModal(titulo, corpo) {
    fecharInfo();
    const m = document.createElement("div");
    m.id = "modalInfoEstoque";
    m.className = "fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center sm:p-4";
    m.innerHTML = `<div role="dialog" aria-modal="true" class="bg-white text-[#0A0A0C] rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[85vh] overflow-y-auto p-5 space-y-4"><div class="flex items-start justify-between gap-3"><h3 class="font-display text-lg font-black uppercase">${titulo}</h3><button type="button" aria-label="Fechar" onclick="NP.estoque.fecharInfo()" class="shrink-0 w-9 h-9 rounded-full bg-[#F3F3F5] font-bold cursor-pointer">&#10005;</button></div>${corpo}</div>`;
    m.addEventListener("click", e => { if (e.target === m) fecharInfo(); });
    document.body.appendChild(m);
  }
  // Sem id: ranking geral. Com id: tudo sobre aquela camisa.
  function abrirInfo(id) {
    const { fonte, produtos } = consolidar();
    if (!id) {
      const rank = produtos.map(p => ({ nome: p.nome, v: soma(p.grades, "vendidos") })).sort((a, b) => b.v - a.v);
      const tams = {}; produtos.forEach(p => p.grades.forEach(g => { if (!tams[g.tamanho]) tams[g.tamanho] = { tamanho: g.tamanho, vendidos: 0 }; tams[g.tamanho].vendidos += g.vendidos || 0; }));
      const listaT = ordenar(Object.values(tams));
      const maxC = Math.max(...rank.map(c => c.v), 1), maxT = Math.max(...listaT.map(t => t.vendidos), 1);
      abrirModal("Mais vendidos", `<div class="space-y-3"><p class="text-[11px] font-black uppercase text-neutral-500">Camisas</p>${rank.map((c, i) => barra(`${i + 1}. ${NP.esc(c.nome)}`, c.v, maxC)).join("")}</div><div class="space-y-3"><p class="text-[11px] font-black uppercase text-neutral-500">Tamanhos</p>${listaT.map(t => barra(NP.esc(t.tamanho), t.vendidos, maxT)).join("")}</div>`);
      return;
    }
    const nomeCard = (document.getElementById("prod-nome-" + id) || {}).value; const p = produtos.find(x => x.id === String(id).toLowerCase() || x.nome === nomeCard);
    if (!p) { abrirModal("Sem dados", `<p class="text-xs font-bold text-neutral-500">Ainda não tem número dessa camisa. Aperta em Atualizar e tenta de novo.</p>`); return; }
    const saldo = soma(p.grades, "estoque"), vend = soma(p.grades, "vendidos"), total = saldo + vend;
    const top = [...p.grades].sort((a, b) => b.vendidos - a.vendidos)[0];
    const linhas = p.grades.map(g => `<tr class="border-t border-black/5"><td class="py-1.5 text-left font-extrabold">${NP.esc(g.tamanho)}</td><td>${fonte ? g.estoque : "-"}</td><td>${g.vendidos}</td><td>${fonte ? g.estoque + g.vendidos : "-"}</td></tr>`).join("");
    abrirModal(NP.esc(p.nome), `<div class="grid grid-cols-2 gap-2">${kpi("Saldo agora", fonte ? saldo : "-")}${kpi("Já vendeu", vend)}${kpi("Total (saldo + vendidas)", fonte ? total : "-")}${kpi("Saiu do total", fonte && total ? Math.round((vend / total) * 100) + "%" : "-")}${kpi("Tamanho campeão", top && top.vendidos ? NP.esc(top.tamanho) : "-")}${kpi("Parado em estoque", fonte && p.preco ? moeda(saldo * p.preco) : "-")}</div><table class="w-full text-xs font-mono text-center"><thead><tr class="text-[10px] font-black uppercase text-neutral-500"><th class="pb-1.5 text-left">Tam</th><th class="pb-1.5">Saldo</th><th class="pb-1.5">Vendeu</th><th class="pb-1.5">Total</th></tr></thead><tbody>${linhas}</tbody></table>`);
  }
  return { renderizar, abrirInfo, fecharInfo, ehTeste };
})();
