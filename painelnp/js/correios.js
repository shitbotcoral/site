window.NP = window.NP || {};
NP.correios = (function () {
  const CAMPOS = [
    { k: "nome", rot: "Nome" },
    { k: "cpf", rot: "CPF", num: true },
    { k: "cep", rot: "CEP", num: true },
    { k: "rua", rot: "Rua" },
    { k: "numero", rot: "Número" },
    { k: "comp", rot: "Complemento" },
    { k: "bairro", rot: "Bairro" },
    { k: "cidade", rot: "Cidade" },
    { k: "uf", rot: "Estado" },
    { k: "tel", rot: "Telefone", num: true }
  ];
  const STATUS_POSTADO = "\uD83D\uDCE6 CORREIOS";
  let filtro = "postar", selId = null; const copiados = {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const digs = s => String(s || "").replace(/\D/g, "");
  function parseEndereco(e) {
    let s = String(e || "").trim();
    const cm = s.match(/\b(\d{5})-?(\d{3})\b/), cep = cm ? cm[1] + cm[2] : "";
    s = s.replace(/,?\s*\b\d{5}-?\d{3}\b/, "").trim().replace(/[,\s]+$/, "");
    const k = s.lastIndexOf(" - "); const esq = k >= 0 ? s.slice(0, k) : s, dir = k >= 0 ? s.slice(k + 3) : "";
    const dp = dir.split(","); const bairro = (dp[0] || "").trim(); const cu = dp.slice(1).join(",").trim();
    const mu = cu.match(/^(.*?)\s*[-\/]\s*([A-Za-z]{2})$/); const cidade = mu ? mu[1].trim() : cu; const uf = mu ? mu[2].toUpperCase() : "";
    const c = esq.indexOf(","); const rua = (c >= 0 ? esq.slice(0, c) : esq).trim(); const resto = c >= 0 ? esq.slice(c + 1).trim() : "";
    const mn = resto.match(/^(S\/?N|\d+[A-Za-z]?)\b\s*(.*)$/i);
    return { cep, rua, numero: mn ? mn[1].toUpperCase() : "", comp: mn ? mn[2].trim() : resto, bairro, cidade, uf };
  }
  function dadosDoPedido(p) {
    const a = parseEndereco(p.endereco); let tel = digs(p.whatsapp); if (tel.length >= 12 && tel.startsWith("55")) tel = tel.slice(2);
    return { nome: p.nome || "", cpf: digs(p.cpf), cep: a.cep, rua: a.rua, numero: a.numero, comp: a.comp, bairro: a.bairro, cidade: a.cidade, uf: a.uf, tel };
  }
  function fmt(k, v) {
    if (!v) return "";
    if (k === "cpf" && v.length === 11) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    if (k === "cep" && v.length === 8) return v.replace(/(\d{5})(\d{3})/, "$1-$2");
    if (k === "tel" && v.length === 11) return v.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
    if (k === "tel" && v.length === 10) return v.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
    return v;
  }
  const ehCorreios = p => /CORREIOS/i.test(p.entrega || "");
  const postado = p => p.status === STATUS_POSTADO || /ENTREGUE/i.test(p.status || "");
  const cancelado = p => /CANCELADO/i.test(p.status || "");
  function lista() {
    const todos = (NP.app && NP.app.getTodosPedidos ? NP.app.getTodosPedidos() : []).filter(p => ehCorreios(p) && !cancelado(p));
    return todos.filter(p => filtro === "todos" ? true : filtro === "postados" ? postado(p) : !postado(p));
  }
  function contar() { const t = (NP.app && NP.app.getTodosPedidos ? NP.app.getTodosPedidos() : []).filter(p => ehCorreios(p) && !cancelado(p)); return { postar: t.filter(p => !postado(p)).length, postados: t.filter(postado).length, todos: t.length }; }
  const ICO_COPIAR = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  const ICO_OK = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  function renderizar() {
    const raiz = document.getElementById("correiosRoot"); if (!raiz) return;
    const c = contar(), itens = lista(); const el = document.getElementById("badge-correios"); if (el) el.innerText = c.postar;
    if (!itens.some(p => p.id === selId)) selId = itens.length ? itens[0].id : null;
    const sel = itens.find(p => p.id === selId);
    const chip = (k, t, n) => `<button type="button" onclick="NP.correios.filtrar('${k}')" class="filter-pill ${filtro === k ? "active" : ""}">${t} <span class="font-mono">${n}</span></button>`;
    const cards = itens.map(p => { const d = dadosDoPedido(p), feito = (copiados[p.id] || new Set()).size; return `<button type="button" onclick="NP.correios.selecionar('${esc(p.id)}')" class="np-cor-item ${p.id === selId ? "is-sel" : ""}"><span class="np-cor-id">${esc(p.id)}</span><span class="np-cor-nome">${esc(p.nome)}</span><span class="np-cor-sub">${esc(d.cidade || "Cidade não lida")}${d.uf ? "/" + esc(d.uf) : ""} &bull; ${postado(p) ? "Postado" : feito + "/" + CAMPOS.length + " copiados"}</span></button>`; }).join("");
    let detalhe = '<div class="np-cor-vazio">Nenhum pedido dos Correios neste filtro.</div>';
    if (sel) {
      const d = dadosDoPedido(sel), cp = copiados[sel.id] || new Set(), idx = itens.findIndex(p => p.id === sel.id);
      const linhas = CAMPOS.map(f => { const v = d[f.k], vazio = !v && f.k !== "comp"; return `<div class="np-cor-linha ${cp.has(f.k) ? "is-ok" : ""}"><div class="np-cor-info"><span class="np-cor-rot">${f.rot}</span><span class="np-cor-val ${vazio ? "is-vazio" : ""}">${v ? esc(fmt(f.k, v)) : (f.k === "comp" ? "Sem complemento" : "Não informado")}</span></div><button type="button" ${v ? "" : "disabled"} onclick="NP.correios.copiar('${esc(sel.id)}','${f.k}', this)" class="np-cor-copiar">${cp.has(f.k) ? ICO_OK : ICO_COPIAR}<span>${cp.has(f.k) ? "Copiado" : "Copiar"}</span></button></div>`; }).join("");
      const aviso = !d.cpf ? '<p class="np-cor-aviso">CPF não veio da planilha. Confira se o Apps Script novo foi publicado.</p>' : "";
      detalhe = `<div class="np-cor-topo"><button type="button" onclick="NP.correios.voltar()" class="np-cor-voltar">&#8592; Lista</button><div class="np-cor-nav"><button type="button" onclick="NP.correios.vizinho(-1)" ${idx <= 0 ? "disabled" : ""}>&#8592; Anterior</button><span>${idx + 1} de ${itens.length}</span><button type="button" onclick="NP.correios.vizinho(1)" ${idx >= itens.length - 1 ? "disabled" : ""}>Próximo &#8594;</button></div></div><div class="np-cor-cab"><span class="np-cor-id">${esc(sel.id)}</span><h3>${esc(sel.nome)}</h3><p>${esc(sel.item)}</p></div>${aviso}<div class="np-cor-linhas">${linhas}</div><button type="button" onclick="NP.correios.marcarPostado('${esc(sel.id)}')" class="np-cor-postar" ${postado(sel) ? "disabled" : ""}>${postado(sel) ? "Já postado" : "Marcar como postado"}</button>`;
    }
    raiz.innerHTML = `<div class="np-cor ${selId && document.body.classList.contains("cor-detalhe") ? "" : ""}"><aside class="np-cor-lista"><div class="np-cor-filtros">${chip("postar", "A postar", c.postar)}${chip("postados", "Postados", c.postados)}${chip("todos", "Todos", c.todos)}</div><div class="np-cor-cards">${cards || '<div class="np-cor-vazio">Nenhum pedido dos Correios neste filtro.</div>'}</div></aside><section class="np-cor-detalhe">${detalhe}</section></div>`;
  }
  function filtrar(f) { filtro = f; document.body.classList.remove("cor-detalhe"); renderizar(); }
  function selecionar(id) { selId = id; document.body.classList.add("cor-detalhe"); renderizar(); window.scrollTo({ top: 0 }); }
  function voltar() { document.body.classList.remove("cor-detalhe"); renderizar(); }
  function vizinho(d) { const it = lista(), i = it.findIndex(p => p.id === selId), n = it[i + d]; if (n) { selId = n.id; renderizar(); window.scrollTo({ top: 0 }); } }
  async function copiarTexto(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok; } }
  async function copiar(id, k, btn) {
    const p = (NP.app.getTodosPedidos() || []).find(x => x.id === id); if (!p) return;
    const v = dadosDoPedido(p)[k]; if (!v) return;
    const ok = await copiarTexto(String(v));
    if (!ok) { NP.app.toast("Não consegui copiar. Segura o texto e copia na mão.", "red"); return; }
    (copiados[id] = copiados[id] || new Set()).add(k);
    const linha = btn && btn.closest(".np-cor-linha"); if (linha) { linha.classList.add("is-ok"); btn.innerHTML = ICO_OK + "<span>Copiado</span>"; }
  }
  function marcarPostado(id) { NP.app.alterarStatusPlanilha(id, STATUS_POSTADO); setTimeout(renderizar, 60); }
  return { renderizar, filtrar, selecionar, voltar, vizinho, copiar, marcarPostado, parseEndereco };
})();
