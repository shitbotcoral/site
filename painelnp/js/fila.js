/* Fila de gravação do painel: a tela muda na hora, o envio pra planilha vai por trás.
   O que ainda não chegou na planilha fica guardado no aparelho e é reenviado sozinho. */
window.NP = window.NP || {};
NP.fila = (function () {
  const CHAVE = "np_painel_fila_gravacao_v1", CHAVE_LOG = "np_painel_log_gravacao_v1";
  const SESSAO = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ESPERAS = [3, 10, 30, 60], MAX_TENTATIVAS = 6, FRESCO_MS = 60000, LIMITE_LOG = 60;
  let emAndamento = null, rodando = false, deNovo = false, timer = null, falhou = false;

  const ler = k => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const itens = () => ler(CHAVE);
  const hora = t => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const uid = () => SESSAO + "-" + Math.random().toString(36).slice(2, 9);
  const apiUrl = () => (NP.pinGate ? NP.pinGate.getApiUrl() : "");
  const liberado = () => !NP.pinGate || NP.pinGate.isUnlocked();
  const rotuloStatus = s => String(s || "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  const toast = (m, tipo) => { if (NP.app && NP.app.toast) NP.app.toast(m, tipo); };

  /* ---------- registro (log) ---------- */
  function registrar(id, estado, texto, msg) {
    const log = ler(CHAVE_LOG); let l = log.find(x => x.uid === id);
    if (!l) { l = { uid: id, criado: Date.now(), texto: "" }; log.unshift(l); }
    l.estado = estado; l.t = Date.now(); if (texto) l.texto = texto; l.msg = msg || "";
    gravar(CHAVE_LOG, log.slice(0, LIMITE_LOG));
  }

  function descrever(it) {
    if (it.tipo === "status") return (it.ids.length === 1 ? it.ids[0].id : it.ids.length + " pedidos (" + it.ids.map(i => i.id).join(", ") + ")") + " → " + rotuloStatus(it.status);
    if (it.tipo === "produto") {
      const est = Object.entries(it.est).map(([t, v]) => `${t} ${v[0]}→${v[1]}`);
      const campos = Object.keys(it.mudou);
      return `${it.nome}: ${[est.join(", "), campos.length ? "mudou " + campos.join(", ") : ""].filter(Boolean).join(" · ")}`;
    }
    if (it.tipo === "novo") return "Camisa nova: " + it.payload.nome;
    if (it.tipo === "config") return "Regras da loja: " + Object.keys(it.mudou).join(", ");
    return "Rota pro motoqueiro";
  }

  /* ---------- aviso na tela: diz em que passo o salvamento está ---------- */
  let sumir = null;
  function aviso(texto, detalhe, estado) {
    const c = document.getElementById("toast-container"); if (!c) return;
    let el = document.getElementById("np-andamento");
    if (!el) { el = document.createElement("button"); el.id = "np-andamento"; el.type = "button"; el.setAttribute("aria-live", "polite"); el.onclick = () => abrirLog(); c.appendChild(el); }
    el.className = "np-andamento is-" + estado;
    el.innerHTML = `<i></i><span><b>${NP.esc(texto)}</b>${detalhe ? `<small>${NP.esc(detalhe)}</small>` : ""}</span>`;
    clearTimeout(sumir);
    if (estado !== "indo") sumir = setTimeout(() => el.remove(), estado === "salvo" ? 2600 : 7000);
  }
  const passo = (it, texto) => aviso(texto, descrever(it), "indo");

  /* ---------- entrada na fila ---------- */
  function adicionar(novo) {
    let lista = itens();
    const it = Object.assign({ uid: uid(), sessao: SESSAO, criado: Date.now(), tentativas: 0, estado: "pendente" }, novo);
    const parado = x => x.uid !== emAndamento;
    if (it.tipo === "status") {
      /* pedido que mudou de novo antes de sair: vale só o último status (guarda os anteriores pra conferência) */
      it.ids.forEach(n => {
        lista.forEach(x => {
          if (x.tipo !== "status" || !parado(x)) return;
          const v = x.ids.find(i => i.id === n.id);
          if (!v) return;
          n.ants = Array.from(new Set([...v.ants, ...n.ants, x.status]));
          if (x.tentativas || x.vazou || x.sessao !== SESSAO) it.tentativas = Math.max(it.tentativas, 1);
          x.ids = x.ids.filter(i => i.id !== n.id);
          if (!x.ids.length) registrar(x.uid, "trocado", "", "Trocado por uma mudança mais nova");
          else registrar(x.uid, x.estado === "erro" ? "erro" : "fila", descrever(x), x.erro);
        });
        lista = lista.filter(x => x.tipo !== "status" || x.ids.length);
      });
    } else if (it.tipo === "produto" || it.tipo === "config") {
      const v = lista.find(x => x.tipo === it.tipo && x.id === it.id && x.estado === "pendente" && parado(x));
      if (v) {
        const juntar = (a, b) => { const r = Object.assign({}, a); Object.keys(b).forEach(k => { r[k] = a[k] ? [a[k][0], b[k][1]] : b[k]; }); return r; };
        it.mudou = juntar(v.mudou, it.mudou); if (it.est) it.est = juntar(v.est || {}, it.est);
        it.tentativas = v.tentativas; it.sessao = v.sessao; it.criado = v.criado;
        lista = lista.filter(x => x.uid !== v.uid); registrar(v.uid, "trocado", "", "Juntado com a mudança mais nova");
      }
    } else if (it.tipo === "rota") {
      lista.filter(x => x.tipo === "rota" && parado(x)).forEach(x => registrar(x.uid, "trocado", "", "Trocado por uma mais nova"));
      lista = lista.filter(x => x.tipo !== "rota" || !parado(x));
    }
    lista.push(it); gravar(CHAVE, lista);
    registrar(it.uid, "fila", descrever(it));
    falhou = false; mostrar(); passo(it, navigator.onLine === false ? "Sem internet, guardado aqui" : "Guardado, já vou enviar"); tocar();
    return it.uid;
  }

  /* ---------- conversa com a planilha ---------- */
  const transitorio = m => Object.assign(new Error(m), { transitorio: true });
  const semRede = () => Object.assign(transitorio("Sem resposta do Google"), { rede: true });
  const definitivo = (m, extra) => Object.assign(new Error(m), { definitivo: true }, extra || {});

  async function chamar(corpo) {
    const corte = new AbortController(); const t = setTimeout(() => corte.abort(), 45000);
    let res;
    try { res = await (await fetch(apiUrl(), { method: "POST", body: JSON.stringify(corpo), keepalive: true, signal: corte.signal })).json(); }
    catch (e) { throw semRede(); }
    finally { clearTimeout(t); }
    const d = String((res && (res.detalhe || res.erro)) || "");
    if (res && (res.status === "sucesso" || res.ok)) return res;
    if (/PIN/i.test(d)) throw Object.assign(transitorio(d), { pin: true });
    if (/não encontrad|inválid|informe|ação desconhecida/i.test(d)) throw definitivo(d);
    throw transitorio(d || "Resposta estranha da planilha");
  }
  async function lerPlanilha() {
    let data;
    try { const u = apiUrl(); data = await (await fetch(u + (u.includes("?") ? "&" : "?") + "action=painel")).json(); }
    catch (e) { throw semRede(); }
    if (!data || !data.ok) throw transitorio((data && data.detalhe) || "Não consegui ler a planilha");
    return data;
  }

  const norm = (k, v) => {
    if (k === "detalhes" || k === "fita") return (Array.isArray(v) ? v : []).join("\n").trim();
    if (["preco", "precoOriginal", "ordem", "qtdFotos", "taxaCartaoPercentual", "taxaMotoqueiro"].includes(k)) return Math.round((Number(v) || 0) * 100) / 100;
    if (["destaque", "freteGratisRMR", "pixAtivo"].includes(k)) return !!v;
    return String(v == null ? "" : v).trim();
  };
  const igual = (k, a, b) => norm(k, a) === norm(k, b);

  const precisaConferir = it => it.tentativas > 0 || it.vazou || it.sessao !== SESSAO || Date.now() - it.criado > FRESCO_MS;

  async function enviarStatus(it) {
    let ids = it.ids.map(i => i.id); const conflitos = [];
    if (precisaConferir(it)) {
      passo(it, "Conferindo na planilha...");
      const data = await lerPlanilha();
      const atual = {}; (data.pedidos || []).forEach(r => { const p = NP.parser.normalizarPedidoApi(r); atual[p.id] = p.status; });
      ids = it.ids.filter(i => {
        if (atual[i.id] === it.status) return false; /* já chegou */
        if (atual[i.id] !== undefined && !i.ants.includes(atual[i.id])) { conflitos.push(`${i.id} está como ${rotuloStatus(atual[i.id])}`); return false; }
        return true;
      }).map(i => i.id);
    }
    if (ids.length) {
      passo(it, "Salvando status...");
      const res = await chamar(ids.length === 1 ? { action: "atualizarStatus", id: ids[0], status: it.status } : { action: "atualizarStatusLote", ids, status: it.status });
      if (res.avisos && res.avisos.length) toast(`Status salvo, mas confira o estoque de: ${res.avisos.join(", ")}`, "red");
      if (res.faltando && res.faltando.length) conflitos.push(`não achei ${res.faltando.join(", ")}`);
    }
    if (conflitos.length) throw definitivo("Não gravei porque mudou na planilha: " + conflitos.join("; "), { conflito: true });
  }

  /* Junta o que está na planilha AGORA com só o que foi mexido. Tamanho que não foi mexido nem é enviado,
     então venda que entrou no meio não é apagada. */
  async function enviarProduto(it) {
    const comEstoque = Object.keys(it.est).length > 0;
    passo(it, comEstoque ? "Conferindo estoque..." : "Lendo a camisa na planilha...");
    const data = await lerPlanilha();
    const atual = (data.produtosLoja || []).find(p => p.id === it.id);
    if (!atual) throw definitivo("Essa camisa não está mais na planilha", { conflito: true });
    const cfg = data.configSite || {};
    const base = Object.assign({}, atual, { destaque: cfg.destaqueNoSite === it.id });
    const conflitos = [], campos = {}, estoque = {};
    Object.entries(it.mudou).forEach(([k, [antes, depois]]) => {
      if (igual(k, base[k], depois)) return;
      if (!igual(k, base[k], antes)) conflitos.push(`${k} mudou na planilha`); else campos[k] = depois;
    });
    Object.entries(it.est).forEach(([t, [antes, depois]]) => {
      const agora = Number(atual.estoque && atual.estoque[t]) || 0;
      if (agora === depois) return;
      if (agora !== antes) conflitos.push(`${t} agora tem ${agora}`); else estoque[t] = depois;
    });
    if (conflitos.length) throw definitivo(`Não gravei: ${conflitos.join(", ")}. Confere e salva de novo`, { conflito: true });
    if (!Object.keys(campos).length && !Object.keys(estoque).length) return;
    const p = {};
    ["id", "nome", "preco", "precoOriginal", "tagPromo", "statusSite", "tipo", "tema", "destaque", "freteGratisRMR", "qtdFotos", "entregaPrevista", "encerraEm", "ordem", "resumo", "detalhes"].forEach(k => { p[k] = k in campos ? campos[k] : base[k]; });
    p.estoque = estoque;
    passo(it, Object.keys(estoque).length ? "Salvando estoque..." : "Salvando a camisa...");
    await chamar({ action: "salvarProdutoLoja", produto: p });
    /* O Apps Script troca o tema do site pra escuro quando salva a camisa da capa: regrava as regras como estavam */
    if (p.destaque) passo(it, "Conferindo a capa do site..."); if (p.destaque) await chamar({ action: "salvarConfigSite", config: Object.assign({}, cfg, { destaqueNoSite: it.id }) });
  }

  async function enviarNovo(it) {
    passo(it, "Criando a camisa...");
    const data = await lerPlanilha();
    if ((data.produtosLoja || []).some(p => p.id === it.id)) {
      if (it.tentativas > 0 || it.sessao !== SESSAO) return;
      throw definitivo("Já existe uma camisa com o ID " + it.id, { conflito: true });
    }
    await chamar({ action: "salvarProdutoLoja", produto: it.payload });
  }

  async function enviarConfig(it) {
    passo(it, "Salvando regras da loja...");
    const data = await lerPlanilha(); const atual = data.configSite;
    if (!atual) throw transitorio("Não consegui ler as regras da loja");
    const cfg = Object.assign({}, atual), conflitos = []; let n = 0;
    Object.entries(it.mudou).forEach(([k, [antes, depois]]) => {
      if (igual(k, atual[k], depois)) return;
      if (!igual(k, atual[k], antes)) conflitos.push(k + " mudou na planilha"); else { cfg[k] = depois; n++; }
    });
    if (conflitos.length) throw definitivo(`Não gravei: ${conflitos.join(", ")}. Confere e salva de novo`, { conflito: true });
    if (n) await chamar({ action: "salvarConfigSite", config: cfg });
  }

  async function executar(it) {
    if (it.tipo === "status") return enviarStatus(it);
    if (it.tipo === "produto") return enviarProduto(it);
    if (it.tipo === "novo") return enviarNovo(it);
    if (it.tipo === "config") return enviarConfig(it);
    if (it.tipo === "rota") { passo(it, "Enviando rota pro motoqueiro..."); return NP.rotas.publicarAgora(precisaConferir(it)); }
  }

  /* ---------- processamento, um por vez e em ordem ---------- */
  async function processar() {
    while (navigator.onLine !== false && liberado()) {
      const it = itens().find(x => x.estado === "pendente");
      if (!it) break;
      emAndamento = it.uid; registrar(it.uid, "salvando", descrever(it)); mostrar();
      let erro = null;
      try { await executar(it); } catch (e) { erro = e; }
      emAndamento = null;
      let lista = itens(); const x = lista.find(y => y.uid === it.uid);
      if (!erro) {
        lista = lista.filter(y => y.uid !== it.uid); gravar(CHAVE, lista); registrar(it.uid, "salvo");
        if (!lista.some(y => y.estado === "pendente")) aviso("Salvo na planilha ✓", descrever(it), "salvo");
        avisarTelas(it, true);
      } else if (erro.definitivo) {
        falhou = true;
        if (erro.conflito) lista = lista.filter(y => y.uid !== it.uid); else if (x) { x.estado = "erro"; x.erro = erro.message; }
        gravar(CHAVE, lista); registrar(it.uid, "erro", "", erro.message);
        aviso("Não salvou", `${descrever(it)}. ${erro.message}`, "erro");
        avisarTelas(it, false);
      } else {
        const n = (x ? x.tentativas : it.tentativas) + 1;
        if (x) x.tentativas = n;
        const desiste = x && n >= MAX_TENTATIVAS && navigator.onLine !== false && !erro.pin && !erro.rede && it.tipo !== "rota";
        if (desiste) { x.estado = "erro"; x.erro = erro.message; falhou = true; }
        gravar(CHAVE, lista);
        registrar(it.uid, desiste ? "erro" : "fila", "", erro.message + (desiste ? "" : " · vou tentar de novo"));
        if (desiste) { aviso("Não salvou. Toca pra abrir o log", descrever(it), "erro"); avisarTelas(it, false); continue; }
        aviso(erro.pin ? "Falta o PIN pra salvar" : navigator.onLine === false ? "Sem internet, guardado aqui" : "Google não respondeu, vou tentar de novo", descrever(it), "espera");
        agendar(ESPERAS[Math.min(n - 1, ESPERAS.length - 1)]);
        break;
      }
      mostrar();
    }
  }
  async function tocar() {
    if (rodando) { deNovo = true; return; }
    rodando = true; clearTimeout(timer);
    try {
      do {
        deNovo = false;
        /* com o painel aberto em duas abas, só uma envia */
        if (navigator.locks) await navigator.locks.request("np-fila-gravacao", { ifAvailable: true }, async l => { if (l) await processar(); else agendar(5); });
        else await processar();
      } while (deNovo);
    } finally { rodando = false; mostrar(); }
  }
  function agendar(seg) { clearTimeout(timer); timer = setTimeout(tocar, seg * 1000); }
  function avisarTelas(it, ok) {
    if (it.tipo === "status") { if (NP.app && NP.app.statusGravado) NP.app.statusGravado(it, ok); }
    else if (it.tipo !== "rota") {
      if (NP.lojaAdmin) NP.lojaAdmin.carregarDadosLoja(true);
      if (NP.app && NP.app.sincronizarPlanilha) NP.app.sincronizarPlanilha(false);
    }
  }

  /* ---------- o que ainda está a caminho (pra tela não voltar atrás numa sincronização) ---------- */
  function statusPendente() { const m = {}; itens().forEach(x => { if (x.tipo === "status" && x.estado === "pendente") x.ids.forEach(i => { m[i.id] = x.status; }); }); return m; }
  const pendentesDe = tipo => itens().filter(x => x.tipo === tipo && x.estado === "pendente");

  /* ---------- fechando a janela: status ainda parado sai na hora (keepalive) ---------- */
  function despejar() {
    if (!liberado() || navigator.onLine === false) return;
    const lista = itens(); const ocupados = new Set();
    lista.filter(x => x.uid === emAndamento && x.tipo === "status").forEach(x => x.ids.forEach(i => ocupados.add(i.id)));
    let mudou = false;
    lista.forEach(x => {
      if (x.tipo !== "status" || x.uid === emAndamento || x.estado !== "pendente" || x.vazou || precisaConferir(x)) return;
      if (x.ids.some(i => ocupados.has(i.id))) return;
      const ids = x.ids.map(i => i.id);
      try { fetch(apiUrl(), { method: "POST", keepalive: true, body: JSON.stringify(ids.length === 1 ? { action: "atualizarStatus", id: ids[0], status: x.status } : { action: "atualizarStatusLote", ids, status: x.status }) }).catch(() => {}); x.vazou = true; mudou = true; } catch (e) {}
    });
    if (mudou) gravar(CHAVE, lista);
  }

  /* ---------- tela: bolinha do topo e janela do log ---------- */
  function mostrar() {
    const lista = itens(), pend = lista.filter(x => x.estado === "pendente").length, erros = lista.length - pend;
    const dot = document.getElementById("statusSyncDot"), txt = document.getElementById("textoUltimaSync"), bt = document.getElementById("btnLogGravacao");
    const sem = navigator.onLine === false;
    if (bt) { bt.innerText = erros ? `Log (${erros} com erro)` : pend ? `Log (${pend})` : "Log"; bt.classList.toggle("is-erro", erros > 0); }
    if (dot && (pend || erros || falhou)) dot.className = `w-2 h-2 rounded-full inline-block shrink-0 ${erros || falhou ? "bg-red-600" : "bg-amber-400 animate-ping"}`;
    else if (dot && txt && /^Salvando|^Guardado/.test(txt.innerText)) dot.className = "w-2 h-2 rounded-full inline-block shrink-0 bg-emerald-500";
    if (txt) {
      if (pend) txt.innerText = sem ? "Guardado, sem internet" : "Salvando...";
      else if (erros || falhou) txt.innerText = "Erro ao salvar";
      else if (/^Salvando|^Guardado|^Erro ao salvar/.test(txt.innerText)) txt.innerText = `Salvo (${hora(Date.now())})`;
    }
    desenharLog();
  }
  const ROTULOS = { fila: "Na fila", salvando: "Salvando", salvo: "Salvo", erro: "Deu erro", trocado: "Substituído", descartado: "Descartado" };
  function desenharLog() {
    const corpo = document.getElementById("npLogCorpo"); if (!corpo) return;
    const lista = itens(), vivos = {}; lista.forEach(x => { vivos[x.uid] = x; });
    const log = ler(CHAVE_LOG).filter(l => l.estado !== "trocado");
    corpo.innerHTML = log.length ? log.map(l => {
      const x = vivos[l.uid];
      return `<li class="np-log-linha is-${l.estado}"><div><strong>${NP.esc(l.texto)}</strong><small>${hora(l.criado)}${l.msg ? " · " + NP.esc(l.msg) : ""}</small>${x && x.estado === "erro" ? `<span class="np-log-bts"><button type="button" data-tentar="${l.uid}">Tentar de novo</button><button type="button" data-fora="${l.uid}">Descartar</button></span>` : ""}</div><em>${ROTULOS[l.estado] || l.estado}</em></li>`;
    }).join("") : '<li class="np-log-vazio">Nada gravado ainda neste aparelho.</li>';
  }
  function fecharLog() { const m = document.getElementById("npLog"); if (m) m.remove(); }
  function abrirLog() {
    fecharLog();
    const m = document.createElement("div"); m.id = "npLog"; m.className = "np-log no-print";
    m.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Salvamentos"><header><h3>Salvamentos</h3><button type="button" data-fechar aria-label="Fechar">&#10005;</button></header><ul id="npLogCorpo"></ul></div>';
    m.addEventListener("click", e => {
      if (e.target === m || e.target.closest("[data-fechar]")) return fecharLog();
      const t = e.target.closest("[data-tentar]"), f = e.target.closest("[data-fora]"); if (!t && !f) return;
      const id = t ? t.dataset.tentar : f.dataset.fora; let lista = itens(); const x = lista.find(y => y.uid === id); if (!x) return;
      if (t) { x.estado = "pendente"; x.tentativas = 1; gravar(CHAVE, lista); falhou = false; registrar(id, "fila"); mostrar(); tocar(); }
      else { gravar(CHAVE, lista.filter(y => y.uid !== id)); falhou = false; registrar(id, "descartado"); mostrar(); avisarTelas(x, false); }
    });
    document.body.appendChild(m); desenharLog();
  }

  window.addEventListener("online", () => { mostrar(); tocar(); });
  window.addEventListener("offline", () => { mostrar(); if (itens().some(x => x.estado === "pendente")) aviso("Sem internet, guardado aqui", "Envio sozinho quando voltar", "espera"); });
  window.addEventListener("pagehide", despejar);
  window.addEventListener("beforeunload", e => { if (itens().some(x => x.estado === "pendente")) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("storage", e => { if (e.key === CHAVE || e.key === CHAVE_LOG) mostrar(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tocar(); });
  document.addEventListener("DOMContentLoaded", () => { mostrar(); tocar(); });

  return {
    status: (ids, status) => adicionar({ tipo: "status", ids: ids.map(i => ({ id: i.id, ants: [i.ant] })), status }),
    produto: (id, nome, mudou, est) => adicionar({ tipo: "produto", id, nome, mudou, est }),
    novo: payload => adicionar({ tipo: "novo", id: payload.id, payload }),
    config: mudou => adicionar({ tipo: "config", id: "config", mudou }),
    rota: () => adicionar({ tipo: "rota" }),
    statusPendente, pendentesDe, tocar, mostrar, abrirLog, fecharLog
  };
})();
