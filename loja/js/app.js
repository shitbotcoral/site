/* ==========================================================================
   NP STORE — Loja v8.3 (Automacao MP + Aba de Escape com Comprovante)
   ========================================================================== */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const dinheiro = v => brl.format(v || 0).replace(/\u00A0/g, " ");
  const r2 = v => Math.round(v * 100) / 100;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const calmo = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ponteiroFino = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const guarda = {
    ler(k, area = localStorage) { try { return JSON.parse(area.getItem(k)); } catch (e) { return null; } },
    gravar(k, v, area = localStorage) { try { area.setItem(k, JSON.stringify(v)); } catch (e) {} },
    apagar(k, area = localStorage) { try { area.removeItem(k); } catch (e) {} }
  };
  const ss = window.sessionStorage;

  const T = typeof TEXTOS !== "undefined" ? TEXTOS : {};
  const t = (modelo, v = {}) => String(modelo ?? "").replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  const pecas = n => `${n} ${n === 1 ? T.sacola.peca : T.sacola.pecas}`;

  const BASE_LOCAL = (typeof PRODUTOS !== "undefined" ? PRODUTOS : []).slice();
  const PIX_ESTATICO_DISPONIVEL = !!(LOJA.pix && LOJA.pix.chave && !String(LOJA.pix.chave).startsWith("COLE"));
  const resumoDe = p => (p.resumo && typeof p.resumo === "object") ? (p.resumo[p.tipo] || "") : (p.resumo || "");

  const cacheCatalogo = guarda.ler("np_store_catalogo_cache_v7");
  const clienteSalvo = guarda.ler("sc-cliente", ss) || {};

  const st = {
    servidor: cacheCatalogo || {
      status: "carregando",
      produtos: {},
      taxa: Number(LOJA.taxaCartaoPercentual) || 0,
      configSite: {
        temaGlobal: "escuro",
        destaqueNoSite: LOJA.destaqueNoSite || "arruda",
        taxaMotoqueiro: Number(LOJA.frete && LOJA.frete.taxaMotoqueiro) || 10,
        pixAtivo: true,
        fita: T.fita || []
      }
    },
    sacola: guarda.ler("sc-sacola") || [],
    cliente: clienteSalvo,
    entrega: guarda.ler("sc-entrega", ss) || null,
    pagamento: "pix",
    txid: guarda.ler("sc-txid", ss),
    tamSel: null,
    cobranca: null,
    cacheCobrancas: {},
    salvandoPedido: false,
    iniciouAcaoPagamento: false,
    escapeAberto: false,
    comprovante: null
  };
  const salvarSacola = () => guarda.gravar("sc-sacola", st.sacola);

  function temaGlobal() {
    return (st.servidor.configSite && st.servidor.configSite.temaGlobal === "claro") ? "claro" : "escuro";
  }

  function pixDisponivel() {
    if (st.servidor.configSite && st.servidor.configSite.pixAtivo === false) return false;
    return true;
  }

  function listaCatalogo() {
    const svProds = st.servidor.produtos || {};
    const idsVistos = new Set();
    const lista = [];

    const keysRemotas = Object.keys(svProds).sort((a, b) => (svProds[a].ordem || 99) - (svProds[b].ordem || 99));
    keysRemotas.forEach(id => {
      const rem = svProds[id];
      const loc = BASE_LOCAL.find(x => x.id === id) || {};
      idsVistos.add(id);
      const qtdFotos = rem.qtdFotos || (loc.fotos ? loc.fotos.length : 2);
      const fotos = Array.from({ length: qtdFotos }, (_, i) => ({
        arquivo: String(i + 1),
        alt: `${rem.nome || loc.nome || id}, foto ${i + 1}`
      }));

      lista.push({
        id: id,
        nome: rem.nome || loc.nome || id,
        categoria: rem.categoria || loc.categoria || "Camisa",
        tipo: rem.tipo || loc.tipo || "pronta-entrega",
        status: rem.status || (rem.ativo === false ? "encerrado" : "ativo"),
        tema: rem.tema || loc.tema || temaGlobal(),
        ajuste: loc.ajuste || "conter",
        preco: rem.preco > 0 ? rem.preco : (loc.preco || 0),
        precoOriginal: Number(rem.precoOriginal) || 0,
        descontoPct: Number(rem.descontoPct) || 0,
        tagPromo: rem.tagPromo || "",
        freteGratisRMR: !!rem.freteGratisRMR,
        tamanhos: loc.tamanhos || ["P", "M", "G", "GG", "XG", "XXG"],
        fotos: fotos,
        resumo: rem.resumo || resumoDe(loc),
        entregaPrevista: rem.entregaPrevista !== undefined ? rem.entregaPrevista : (loc.entregaPrevista || ""),
        encerraEm: rem.encerraEm !== undefined ? rem.encerraEm : (loc.encerraEm || ""),
        detalhes: (rem.detalhes && rem.detalhes.length) ? rem.detalhes : (loc.detalhes || []),
        medidas: loc.medidas || null,
        ordem: rem.ordem || 99
      });
    });

    BASE_LOCAL.forEach(loc => {
      if (idsVistos.has(loc.id)) return;
      lista.push(Object.assign({ precoOriginal: 0, descontoPct: 0, tagPromo: "", freteGratisRMR: false, ordem: 999 }, loc));
    });

    return lista.filter(p => p.status !== "oculto");
  }

  const porId = id => listaCatalogo().find(p => p.id === id);

  function sacolaTemFreteGratisRMR() {
    if (!st.sacola.length) return false;
    return st.sacola.every(i => {
      const p = porId(i.produto);
      return p && !!p.freteGratisRMR;
    });
  }

  function infoPromo(p) {
    const atual = preco(p);
    const orig = Number(p.precoOriginal) || 0;
    if (orig > atual && atual > 0) {
      const pct = Math.round(((orig - atual) / orig) * 100);
      const seloTexto = p.tagPromo ? p.tagPromo : `${pct}% OFF`;
      return { ativa: true, original: orig, pct, seloTexto };
    }
    if (p.tagPromo) {
      return { ativa: true, original: 0, pct: 0, seloTexto: p.tagPromo };
    }
    return { ativa: false, original: 0, pct: 0, seloTexto: "" };
  }

  function calcularFrete(cidade, uf, qtd = qtdSacola()) {
    const F = LOJA.frete || {};
    const cfg = st.servidor.configSite || {};
    const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const cid = norm(cidade);
    const est = String(uf || "").toUpperCase().trim();
    if (!cid || est.length !== 2) return null;

    if (est === "PE" && (F.cidadesRMR || []).includes(cid)) {
      const gratisRMR = sacolaTemFreteGratisRMR();
      const valBaseMoto = cfg.taxaMotoqueiro !== undefined && Number(cfg.taxaMotoqueiro) > 0
        ? Number(cfg.taxaMotoqueiro)
        : (Number(F.taxaMotoqueiro) || 10);
      const motoPerto = (F.cidadesMotoPerto || ["recife", "olinda", "jaboatao dos guararapes"]).includes(cid);
      const valMoto = gratisRMR ? 0 : r2(motoPerto ? valBaseMoto : (Number(F.taxaMotoqueiroLonge) || 20));
      return {
        tipo: "motoqueiro",
        exigeCpf: false,
        valor: valMoto,
        gratis: gratisRMR,
        titulo: T.entrega.motoqueiroTitulo,
        desc: gratisRMR
          ? "Motoqueiro Fantasma com frete grátis na Região Metropolitana do Recife"
          : `Entrega local pela Região Metropolitana do Recife — ${T.entrega.motoqueiroTexto}`,
        planilha: gratisRMR ? "MOTOQUEIRO FANTASMA (GRÁTIS)" : `MOTOQUEIRO FANTASMA (${dinheiro(valMoto)})`
      };
    }

    const tab = (F.tabelaEstados || {})[est] || { capital: 45.90, interior: 64.90, prazo: "10 a 18 dias úteis" };
    const ehCapital = (F.capitais || []).includes(cid);
    let val = ehCapital ? tab.capital : tab.interior;
    if (qtd > 2) val += (qtd - 2) * (Number(F.adicionalPorCamisaExtra) || 5.20);
    val = r2(val);

    const regiao = ehCapital ? "Capital" : "Interior";
    return {
      tipo: "correios",
      exigeCpf: true,
      valor: val,
      gratis: false,
      titulo: t(T.entrega.correiosTitulo, { regiao, uf: est }),
      desc: `Envio pelos Correios — ${t(T.entrega.correiosTexto, { prazo: tab.prazo })}`,
      planilha: `CORREIOS (${dinheiro(val)})`
    };
  }

  function tagFreteGratisProduto(p) {
    if (!p || !p.freteGratisRMR) return "";
    return `<span class="frete-gratis-abaixo"><i class="ponto-fg" aria-hidden="true"></i>Motoqueiro Fantasma • Frete grátis RMR</span>`;
  }

  function encerradoPorData(p) {
    if (!p.encerraEm) return false;
    const x = new Date(p.encerraEm).getTime();
    return !isNaN(x) && Date.now() > x;
  }
  function situacao(p) {
    if (p.status === "em-breve") return "em-breve";
    if (p.status === "encerrado" || encerradoPorData(p)) return "encerrado";
    const sv = st.servidor.produtos[p.id];
    if (st.servidor.status === "ok" && sv && sv.ativo === false) return "encerrado";
    return "ativo";
  }
  function preco(p) {
    const sv = st.servidor.produtos[p.id];
    return st.servidor.status === "ok" && sv && sv.preco > 0 ? sv.preco : p.preco;
  }
  const prazo = p => (p.tipo === "pre-venda" ? (p.entregaPrevista || (st.servidor.produtos[p.id] || {}).prazo || "") : "");
  function estoque(id, tam) {
    if (st.servidor.status === "carregando") return 0;
    if (st.servidor.status === "falhou") return Infinity;
    const sv = st.servidor.produtos[id];
    if (!sv || !sv.estoque) return 0;
    return Math.max(0, Number(sv.estoque[tam] || 0));
  }
  const naSacola = (id, tam) => st.sacola.filter(i => i.produto === id && (!tam || i.tamanho === tam)).reduce((a, i) => a + i.qtd, 0);
  const livre = (id, tam) => estoque(id, tam) - naSacola(id, tam);
  const qtdSacola = () => st.sacola.reduce((a, i) => a + i.qtd, 0);
  const subtotal = () => r2(st.sacola.reduce((a, i) => a + i.qtd * preco(porId(i.produto) || { preco: 0 }), 0));
  const freteValor = () => (st.entrega && typeof st.entrega === "object") ? r2(st.entrega.valor || 0) : 0;
  const baseComFrete = () => r2(subtotal() + freteValor());
  const taxaPct = () => st.servidor.taxa;
  const taxaTexto = () => `${String(taxaPct()).replace(".", ",")}%`;
  const taxaDe = v => Math.round(v * taxaPct()) / 100;
  const comTaxa = v => r2(v + taxaDe(v));
  const taxa = () => st.pagamento === "card" ? taxaDe(baseComFrete()) : 0;
  const total = () => r2(baseComFrete() + taxa());
  const estoqueTotalLivre = p => (p.tamanhos || []).reduce((a, x) => a + Math.max(0, livre(p.id, x)), 0);

  // BR Code estatico apenas para contingencia caso a API falhe
  const pixTexto = (s, max) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "").trim().substring(0, max);
  const campoPix = (id, v) => id + String(v.length).padStart(2, "0") + v;

  function payloadPixEstatico(valor) {
    if (!PIX_ESTATICO_DISPONIVEL) return "";
    const chave = String(LOJA.pix.chave || "").replace(/\s/g, "");
    const nomeRecebedor = pixTexto(LOJA.pix.nome || "NP STORE", 25) || "NP STORE";
    const cidadeRecebedor = pixTexto(LOJA.pix.cidade || "Recife", 15) || "Recife";
    const txidLimpo = String(st.txid || "NPSTORE").replace(/[^A-Za-z0-9]/g, "").substring(0, 25) || "***";

    let p = campoPix("00", "01");
    p += campoPix("26", campoPix("00", "br.gov.bcb.pix") + campoPix("01", chave));
    p += campoPix("52", "0000");
    p += campoPix("53", "986");
    p += campoPix("54", Number(valor || 0).toFixed(2));
    p += campoPix("58", "BR");
    p += campoPix("59", nomeRecebedor);
    p += campoPix("60", cidadeRecebedor);
    p += campoPix("62", campoPix("05", txidLimpo));
    p += "6304";

    let crc = 0xFFFF;
    for (let i = 0; i < p.length; i++) {
      crc ^= p.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
      }
    }
    return p + crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function qrSvg(texto) {
    try {
      if (typeof qrcode !== "function") return "";
      const q = qrcode(0, "M");
      q.addData(texto);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch (e) { return ""; }
  }

  async function copiarTextoSeguro(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) {}
      ta.remove();
      return ok;
    }
  }

  function prepararComprovanteArquivo(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("Nenhum arquivo selecionado."));
      if (file.size > 6 * 1024 * 1024) return reject(new Error("Arquivo muito grande (máximo 6 MB)."));

      if (file.type === "application/pdf") {
        const reader = new FileReader();
        reader.onload = () => resolve({ nome: file.name, tipo: "application/pdf", base64: reader.result });
        reader.onerror = () => reject(new Error("Erro ao ler PDF."));
        reader.readAsDataURL(file);
        return;
      }

      if (!file.type.startsWith("image/")) {
        return reject(new Error("Envie uma imagem (JPG/PNG) ou PDF."));
      }

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxLado = 1280;
          let w = img.width, h = img.height;
          if (w > maxLado || h > maxLado) {
            if (w > h) { h = Math.round(h * (maxLado / w)); w = maxLado; }
            else { w = Math.round(w * (maxLado / h)); h = maxLado; }
          }
          const cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          const ctx = cv.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = cv.toDataURL("image/jpeg", 0.74);
          resolve({ nome: file.name, tipo: "image/jpeg", base64: dataUrl });
        };
        img.onerror = () => resolve({ nome: file.name, tipo: file.type, base64: reader.result });
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error("Erro ao ler imagem."));
      reader.readAsDataURL(file);
    });
  }

  const EXTS = ["webp", "png", "jpg", "jpeg"];
  const FOTO_VAZIA = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 460"><path d="M140 70l-70 40 25 60 30-14v234h150V156l30 14 25-60-70-40c-10 22-30 34-60 34s-50-12-60-34z" fill="none" stroke="#8a8b93" stroke-width="5" stroke-linejoin="round" stroke-dasharray="12 10"/></svg>');
  const caminhoFoto = (p, f) => `produtos/${p.id}/${typeof f === "string" ? f : f.arquivo}`;
  const altFoto = (p, f, i) => (typeof f === "object" && f.alt) || `${p.categoria || ""} ${p.nome}, foto ${i + 1}`.trim();
  function imgTag(p, i, extra = "", decorativa = false) {
    const f = (p.fotos || [])[i];
    const ajuste = p.ajuste === "cobrir" ? "cobrir" : "";
    if (!f) return `<img src="${FOTO_VAZIA}" alt="" ${extra}>`;
    const attrs = /class="/.test(extra) ? extra.replace('class="', `class="${ajuste} `) : `class="${ajuste}" ${extra}`;
    return `<img data-base="${esc(caminhoFoto(p, f))}" alt="${decorativa ? "" : esc(altFoto(p, f, i))}" ${attrs} decoding="async">`;
  }
  function carregarImagens(raiz = document) {
    $$("img[data-base]", raiz).forEach(img => {
      const base = img.dataset.base;
      img.removeAttribute("data-base");
      let k = 0;
      img.onerror = () => {
        k++;
        if (k < EXTS.length) img.src = encodeURI(`${base}.${EXTS[k]}`);
        else { img.onerror = null; img.src = FOTO_VAZIA; }
      };
      img.src = encodeURI(`${base}.${EXTS[0]}`);
    });
  }

  $$("[data-t]").forEach(el => {
    const v = el.dataset.t.split(".").reduce((o, k) => (o ? o[k] : undefined), T);
    if (typeof v === "string") el.textContent = v;
  });

  const SEM_PLANILHA = !LOJA.scriptUrl || String(LOJA.scriptUrl).includes("COLE_AQUI");
  async function chamar(corpo, { tempo = 18000, tentativas = 2, keepalive = false } = {}) {
    if (SEM_PLANILHA) throw Object.assign(new Error("scriptUrl não configurada"), { semPlanilha: true });
    let ultimo;
    for (let n = 1; n <= tentativas; n++) {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), tempo);
        const res = await fetch(LOJA.scriptUrl, { method: "POST", body: JSON.stringify(corpo), signal: ctl.signal, keepalive });
        clearTimeout(timer);
        const texto = await res.text();
        try { return JSON.parse(texto); }
        catch (e) { throw new Error("Resposta inválida da planilha"); }
      } catch (e) {
        ultimo = e;
        if (n < tentativas) await espera(1000);
      }
    }
    throw ultimo || new Error("sem resposta");
  }

  async function buscarEstoque(silencioso = false) {
    let ok = false, mudou = false;
    try {
      const r = await chamar({ action: "catalogo" });
      if (r.status !== "sucesso") throw new Error(r.detalhe || "resposta inesperada");
      const pct = Number(r.taxaCartaoPercentual);
      st.servidor = {
        status: "ok",
        produtos: r.produtos || {},
        taxa: isFinite(pct) && r.taxaCartaoPercentual !== undefined ? pct : (Number(LOJA.taxaCartaoPercentual) || 0),
        configSite: r.configSite || st.servidor.configSite
      };
      guarda.gravar("np_store_catalogo_cache_v7", st.servidor);
      if (!pixDisponivel()) st.pagamento = "card";
      if (st.cliente.cidade && st.cliente.estado) {
        st.entrega = calcularFrete(st.cliente.cidade, st.cliente.estado);
        guarda.gravar("sc-entrega", st.entrega, ss);
      }
      mudou = ajustarSacolaAoEstoque();
      ok = true;
    } catch (e) {
      if (st.servidor.status === "carregando") st.servidor.status = "falhou";
      if (!silencioso) avisar(T.avisos.estoqueFora);
    }
    if (rota().nome !== "finalizar") desenhar(rota());
    return { ok, mudou };
  }

  function ajustarSacolaAoEstoque() {
    let mudou = false;
    st.sacola.forEach(i => {
      const p = porId(i.produto);
      if (!p || situacao(p) !== "ativo") { i.qtd = 0; mudou = true; return; }
      const max = estoque(i.produto, i.tamanho);
      if (i.qtd > max) { i.qtd = Math.max(0, max); mudou = true; }
    });
    if (mudou) {
      st.sacola = st.sacola.filter(i => i.qtd > 0);
      salvarSacola();
      avisar(T.avisos.estoqueMudou);
    }
    return mudou;
  }

  let avisoTimer;
  function avisar(msg) {
    const box = $("#avisos");
    clearTimeout(avisoTimer);
    box.innerHTML = "";
    const el = document.createElement("div");
    el.className = "aviso";
    el.textContent = msg;
    box.appendChild(el);
    avisoTimer = setTimeout(() => { el.classList.add("sumindo"); setTimeout(() => el.remove(), 320); }, Math.max(3500, msg.length * 55));
  }

  function atualizarContador(pular = false) {
    const n = qtdSacola();
    const el = $("#sacola-qtd");
    el.textContent = n;
    el.setAttribute("aria-label", n === 1 ? "1 item" : `${n} itens`);
    if (pular && !calmo()) { el.classList.remove("pulo"); void el.offsetWidth; el.classList.add("pulo"); }
  }

  let rafRolagem = 0;
  window.addEventListener("scroll", () => {
    if (rafRolagem) return;
    rafRolagem = requestAnimationFrame(() => {
      rafRolagem = 0;
      const y = window.scrollY;
      $("#topo").classList.toggle("rolado", y > 40);
      const capa = $(".capa");
      if (capa && !calmo()) capa.style.setProperty("--rolagem", Math.min(y, 900));
    });
  }, { passive: true });

  document.addEventListener("pointermove", e => {
    const capa = $(".capa");
    if (!capa || calmo() || e.pointerType !== "mouse") return;
    capa.style.setProperty("--mx", ((e.clientX / innerWidth - .5) * 2).toFixed(3));
    capa.style.setProperty("--my", ((e.clientY / innerHeight - .5) * 2).toFixed(3));
  }, { passive: true });

  function ligarCards(raiz) {
    if (calmo() || !ponteiroFino()) return;
    $$(".card[data-id]", raiz).forEach(card => {
      card.addEventListener("pointermove", e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.transform = `perspective(1100px) rotateX(${(.5 - y) * 5}deg) rotateY(${(x - .5) * 7}deg)`;
        card.style.setProperty("--px", `${x * 100}%`);
        card.style.setProperty("--py", `${y * 100}%`);
      });
      card.addEventListener("pointerleave", () => { card.style.transform = ""; });
    });
  }

  function ligarMagneticos(raiz) {
    if (calmo() || !ponteiroFino()) return;
    $$(".js-ima", raiz).forEach(b => {
      b.addEventListener("pointermove", e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .15}px, ${(e.clientY - r.top - r.height / 2) * .3}px)`;
      });
      b.addEventListener("pointerleave", () => { b.style.transform = ""; });
    });
  }

  let observadorRevela;
  function ligarRevela(raiz) {
    const els = $$(".js-revela", raiz);
    if (calmo() || !("IntersectionObserver" in window)) { els.forEach(e => e.classList.add("visivel")); return; }
    if (observadorRevela) observadorRevela.disconnect();
    observadorRevela = new IntersectionObserver(ents => {
      let k = 0;
      ents.forEach(en => {
        if (!en.isIntersecting) return;
        en.target.style.setProperty("--atraso", `${Math.min(k++, 5) * 110}ms`);
        en.target.classList.add("visivel");
        observadorRevela.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(e => observadorRevela.observe(e));
  }

  let primeiraVez = true, rotaAtual = "", relogio = 0, radarMpTimer = null, loaderAnimTimer = null, geracaoSeq = 0;

  function pararRadarMP() {
    if (radarMpTimer) {
      clearInterval(radarMpTimer);
      radarMpTimer = null;
    }
  }

  function pararLoaderAnim() {
    if (loaderAnimTimer) {
      clearInterval(loaderAnimTimer);
      loaderAnimTimer = null;
    }
  }

  function fecharOverlayPagamento() {
    const ov = $("#mp-overlay-box");
    if (ov) ov.remove();
  }

  function abrirOverlayPagamento(tituloTopo = "Processando seu pagamento") {
    fecharOverlayPagamento();
    const p = st.sacola[0] ? porId(st.sacola[0].produto) : listaCatalogo()[0];
    const resumoItens = st.sacola.map(i => {
      const prod = porId(i.produto);
      return `${i.qtd}x ${prod ? prod.nome : i.produto} (${i.tamanho})`;
    }).join(", ");
    const prevEntrega = st.entrega ? st.entrega.desc : "Entrega calculada para o seu endereço";

    const ov = document.createElement("div");
    ov.id = "mp-overlay-box";
    ov.className = "mp-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.innerHTML = `
      <div class="mp-overlay-card">
        <span class="mp-overlay-alerta">Não feche esta tela • Estamos confirmando seu pedido</span>
        <h2 style="font-size:1.35rem;line-height:1.15;margin:0">${esc(tituloTopo)}</h2>
        ${p ? `
        <div class="mp-overlay-camisa">
          ${imgTag(p, 0, "", true)}
          <div style="display:grid;gap:2px">
            <strong style="font-size:.9rem">${esc(resumoItens)}</strong>
            <span style="font-size:.82rem;color:var(--texto-2)">Total: ${dinheiro(total())}</span>
          </div>
        </div>` : ""}
        <div class="mp-barra-trilho">
          <div class="mp-barra-fill" id="mp-ov-bar" style="width:35%"></div>
        </div>
        <div class="mp-steps">
          <div class="mp-step ativo" id="mp-st-1"><i class="mp-step-dot"></i><span>Consultando compensação no Mercado Pago...</span></div>
          <div class="mp-step" id="mp-st-2"><i class="mp-step-dot"></i><span>Reservando seu tamanho no estoque...</span></div>
          <div class="mp-step" id="mp-st-3"><i class="mp-step-dot"></i><span>Gerando número do pedido e comprovante...</span></div>
        </div>
        <div class="mp-agora-box">
          <strong style="color:var(--texto)">O que acontece agora</strong>
          <span>${esc(prevEntrega)}</span>
          <span>Assim que concluir, abrimos o resumo com link direto para o WhatsApp da loja 📱</span>
        </div>
        <button type="button" class="btn btn-vidro btn-larga" data-acao="fechar-overlay">Voltar para o QR Code / Link</button>
      </div>
    `;
    document.body.appendChild(ov);
    carregarImagens(ov);
  }

  function atualizarPassosOverlay(etapa) {
    const bar = $("#mp-ov-bar");
    const s1 = $("#mp-st-1"), s2 = $("#mp-st-2"), s3 = $("#mp-st-3");
    if (!bar || !s1) return;
    if (etapa === 2) {
      bar.style.width = "74%";
      s1.className = "mp-step ok";
      s2.className = "mp-step ativo";
    } else if (etapa === 3) {
      bar.style.width = "100%";
      s1.className = "mp-step ok";
      s2.className = "mp-step ok";
      s3.className = "mp-step ativo";
    }
  }

  function rota() {
    const h = location.hash.replace(/^#\/?/, "");
    const [a, b] = h.split("/");
    if (!a) return { nome: "vitrine" };
    if (a === "p" && b) return { nome: "produto", id: decodeURIComponent(b) };
    if (a === "finalizar") return { nome: "finalizar", etapa: b || "dados" };
    if (a === "pedido" && b) return { nome: "pedido", id: decodeURIComponent(b) };
    return { nome: "nada" };
  }

  async function navegar() {
    const r = rota();
    const chave = r.nome + ":" + (r.id || r.etapa || "");
    fecharSacola(false);
    clearInterval(relogio);
    pararRadarMP();
    pararLoaderAnim();
    fecharOverlayPagamento();
    if (!primeiraVez) $("#avisos").innerHTML = "";
    desenhar(r);
    window.scrollTo(0, 0);
    primeiraVez = false;
    rotaAtual = chave;
  }

  function aplicarTema(tema) {
    const tFinal = tema || temaGlobal();
    document.body.dataset.tema = tFinal;
    $('meta[name="theme-color"]').setAttribute("content", tFinal === "escuro" ? "#0A0A0C" : "#F3F3F5");
  }

  function desenhar(r) {
    const main = $("#conteudo");
    document.body.classList.remove("com-barra");
    $$(".topo-link[data-rota]").forEach(a => { if (r.nome === "vitrine") a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (r.nome === "vitrine") telaVitrine(main);
    else if (r.nome === "produto") telaProduto(main, r.id);
    else if (r.nome === "finalizar") telaFinalizar(main, r.etapa);
    else if (r.nome === "pedido") telaPedido(main, r.id);
    else telaNada(main);
    carregarImagens(main);
    ligarRevela(main);
    ligarCards(main);
    ligarMagneticos(main);
    atualizarContador();
  }

  const ICONES = {
    pix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 21 12l-9 9-9-9 9-9Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 12h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    zap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    caminhao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7" cy="18" r="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="18" r="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    seta: '<svg class="seta" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function produtoDestaque(catalogoAtual) {
    const vendaveis = catalogoAtual.filter(p => p.status !== "em-breve");
    const idDest = (st.servidor.configSite && st.servidor.configSite.destaqueNoSite) || LOJA.destaqueNoSite || "";
    return catalogoAtual.find(p => p.id === idDest && p.status !== "em-breve")
        || vendaveis.find(p => p.destaque && p.status === "ativo")
        || vendaveis.find(p => p.status === "ativo")
        || vendaveis[0];
  }

  function telaVitrine(main) {
    aplicarTema(temaGlobal());
    document.title = "Loja | NP Store";
    const C = T.capa, K = T.colecao;
    const cat = listaCatalogo();
    const vendaveis = cat.filter(p => p.status !== "em-breve");
    const destaque = produtoDestaque(cat);
    const comFiltro = vendaveis.length >= 4;
    const filtro = guarda.ler("sc-filtro", ss) || "todos";
    const frasesFita = (st.servidor.configSite && st.servidor.configSite.fita && st.servidor.configSite.fita.length)
      ? st.servidor.configSite.fita
      : (T.fita || []);
    const fita = [destaque ? (destaque.tipo === "pre-venda" ? `${C.seloPreVenda}: ${destaque.nome}` : `${destaque.nome}: ${C.seloProntaEntrega.toLowerCase()}`) : null].concat(frasesFita).filter(Boolean);
    const fitaHTML = fita.map(x => `<span>${esc(x)}</span>`).join("");
    const pre = destaque && destaque.tipo === "pre-venda";
    const ordem = destaque ? [destaque].concat(cat.filter(p => p !== destaque)) : cat;
    const outros = cat.filter(p => p !== destaque).sort((a, b) => (a.status === "em-breve") - (b.status === "em-breve"));
    const promoDest = destaque ? infoPromo(destaque) : { ativa: false };

    main.innerHTML = `
      ${destaque ? `
      <section class="capa" data-id="${esc(destaque.id)}" aria-labelledby="titulo-capa">
        <div class="capa-luz" aria-hidden="true"></div>
        <div class="capa-letreiro" aria-hidden="true"><span>${esc(C.letreiro1)}</span><span>${esc(C.letreiro2)}</span></div>
        <div class="capa-foto">${imgTag(destaque, 0, 'fetchpriority="high"')}</div>
        <div class="capa-info">
          <div class="capa-cartao">
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <span class="selo ${pre ? "claro" : ""}"><span class="ponto" aria-hidden="true"></span><span>${esc(pre ? C.seloPreVenda : C.seloProntaEntrega)}</span></span>
              ${promoDest.ativa ? `<span class="selo promo">${esc(promoDest.seloTexto)}</span>` : ""}
            </div>
            <h1 id="titulo-capa">${esc(destaque.nome)}</h1>
            <p class="capa-preco">
              ${promoDest.original > 0 ? `<span class="preco-antigo">${dinheiro(promoDest.original)}</span>` : ""}
              <strong class="js-capa-preco">${dinheiro(preco(destaque))}</strong>
              <span class="js-capa-nota"></span>
            </p>
            ${tagFreteGratisProduto(destaque)}
            <div class="capa-acoes">
              <a class="btn btn-principal js-ima" href="#/p/${encodeURIComponent(destaque.id)}">${esc(pre ? C.botaoPreVenda : C.botaoProntaEntrega)}${ICONES.seta}</a>
              <a class="btn btn-vidro" href="#colecao" data-acao="ir-colecao">${esc(C.botaoColecao)}</a>
            </div>
          </div>
          <a class="capa-rolar" href="#colecao" data-acao="ir-colecao"><i aria-hidden="true"></i>${esc(C.rolar)}</a>
        </div>
      </section>
      ` : ""}

      <section class="secao" id="colecao" aria-labelledby="titulo-colecao" tabindex="-1">
        <div class="secao-cab">
          <div>
            <h2 id="titulo-colecao">${esc(K.titulo)}</h2>
            <p>${esc(vendaveis.length === 1 ? K.contagem1 : t(K.contagemN, { n: vendaveis.length }))}${cat.length > vendaveis.length ? ". " + esc(K.lancamento) : "."}</p>
          </div>
          ${comFiltro ? `<div class="filtros" role="group" aria-label="Filtrar produtos">
            ${[["todos", K.filtroTudo], ["pronta-entrega", K.filtroPronta], ["pre-venda", K.filtroPre]].map(([v, x]) =>
              `<button type="button" class="filtro" data-acao="filtro" data-valor="${v}" aria-pressed="${filtro === v}">${esc(x)}</button>`).join("")}
          </div>` : ""}
        </div>
        <ul class="grade" id="grade">
          ${ordem.filter(p => !comFiltro || filtro === "todos" || p.tipo === filtro || p.status === "em-breve")
            .map(p => cardHTML(p, false)).join("")}
        </ul>
      </section>

      <section class="secao" aria-label="Como funciona a compra">
        <ul class="garantias">
          ${(T.garantias || []).map(g => `<li class="js-revela">${ICONES[g.icone] || "✓"}<div><strong>${esc(g.titulo)}</strong><span>${esc(g.texto)}</span></div></li>`).join("")}
        </ul>
      </section>`;
    $$(".card[data-id]", main).forEach(atualizarCard);
    atualizarCapa();
    ligarCarrossel();
  }

  /* Carrossel "Mais produtos": card do meio em destaque, arrastar com o mouse com inércia */
  let carrosselCtl = null, carrosselRaf = 0;
  function ligarCarrossel() {
    if (carrosselCtl) carrosselCtl.abort();
    const tr = $(".mais-trilho");
    if (!tr) return;
    carrosselCtl = new AbortController();
    const sinal = carrosselCtl.signal;
    const op = { signal: sinal, passive: true };
    const cards = $$(".mini-card", tr);
    const pinta = () => {
      carrosselRaf = 0;
      const sobra = tr.scrollWidth - tr.clientWidth > 4;
      tr.classList.toggle("rola", sobra);
      if (!sobra || calmo()) { cards.forEach(c => c.style.removeProperty("--destaque")); return; }
      const r = tr.getBoundingClientRect(), meio = r.left + r.width / 2;
      cards.forEach(c => {
        const b = c.getBoundingClientRect();
        const dist = Math.min(Math.abs(b.left + b.width / 2 - meio) / b.width, 1);
        c.style.setProperty("--destaque", (1 - dist).toFixed(3));
      });
    };
    const agenda = () => { if (!carrosselRaf) carrosselRaf = requestAnimationFrame(pinta); };
    tr.addEventListener("scroll", agenda, op);
    window.addEventListener("resize", agenda, op);

    let ativo = false, moveu = false, x0 = 0, s0 = 0, ultX = 0, ultT = 0, vel = 0, inercia = 0;
    const encaixa = () => {
      const r = tr.getBoundingClientRect(), meio = r.left + r.width / 2;
      let menor = Infinity;
      cards.forEach(c => { const b = c.getBoundingClientRect(), d = b.left + b.width / 2 - meio; if (Math.abs(d) < Math.abs(menor)) menor = d; });
      if (isFinite(menor)) tr.scrollTo({ left: tr.scrollLeft + menor, behavior: "smooth" });
      setTimeout(() => tr.classList.toggle("arrastando", false), 450);
    };
    tr.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !tr.classList.contains("rola")) return;
      cancelAnimationFrame(inercia);
      ativo = true; moveu = false; x0 = ultX = e.clientX; s0 = tr.scrollLeft; ultT = performance.now(); vel = 0;
      e.preventDefault();
    }, { signal: sinal });
    window.addEventListener("pointermove", e => {
      if (!ativo) return;
      const dx = e.clientX - x0;
      if (!moveu && Math.abs(dx) > 5) { moveu = true; tr.classList.add("arrastando"); }
      if (!moveu) return;
      tr.scrollLeft = s0 - dx;
      const t = performance.now();
      vel = (e.clientX - ultX) / Math.max(t - ultT, 1);
      ultX = e.clientX; ultT = t;
    }, op);
    window.addEventListener("pointerup", () => {
      if (!ativo) return;
      ativo = false;
      if (!moveu) return;
      let v = -vel * 16;
      const solta = () => {
        v *= 0.92;
        tr.scrollLeft += v;
        if (Math.abs(v) > 0.6) inercia = requestAnimationFrame(solta); else encaixa();
      };
      inercia = requestAnimationFrame(solta);
    }, op);
    tr.addEventListener("click", e => { if (moveu) { e.preventDefault(); e.stopPropagation(); moveu = false; } }, { signal: sinal, capture: true });
    pinta();
  }


  function miniCardHTML(p, i) {
    const breve = p.status === "em-breve";
    const promo = infoPromo(p);
    const corpo = `
      <div class="mini-palco" data-t="${esc(p.tema || "escuro")}">
        ${p.fotos && p.fotos.length ? imgTag(p, 0, 'loading="lazy"', true) : `<svg class="silhueta" viewBox="0 0 200 220" aria-hidden="true"><path d="M74 18C80 30 90 36 100 36S120 30 126 18L160 32C168 35 174 41 177 49L190 86 160 98 152 82V197A7 7 0 0 1 145 204H55A7 7 0 0 1 48 197V82L40 98 10 86 23 49C26 41 32 35 40 32Z" fill="currentColor" fill-opacity=".07" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path d="M83 22C88 29 94 32 100 32S112 29 117 22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".6"/><path d="M15 72 43 83M185 72 157 83" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".45"/><path d="M48 186H152" fill="none" stroke="currentColor" stroke-width="3" opacity=".3"/></svg>`}
        <span class="selo mini-selo ${promo.ativa ? "promo" : (!breve && p.tipo === "pre-venda" ? "claro" : "")}">
          ${esc(promo.ativa ? promo.seloTexto : (breve ? T.colecao.emBreve : p.tipo === "pre-venda" ? T.produto.seloPreVenda : T.produto.seloProntaEntrega))}
        </span>
      </div>
      <div class="mini-info">
        <span class="mini-nome">${esc(p.nome)}</span>
        <span class="mini-preco js-mini-preco" data-id="${esc(p.id)}">
          ${breve ? "" : `${promo.original > 0 ? `<span class="preco-antigo" style="margin-right:4px">${dinheiro(promo.original)}</span>` : ""}${dinheiro(preco(p))}`}
        </span>
      </div>`;
    return `<li class="mini-card${breve ? " breve" : ""}" style="--i:${i}">${breve ? corpo : `<a href="#/p/${encodeURIComponent(p.id)}" class="mini-link">${corpo}</a>`}</li>`;
  }

  function atualizarCapa() {
    const capa = $(".capa");
    if (!capa) return;
    const p = porId(capa.dataset.id);
    if (!p) return;
    $(".js-capa-preco").textContent = dinheiro(preco(p));
    const nota = $(".js-capa-nota");
    const n = estoqueTotalLivre(p);
    if (situacao(p) === "encerrado") nota.textContent = p.tipo === "pre-venda" ? T.colecao.preVendaEncerrada : T.colecao.encerrado;
    else if (st.servidor.status === "ok" && n > 0 && n <= 10) nota.textContent = t(T.capa.ultimas, { n });
    else nota.textContent = prazo(p) ? t(T.capa.entregaPrevista, { prazo: prazo(p) }) : "";
  }

  function cardHTML(p, grande) {
    const K = T.colecao;
    if (p.status === "em-breve") {
      return `<li class="card card-breve js-revela"><div class="card-dentro">
        <div class="card-palco">
          <svg class="silhueta" viewBox="0 0 200 220" aria-hidden="true"><path d="M74 18C80 30 90 36 100 36S120 30 126 18L160 32C168 35 174 41 177 49L190 86 160 98 152 82V197A7 7 0 0 1 145 204H55A7 7 0 0 1 48 197V82L40 98 10 86 23 49C26 41 32 35 40 32Z" fill="currentColor" fill-opacity=".07" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path d="M83 22C88 29 94 32 100 32S112 29 117 22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".6"/><path d="M15 72 43 83M185 72 157 83" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".45"/><path d="M48 186H152" fill="none" stroke="currentColor" stroke-width="3" opacity=".3"/></svg>
          <div class="card-selos"><span class="selo"><span class="ponto" aria-hidden="true"></span>${esc(K.emBreve)}</span></div>
        </div>
        <div class="card-info"><div><p class="card-cat">${esc(p.categoria || "")}</p><p class="card-nome">${esc(p.nome)}</p></div></div>
        <p class="card-nota">${esc(resumoDe(p))} <a href="${esc(LOJA.instagram)}" target="_blank" rel="noopener">${esc(T.rodape.instagram)}</a></p>
      </div></li>`;
    }
    const temAlt = p.fotos && p.fotos.length > 1;
    const promo = infoPromo(p);
    return `<li class="card js-revela${grande ? " grande" : ""}${temAlt ? " tem-alt" : ""}" data-id="${esc(p.id)}" data-card-tema="${esc(p.tema || "escuro")}">
      <div class="card-palco">
        ${imgTag(p, 0, 'loading="lazy"')}
        ${temAlt ? imgTag(p, 1, 'class="alt" loading="lazy"', true) : ""}
        <div class="card-selos">
          <span class="selo js-selo"></span>
          ${promo.ativa ? `<span class="selo promo">${esc(promo.seloTexto)}</span>` : ""}
        </div>
        ${p.tamanhos && p.tamanhos.length ? `<div class="rapida js-rapida" role="group" aria-label="${esc(K.compraRapida)}: ${esc(p.nome)}">
          <p aria-hidden="true">${esc(K.compraRapida)}</p>
          ${p.tamanhos.map((x, i) => `<button type="button" data-acao="rapida" data-id="${esc(p.id)}" data-tam="${esc(x)}" style="--i:${i}">${esc(x)}</button>`).join("")}
        </div>` : ""}
      </div>
      <div class="card-info">
        <div><p class="card-cat">${esc(p.categoria || "")}</p><a class="card-link" href="#/p/${encodeURIComponent(p.id)}"><span class="card-nome">${esc(p.nome)}</span></a></div>
        <div class="card-preco-wrap">
          ${promo.original > 0 ? `<span class="preco-antigo" style="font-size:.78rem">${dinheiro(promo.original)}</span>` : ""}
          <p class="card-preco js-preco"></p>
          ${tagFreteGratisProduto(p)}
        </div>
      </div>
      <p class="card-nota js-nota"></p>
    </li>`;
  }

  function atualizarCard(card) {
    const p = porId(card.dataset.id);
    if (!p) return;
    const K = T.colecao;
    const sit = situacao(p);
    const selo = $(".js-selo", card), nota = $(".js-nota", card);
    $(".js-preco", card).textContent = dinheiro(preco(p));
    let txt = p.tipo === "pre-venda" ? T.produto.seloPreVenda : T.produto.seloProntaEntrega;
    let destaqueSelo = p.tipo === "pre-venda";
    nota.classList.remove("alerta");
    const padrao = prazo(p) ? t(K.notaPrazo, { prazo: prazo(p) }) : t(K.notaTamanhos, { tamanhos: p.tamanhos.join(", ") });
    if (sit === "encerrado") { txt = p.tipo === "pre-venda" ? K.preVendaEncerrada : K.encerrado; destaqueSelo = false; nota.textContent = K.notaEncerrado; }
    else if (st.servidor.status === "ok") {
      const n = estoqueTotalLivre(p);
      if (n <= 0 && naSacola(p.id) === 0) { txt = K.esgotado; destaqueSelo = false; nota.textContent = K.notaEsgotado; }
      else if (n > 0 && n <= 5) { nota.textContent = t(K.notaUltimas, { n }); nota.classList.add("alerta"); }
      else nota.textContent = padrao;
    } else nota.textContent = padrao;
    selo.textContent = txt;
    selo.className = "selo js-selo" + (destaqueSelo ? " claro" : "");
    estadoCarga($(".js-rapida", card), st.servidor.status === "carregando" && sit === "ativo");
    $$(".js-rapida button", card).forEach(b => {
      const x = b.dataset.tam;
      const ok = sit === "ativo" && st.servidor.status !== "carregando" && livre(p.id, x) > 0;
      b.setAttribute("aria-disabled", String(!ok));
    });
  }

  function compraRapida(btn) {
    const p = porId(btn.dataset.id);
    if (btn.getAttribute("aria-disabled") === "true") return avisar(st.servidor.status === "carregando" ? T.avisos.conferindo : t(T.avisos.semMais, { tam: btn.dataset.tam }));
    if (!colocarNaSacola(p, btn.dataset.tam)) return;
    voarParaSacola($("img:not(.alt)", btn.closest(".card-palco")));
    $$(".card[data-id]").forEach(atualizarCard);
  }

  function estadoCarga(el, carregando) {
    if (!el) return;
    el.classList.toggle("carregando", carregando);
    el.dataset.carga = carregando ? "carregando" : "pronto";
  }

  let observadorBarra;
  function telaProduto(main, id) {
    const p = porId(id);
    if (!p || p.status === "em-breve") return telaNada(main);
    const P = T.produto;
    aplicarTema(p.tema || temaGlobal());
    document.title = `${p.nome} | NP Store`;
    if (st.tamSel && st.tamSel.produto !== p.id) st.tamSel = null;
    const fotos = p.fotos && p.fotos.length ? p.fotos : [null];
    const pre = p.tipo === "pre-venda";
    const promo = infoPromo(p);
    const dataFim = pre && p.encerraEm && !isNaN(new Date(p.encerraEm).getTime()) ? new Date(p.encerraEm) : null;

    main.innerHTML = `
      <article class="produto" aria-labelledby="titulo-produto">
        <nav class="migalhas" aria-label="Você está em">
          <ol><li><a href="#/">${esc(P.migalhaLoja)}</a></li><li aria-current="page">${esc(p.nome)}</li></ol>
        </nav>

        <div class="galeria">
          <div class="galeria-trilho" id="trilho" tabindex="0">
            ${fotos.map((f, i) => `<figure>${f ? imgTag(p, i, i ? 'loading="lazy"' : 'fetchpriority="high"') : `<img src="${FOTO_VAZIA}" alt="">`}</figure>`).join("")}
          </div>
          ${fotos.length > 1 ? `
            <div class="pontos" aria-hidden="true">${fotos.map((f, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>
            <div class="galeria-miniaturas">
              ${fotos.map((f, i) => `<button type="button" class="mini" data-acao="foto" data-i="${i}" ${i === 0 ? 'aria-current="true"' : ""}>${imgTag(p, i, "", true)}</button>`).join("")}
            </div>` : ""}
        </div>

        <div class="produto-info">
          <div class="produto-selos">
            <span class="selo ${pre ? "claro" : ""}" id="p-selo">${esc(pre ? P.seloPreVenda : P.seloProntaEntrega)}</span>
            ${promo.ativa ? `<span class="selo promo">${esc(promo.seloTexto)}</span>` : ""}
            ${p.categoria ? `<span class="selo">${esc(p.categoria)}</span>` : ""}
          </div>
          <h1 class="produto-nome" id="titulo-produto">${esc(p.nome)}</h1>
          <div class="preco-destaque">
            ${promo.original > 0 ? `<p class="preco-antigo">De ${dinheiro(promo.original)}</p>` : ""}
            <p class="preco-valor"><strong id="p-preco">${dinheiro(preco(p))}</strong><span class="preco-pix">${esc(P.precoPix)}</span></p>
            <p class="preco-cartao" id="p-cartao"></p>
            ${tagFreteGratisProduto(p)}
          </div>
          ${resumoDe(p) ? `<p class="produto-resumo">${esc(resumoDe(p))}</p>` : ""}
          ${pre ? `<div class="infos"><dl>
              <div><dt>${esc(P.entregaPrevista)}</dt><dd id="p-prazo">${esc(prazo(p) || P.aDefinir)}</dd></div>
              <div><dt>${esc(dataFim ? P.preVendaEncerraEm : P.preVendaAte)}</dt><dd id="p-fim">${dataFim ? "" : esc(P.fimDoEstoque)}</dd></div>
            </dl></div>` : ""}

          <div class="tamanhos">
            <fieldset>
              <legend><span>${esc(P.tamanho)}</span></legend>
              <div class="tam-grade" id="tam-grade">
                ${p.tamanhos.map((x, i) => `<button type="button" class="tam" data-acao="tam" data-tam="${esc(x)}" aria-pressed="false" style="--i:${i}">${esc(x)}</button>`).join("")}
              </div>
              <p class="tam-nota" id="tam-nota" aria-live="polite"></p>
            </fieldset>
          </div>

          <div class="acoes-produto">
            <button type="button" class="btn btn-principal btn-larga js-ima" id="btn-add" data-acao="adicionar"><span class="btn-txt">${esc(P.adicionar)}</span></button>
            <button type="button" class="btn btn-vidro btn-larga" id="btn-ver-sacola" data-acao="abrir-sacola" hidden>${esc(P.verSacola)}</button>
          </div>

          <div class="sanfona">
            ${p.detalhes && p.detalhes.length ? `<details open><summary>${esc(P.detalhes)}</summary><div class="conteudo"><ul>${p.detalhes.map(d => `<li>${esc(d)}</li>`).join("")}</ul></div></details>` : ""}
            <details><summary>${esc(P.entregaPagamento)}</summary><div class="conteudo"><ul>
              <li>${esc(T.entrega.motoqueiroTitulo)}: ${p.freteGratisRMR ? "frete grátis na Região Metropolitana do Recife para esta camisa" : "Motoqueiro Fantasma na Grande Recife"}</li>
              <li>Correios para todo o Brasil — frete calculado automaticamente pelo CEP na entrega</li>
              <li>PIX automático ou cartão via Mercado Pago 💳</li>
            </ul></div></details>
          </div>
        </div>
      </article>
      <div class="barra-compra" id="barra-compra" aria-hidden="true">
        <div><p class="bc-preco" id="bc-preco">${dinheiro(preco(p))}</p><p class="bc-tam" id="bc-tam">${esc(P.escolhaTamanho)}</p></div>
        <button type="button" class="btn btn-principal" data-acao="adicionar" tabindex="-1">${esc(P.adicionarCurto)}</button>
      </div>`;

    const trilho = $("#trilho");
    trilho.addEventListener("scroll", () => {
      const i = Math.round(trilho.scrollLeft / trilho.clientWidth);
      $$(".mini").forEach((m, k) => { if (k === i) m.setAttribute("aria-current", "true"); else m.removeAttribute("aria-current"); });
      $$(".pontos i").forEach((d, k) => d.classList.toggle("on", k === i));
    }, { passive: true });

    if (dataFim) {
      const fim = $("#p-fim");
      const tic = () => {
        const ms = dataFim - Date.now();
        if (ms <= 0) { fim.textContent = T.colecao.preVendaEncerrada; clearInterval(relogio); atualizarProduto(); return; }
        const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
        const vals = [String(d), String(h).padStart(2, "0"), String(m).padStart(2, "0"), String(s).padStart(2, "0")];
        let caixa = fim.querySelector(".contagem");
        if (!caixa) {
          fim.innerHTML = `<span class="contagem">${["dias", "horas", "min", "seg"].map(u => `<span><b></b><small>${u}</small></span>`).join("")}</span>`;
          caixa = fim.querySelector(".contagem");
        }
        $$("b", caixa).forEach((b, i) => {
          if (b.textContent === vals[i]) return;
          b.textContent = vals[i];
          b.classList.toggle("troca", false); void b.offsetWidth; b.classList.add("troca");
        });
      };
      tic();
      relogio = setInterval(tic, 1000);
    }

    if (observadorBarra) observadorBarra.disconnect();
    observadorBarra = new IntersectionObserver(([e]) => {
      const barra = $("#barra-compra");
      if (!barra) return;
      const mostrar = !e.isIntersecting && e.boundingClientRect.top < 0;
      barra.classList.toggle("on", mostrar);
      document.body.classList.toggle("com-barra", mostrar && innerWidth < 960);
    });
    observadorBarra.observe($("#btn-add"));
    atualizarProduto();
  }

  function atualizarProduto() {
    const p = porId(rota().id);
    if (!p || !$("#tam-grade")) return;
    const P = T.produto, sit = situacao(p), carregando = st.servidor.status === "carregando";
    let baixo = false;
    estadoCarga($("#tam-grade"), carregando && sit === "ativo");
    $$(".tam", $("#tam-grade")).forEach(b => {
      const x = b.dataset.tam, resta = livre(p.id, x);
      const esgotado = !carregando && (resta <= 0 || sit !== "ativo");
      b.classList.toggle("carregando", carregando && sit === "ativo");
      b.setAttribute("aria-disabled", String(esgotado || carregando));
      const sel = st.tamSel && st.tamSel.produto === p.id && st.tamSel.tamanho === x && !esgotado;
      b.setAttribute("aria-pressed", String(!!sel));
      let badge = $(".tam-resta", b);
      if (!carregando && !esgotado && resta <= 3 && isFinite(resta)) {
        baixo = true;
        if (!badge) { badge = document.createElement("span"); badge.className = "tam-resta"; badge.setAttribute("aria-hidden", "true"); b.appendChild(badge); }
        badge.textContent = resta;
      } else if (badge) badge.remove();
    });
    const nota = $("#tam-nota");
    nota.classList.remove("alerta");
    if (sit === "encerrado") { nota.textContent = p.tipo === "pre-venda" ? P.preVendaEncerrada : P.vendasEncerradas; nota.classList.add("alerta"); }
    else if (carregando) nota.textContent = P.conferindo;
    else if (st.servidor.status === "ok" && estoqueTotalLivre(p) <= 0) { nota.textContent = P.esgotado; nota.classList.add("alerta"); }
    else if (baixo) { nota.textContent = P.ultimasUnidades; nota.classList.add("alerta"); }
    else nota.textContent = st.tamSel ? t(P.tamanhoEscolhido, { tam: st.tamSel.tamanho }) : "";

    const add = $("#btn-add"), fechado = sit !== "ativo";
    add.disabled = fechado;
    if (!add.classList.contains("feito")) $(".btn-txt", add).textContent = fechado ? P.indisponivel : P.adicionar;
    $("#p-preco").textContent = dinheiro(preco(p));
    $("#p-cartao").textContent = taxaPct() > 0 ? t(P.precoCartao, { valor: dinheiro(comTaxa(preco(p))) }) : "";
    $("#btn-ver-sacola").hidden = naSacola(p.id) === 0;
  }

  function escolherTamanho(btn) {
    const p = porId(rota().id);
    if (btn.getAttribute("aria-disabled") === "true") return avisar(t(T.avisos.tamanhoEsgotado, { tam: btn.dataset.tam }));
    st.tamSel = { produto: p.id, tamanho: btn.dataset.tam };
    atualizarProduto();
  }

  function colocarNaSacola(p, x) {
    const A = T.avisos;
    if (!p || situacao(p) !== "ativo") { avisar(A.fechado); return false; }
    if (livre(p.id, x) <= 0) { avisar(t(A.semMais, { tam: x })); return false; }
    const item = st.sacola.find(i => i.produto === p.id && i.tamanho === x);
    if (item) item.qtd++; else st.sacola.push({ produto: p.id, tamanho: x, qtd: 1 });
    salvarSacola();
    st.cacheCobrancas = {};
    atualizarContador(true);
    avisar(t(A.naSacola, { nome: p.nome, tam: x, n: pecas(qtdSacola()) }));
    return true;
  }

  function adicionar() {
    const p = porId(rota().id);
    if (!st.tamSel) { avisar(T.avisos.escolhaTamanho); return; }
    if (!colocarNaSacola(p, st.tamSel.tamanho)) return;
    voarParaSacola($("#trilho figure:first-child img"));
    st.tamSel = null;
    atualizarProduto();
  }

  function voarParaSacola(fonte) {
    if (calmo() || !fonte) return;
    const alvo = $("#sacola-btn"), fr = fonte.getBoundingClientRect(), b = alvo.getBoundingClientRect();
    const w = Math.min(fr.width, 200), h = Math.min(fr.height, 220);
    const clone = document.createElement("img");
    clone.src = fonte.currentSrc || fonte.src; clone.className = "voando";
    Object.assign(clone.style, { left: `${fr.left}px`, top: `${fr.top}px`, width: `${w}px`, height: `${h}px` });
    document.body.appendChild(clone);
    clone.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${b.left - fr.left}px, ${b.top - fr.top}px) scale(.08)`, opacity: .3 }
    ], { duration: 700, easing: "cubic-bezier(.5,0,.15,1)" }).onfinish = () => clone.remove();
  }

  function abrirSacola() {
    desenharSacola();
    const s = $("#sacola"), v = $("#veu");
    s.hidden = false; v.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => { s.classList.add("on"); v.classList.add("on"); });
  }
  function fecharSacola() {
    const s = $("#sacola"), v = $("#veu");
    if (s.hidden) return;
    s.classList.remove("on"); v.classList.remove("on");
    document.body.style.overflow = "";
    setTimeout(() => { s.hidden = true; v.hidden = true; }, 400);
  }

  function linhaItemHTML(i, idx, compacto) {
    const p = porId(i.produto);
    if (!p) return "";
    const S = T.sacola, foto = `<div class="item-foto" data-t="${esc(p.tema || "escuro")}">${imgTag(p, 0, "", true)}</div>`;
    const tam = t(S.tamanho, { tam: i.tamanho });
    if (compacto) return `<li>${foto}<div><p class="r-nome">${esc(p.nome)}</p><p class="r-meta">${esc(tam)}, ${i.qtd} × ${dinheiro(preco(p))}</p></div><p class="r-preco">${dinheiro(i.qtd * preco(p))}</p></li>`;
    return `<li class="item" data-idx="${idx}">${foto}<div><p class="item-nome">${esc(p.nome)}</p><p class="item-meta">${esc(tam)}</p><div class="item-linha"><div class="qtd"><button type="button" data-acao="menos" data-idx="${idx}">−</button><output>${i.qtd}</output><button type="button" data-acao="mais" data-idx="${idx}">+</button></div><p class="item-preco">${dinheiro(i.qtd * preco(p))}</p></div><button type="button" class="link-btn item-remover" data-acao="remover" data-idx="${idx}">${esc(S.remover)}</button></div></li>`;
  }

  function desenharSacola() {
    const S = T.sacola, corpo = $("#sacola-corpo"), pe = $("#sacola-pe");
    if (!st.sacola.length) {
      corpo.innerHTML = `<div class="sacola-vazia"><p>${esc(S.vazia)}</p><a class="btn btn-principal" href="#/" data-acao="fechar-sacola">${esc(S.verColecao)}${ICONES.seta}</a></div>`;
      pe.hidden = true; return;
    }
    pe.hidden = false;
    corpo.innerHTML = `<ul class="lista-itens">${st.sacola.map((i, k) => linhaItemHTML(i, k)).join("")}</ul>`;
    pe.innerHTML = `<div class="total-linha"><span>${esc(t(S.subtotal, { n: pecas(qtdSacola()) }))}</span><strong>${dinheiro(subtotal())}</strong></div><a class="btn btn-principal btn-larga" href="#/finalizar/dados">${esc(S.finalizar)}${ICONES.seta}</a>`;
    carregarImagens(corpo);
  }

  function mudarQtd(idx, delta) {
    const i = st.sacola[idx];
    if (!i) return;
    if (delta > 0 && livre(i.produto, i.tamanho) <= 0) return avisar(t(T.avisos.semMais, { tam: i.tamanho }));
    i.qtd += delta;
    if (i.qtd <= 0) st.sacola.splice(idx, 1);
    salvarSacola(); st.cacheCobrancas = {}; desenharSacola(); atualizarContador(true);
  }

  function telaFinalizar(main, etapa) {
    aplicarTema(temaGlobal());
    const K = T.checkout;
    if (!st.sacola.length) {
      main.innerHTML = `<section class="vazio-tela"><h1>${esc(K.sacolaVazia)}</h1><a class="btn btn-principal" href="#/">${esc(T.sacola.verColecao)}</a></section>`;
      return;
    }
    main.innerHTML = `<div class="checkout"><section><h1>${esc(K.titulo)}</h1><div class="painel" id="etapa"></div></section><aside class="resumo" id="resumo"></aside></div>`;
    desenharResumo();
    const box = $("#etapa");
    if (etapa === "entrega") etapaEntrega(box);
    else if (etapa === "pagamento") etapaPagamento(box);
    else etapaDados(box);
  }

  function desenharResumo() {
    const el = $("#resumo");
    if (!el) return;
    const K = T.checkout, naPag = rota().etapa === "pagamento";
    const freteLbl = st.entrega ? (st.entrega.gratis ? "Grátis" : dinheiro(freteValor())) : "";
    el.innerHTML = `<div class="resumo-cab"><h2>${esc(K.resumo)}</h2><button type="button" class="link-btn" data-acao="abrir-sacola">${esc(K.editar)}</button></div>
      <ul class="resumo-lista">${st.sacola.map((i, k) => linhaItemHTML(i, k, true)).join("")}</ul>
      <div class="resumo-tot">
        <div><span>${esc(K.subtotal)}</span><span>${dinheiro(subtotal())}</span></div>
        ${st.entrega ? `<div><span>${esc(st.entrega.titulo)}</span><span>${esc(freteLbl)}</span></div>` : ""}
        ${st.pagamento === "card" && naPag ? `<div><span>Taxa cartão (${taxaTexto()})</span><span>+ ${dinheiro(taxa())}</span></div>` : ""}
        <div class="grande"><span>${esc(K.total)}</span><span>${dinheiro(naPag ? total() : baseComFrete())}</span></div>
      </div>`;
    carregarImagens(el);
  }

  function etapaDados(box) {
    const K = T.checkout, c = st.cliente;
    box.innerHTML = `<form class="form" id="form-dados"><h2>${esc(K.dadosTitulo)}</h2>
      <p class="nota">Preencha seus dados para o registro do pedido e acompanhamento 📱</p>
      <div class="campo"><label>${esc(K.nome)}</label><input id="nome" required value="${esc(c.nome || "")}"></div>
      <div class="campo"><label>${esc(K.whatsapp)}</label><input id="zap" required value="${esc(c.zap || "")}"></div>
      <div class="navega"><a class="link-btn" href="#/">${esc(K.voltarLoja)}</a><button type="submit" class="btn btn-principal">${esc(K.continuar)}${ICONES.seta}</button></div></form>`;
    $("#form-dados").addEventListener("submit", e => {
      e.preventDefault();
      st.cliente.nome = $("#nome").value.trim();
      st.cliente.zap = $("#zap").value.trim();
      guarda.gravar("sc-cliente", st.cliente, ss);
      location.hash = "#/finalizar/entrega";
    });
  }

  function etapaEntrega(box) {
    const K = T.checkout, c = st.cliente;
    const gratisItem = sacolaTemFreteGratisRMR();

    box.innerHTML = `<form class="form" id="form-entrega">
      <h2>${esc(K.entregaTitulo)}</h2>
      <p class="nota">${gratisItem ? "Motoqueiro Fantasma com frete grátis na Região Metropolitana do Recife para os itens selecionados" : "Informe seu endereço para calcular o frete antes de ir para o pagamento 📍"}</p>
      <div class="linha-2"><div class="campo"><label>CEP</label><input id="cep" value="${esc(c.cep || "")}"></div><div class="campo"><label>Rua *</label><input id="rua" required value="${esc(c.rua || "")}"></div></div>
      <div class="linha-2"><div class="campo"><label>Número *</label><input id="numero" required value="${esc(c.numero || "")}"></div><div class="campo"><label>Complemento</label><input id="comp" value="${esc(c.comp || "")}"></div></div>
      <div class="linha-2"><div class="campo"><label>Bairro *</label><input id="bairro" required value="${esc(c.bairro || "")}"></div><div class="campo"><label>Cidade *</label><input id="cidade" required value="${esc(c.cidade || "Recife")}"></div></div>
      <div class="linha-2"><div class="campo"><label>UF *</label><input id="estado" required maxlength="2" value="${esc(c.estado || "PE")}"></div><div class="campo" id="wrap-cpf" hidden><label>CPF (Correios) *</label><input id="cpf" value="${esc(c.cpf || "")}"></div></div>
      <div id="frete-status-box"></div>
      <div class="navega"><a class="link-btn" href="#/finalizar/dados">${esc(K.voltar)}</a><button type="submit" class="btn btn-principal">${esc(K.irPagamento)}${ICONES.seta}</button></div></form>`;

    const upd = () => {
      const fr = calcularFrete($("#cidade").value, $("#estado").value);
      st.entrega = fr;
      guarda.gravar("sc-entrega", fr, ss);
      desenharResumo();
      $("#wrap-cpf").hidden = !(fr && fr.exigeCpf);
      if (!fr) {
        $("#frete-status-box").innerHTML = "";
        return;
      }
      if (fr.gratis) {
        $("#frete-status-box").innerHTML = `
          <div class="frete-resumo-box gratis">
            <div class="frete-resumo-topo">
              <span class="frete-resumo-tag">Motoqueiro Fantasma • Frete grátis</span>
              <strong>Grátis (R$ 0,00)</strong>
            </div>
            <span class="opcao-titulo">${esc(fr.titulo)}</span>
            <span class="opcao-desc">${esc(fr.desc)}</span>
          </div>`;
      } else {
        $("#frete-status-box").innerHTML = `
          <div class="frete-resumo-box">
            <div class="frete-resumo-topo">
              <span class="opcao-titulo">${esc(fr.titulo)}</span>
              <strong>${dinheiro(fr.valor)}</strong>
            </div>
            <span class="opcao-desc">${esc(fr.desc)}</span>
          </div>`;
      }
    };

    $("#cep").addEventListener("blur", async () => {
      const cep = $("#cep").value.replace(/\D/g, "");
      if (cep.length === 8) {
        const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then(x => x.json()).catch(() => null);
        if (r && !r.erro) { $("#rua").value = r.logradouro; $("#bairro").value = r.bairro; $("#cidade").value = r.localidade; $("#estado").value = r.uf; upd(); }
      }
    });
    $("#cidade").addEventListener("input", upd); $("#estado").addEventListener("input", upd); upd();

    $("#form-entrega").addEventListener("submit", e => {
      e.preventDefault();
      Object.assign(st.cliente, { cep: $("#cep").value, rua: $("#rua").value, numero: $("#numero").value, comp: $("#comp").value, bairro: $("#bairro").value, cidade: $("#cidade").value, estado: $("#estado").value.toUpperCase(), cpf: $("#cpf").value });
      st.entrega = calcularFrete(st.cliente.cidade, st.cliente.estado);
      guarda.gravar("sc-cliente", st.cliente, ss);
      guarda.gravar("sc-entrega", st.entrega, ss);
      st.txid = "LJ" + Math.random().toString(36).substring(2, 8).toUpperCase();
      guarda.gravar("sc-txid", st.txid, ss);
      st.cobranca = null;
      st.cacheCobrancas = {};
      st.iniciouAcaoPagamento = false;
      st.escapeAberto = false;
      st.comprovante = null;
      location.hash = "#/finalizar/pagamento";
    });
  }

  async function checarEConcluirEmUmPasso(mostrarOverlaySeAindaNaoAberto = false) {
    if (rota().nome !== "finalizar" || rota().etapa !== "pagamento" || st.salvandoPedido || !st.cobranca) return false;
    st.salvandoPedido = true;

    const snapshotSacola = st.sacola.map(i => ({ produto: i.produto, tamanho: i.tamanho, qtd: i.qtd, tipo: (porId(i.produto) || {}).tipo }));
    const snapshotResumo = st.sacola.map(i => { const p = porId(i.produto); return `${i.qtd}x ${p ? p.nome : i.produto} (${i.tamanho})`; });
    const snapshotFotoProd = st.sacola[0] ? st.sacola[0].produto : "";
    const snapshotTotal = total();
    const snapshotPag = st.pagamento;
    const snapshotEntrega = st.entrega ? st.entrega.planilha : "MOTOQUEIRO FANTASMA";

    try {
      const r = await chamar({
        action: "verificarEConfirmarPedido",
        txid: st.txid,
        paymentId: st.cobranca.paymentId || "",
        valorEsperado: snapshotTotal,
        cliente: st.cliente,
        itens: snapshotSacola,
        frete: snapshotEntrega,
        freteTipo: st.entrega ? st.entrega.tipo : "motoqueiro",
        freteValor: freteValor(),
        pagamento: snapshotPag,
        total: snapshotTotal
      }, { tempo: 25000, tentativas: 1 });

      if (r && r.pago && r.status === "sucesso") {
        pararRadarMP();
        if (mostrarOverlaySeAindaNaoAberto && !$("#mp-overlay-box")) {
          abrirOverlayPagamento("Pagamento confirmado!");
        }
        atualizarPassosOverlay(2);
        await espera(260);
        atualizarPassosOverlay(3);
        await espera(260);

        const idGerado = r.orderId || st.txid;
        guarda.gravar("sc-ultimo", {
          id: idGerado,
          itens: snapshotResumo,
          total: r.total ?? snapshotTotal,
          pagamento: snapshotPag,
          entrega: snapshotEntrega,
          produtoFoto: snapshotFotoProd,
          manual: false
        }, ss);
        st.sacola = [];
        salvarSacola();
        st.txid = null;
        st.cobranca = null;
        st.cacheCobrancas = {};
        st.iniciouAcaoPagamento = false;
        st.comprovante = null;
        guarda.apagar("sc-txid", ss);
        fecharOverlayPagamento();
        location.hash = `#/pedido/${encodeURIComponent(idGerado)}`;
        buscarEstoque(true);
        return true;
      }
    } catch (e) {}

    st.salvandoPedido = false;
    return false;
  }

  async function enviarPedidoComComprovante() {
    if (st.salvandoPedido) return;
    if (!st.comprovante || !st.comprovante.base64) {
      return avisar("Selecione ou tire uma foto do comprovante antes de enviar.");
    }

    st.salvandoPedido = true;
    pararRadarMP();

    const btn = $("#btn-enviar-escape");
    const txtBtn = btn ? $(".btn-txt", btn) : null;
    if (btn) btn.disabled = true;
    if (txtBtn) txtBtn.textContent = "Enviando comprovante...";

    const snapshotSacola = st.sacola.map(i => ({ produto: i.produto, tamanho: i.tamanho, qtd: i.qtd, tipo: (porId(i.produto) || {}).tipo }));
    const snapshotResumo = st.sacola.map(i => { const p = porId(i.produto); return `${i.qtd}x ${p ? p.nome : i.produto} (${i.tamanho})`; });
    const snapshotFotoProd = st.sacola[0] ? st.sacola[0].produto : "";
    const snapshotTotal = total();
    const snapshotPag = st.pagamento;
    const snapshotEntrega = st.entrega ? st.entrega.planilha : "MOTOQUEIRO FANTASMA";

    try {
      const r = await chamar({
        action: "pedidoManualComprovante",
        txid: st.txid,
        cliente: st.cliente,
        itens: snapshotSacola,
        frete: snapshotEntrega,
        freteTipo: st.entrega ? st.entrega.tipo : "motoqueiro",
        freteValor: freteValor(),
        pagamento: snapshotPag,
        total: snapshotTotal,
        comprovante: st.comprovante
      }, { tempo: 35000, tentativas: 2 });

      if (r && r.status === "sucesso") {
        const idGerado = r.orderId || st.txid;
        guarda.gravar("sc-ultimo", {
          id: idGerado,
          itens: snapshotResumo,
          total: r.total ?? snapshotTotal,
          pagamento: snapshotPag,
          entrega: snapshotEntrega,
          produtoFoto: snapshotFotoProd,
          manual: true
        }, ss);
        st.sacola = [];
        salvarSacola();
        st.txid = null;
        st.cobranca = null;
        st.cacheCobrancas = {};
        st.comprovante = null;
        guarda.apagar("sc-txid", ss);
        location.hash = `#/pedido/${encodeURIComponent(idGerado)}`;
        buscarEstoque(true);
      } else {
        st.salvandoPedido = false;
        if (btn) btn.disabled = false;
        if (txtBtn) txtBtn.textContent = "Enviar comprovante e concluir pedido";
        avisar((r && r.detalhe) || "Não foi possível enviar o comprovante agora.");
      }
    } catch (err) {
      st.salvandoPedido = false;
      if (btn) btn.disabled = false;
      if (txtBtn) txtBtn.textContent = "Enviar comprovante e concluir pedido";
      avisar("Erro de conexão ao enviar comprovante. Tente novamente.");
    }
  }

  function iniciarRadarMP() {
    pararRadarMP();
    radarMpTimer = setInterval(() => {
      checarEConcluirEmUmPasso(true);
    }, 3500);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && rota().nome === "finalizar" && rota().etapa === "pagamento" && st.cobranca) {
      if (st.iniciouAcaoPagamento && !$("#mp-overlay-box")) {
        abrirOverlayPagamento("Verificando seu pagamento...");
      }
      checarEConcluirEmUmPasso(true);
    }
  });

  function renderizarAbaEscape() {
    const box = $("#escape-container");
    if (!box) return;
    const valAtual = total();
    const temAnexo = !!(st.comprovante && st.comprovante.base64);

    box.innerHTML = `
      <div class="escape-box">
        <button type="button" class="escape-toggle" data-acao="toggle-escape" aria-expanded="${st.escapeAberto}">
          <span>⚠️ Teve problema no pagamento automático? Enviar comprovante</span>
          <span>${st.escapeAberto ? "▲" : "▼"}</span>
        </button>
        ${st.escapeAberto ? `
        <div class="escape-corpo">
          <p class="nota">Se o QR Code ou o checkout automático falhar, pague por uma das opções de contingência abaixo e anexe o comprovante para registrarmos seu pedido:</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            ${PIX_ESTATICO_DISPONIVEL ? `<button type="button" class="btn btn-vidro" data-acao="copiar-pix-escape">Copiar PIX contingência (${dinheiro(baseComFrete())})</button>` : ""}
            ${LOJA.mercadoPago ? `<a class="btn btn-vidro" href="${esc(LOJA.mercadoPago)}" target="_blank" rel="noopener">Abrir link Mercado Pago (${dinheiro(valAtual)})</a>` : ""}
          </div>
          <label class="escape-drop ${temAnexo ? "ok" : ""}" for="inp-comprovante">
            <input id="inp-comprovante" type="file" accept="image/*,application/pdf" hidden>
            <strong>${temAnexo ? `✅ Comprovante anexado: ${esc(st.comprovante.nome)}` : "📎 Clique aqui para anexar a foto ou PDF do comprovante"}</strong>
            <span class="nota">${temAnexo ? "Clique novamente se quiser trocar o arquivo" : "Formatos aceitos: JPG, PNG ou PDF (até 6 MB)"}</span>
          </label>
          <button type="button" id="btn-enviar-escape" class="btn btn-principal btn-larga" data-acao="enviar-escape" ${temAnexo ? "" : "disabled"}>
            <span class="btn-txt">Enviar comprovante e concluir pedido</span>${ICONES.seta}
          </button>
        </div>` : ""}
      </div>`;

    const inp = $("#inp-comprovante");
    if (inp) {
      inp.addEventListener("change", async e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          avisar("Processando comprovante... ⏳");
          st.comprovante = await prepararComprovanteArquivo(file);
          avisar("Comprovante pronto para envio ✅");
          renderizarAbaEscape();
        } catch (err) {
          st.comprovante = null;
          avisar(err.message || "Arquivo inválido.");
          renderizarAbaEscape();
        }
      });
    }
  }

  function renderizarCobrancaNaTela(el, r) {
    if (r.metodo === "pix") {
      const svgQr = qrSvg(r.qrCode);
      const imgQrHtml = svgQr
        ? `<div class="qr" role="img" aria-label="QR Code PIX de ${dinheiro(r.total)}">${svgQr}</div>`
        : (r.qrBase64 ? `<div class="qr"><img src="data:image/png;base64,${r.qrBase64}" alt="QR Code PIX"></div>` : "");

      el.innerHTML = `
        <div class="pag-caixa">
          <div class="pix-grade">
            ${imgQrHtml}
            <div style="display:grid;gap:6px">
              <p class="nota">Total do PIX com frete incluso ⚡</p>
              <p class="valor-grande">${dinheiro(r.total)}</p>
              <p class="nota">Escaneie o QR Code ou clique abaixo para copiar e colar no aplicativo do seu banco 📱</p>
            </div>
          </div>
          <button type="button" id="btn-copiar-pix" class="btn btn-principal btn-larga" data-acao="copiar-pix">
            <span class="btn-txt">Copiar PIX (${dinheiro(r.total)})</span>
          </button>
          <div class="mp-radar-pill">
            <i class="mp-radar-dot" aria-hidden="true"></i>
            <span id="mp-radar-status">Aguardando confirmação automática do pagamento...</span>
          </div>
        </div>`;
    } else {
      el.innerHTML = `
        <div class="pag-caixa">
          <p class="nota">Total no cartão com frete e taxa de ${taxaTexto()} 💳</p>
          <p class="valor-grande">${dinheiro(r.total)}</p>
          <p class="nota">Clique abaixo para abrir o Mercado Pago com o valor exato travado 🔒</p>
          <button type="button" id="btn-abrir-mp" class="btn btn-principal btn-larga" data-acao="abrir-mp">
            <span class="btn-txt">Pagar no Mercado Pago (${dinheiro(r.total)})</span>${ICONES.seta}
          </button>
          <div class="mp-radar-pill">
            <i class="mp-radar-dot" aria-hidden="true"></i>
            <span id="mp-radar-status">Aguardando confirmação automática do pagamento...</span>
          </div>
        </div>`;
    }
  }

  function mostrarLoaderPagamento(el, metodo) {
    pararLoaderAnim();
    const ehCard = metodo === "card";
    const etapas = ehCard
      ? [
          { pct: 24, txt: "Conectando ao checkout seguro do Mercado Pago..." },
          { pct: 58, txt: "Validando estoque, frete e taxa do cartão..." },
          { pct: 85, txt: "Travando o valor exato do seu pedido..." },
          { pct: 95, txt: "Finalizando link de pagamento..." }
        ]
      : [
          { pct: 26, txt: "Conectando à API PIX do Mercado Pago..." },
          { pct: 60, txt: "Validando itens e frete do pedido..." },
          { pct: 86, txt: "Gerando QR Code e chave copia e cola..." },
          { pct: 95, txt: "Preparando validação automática..." }
        ];

    el.innerHTML = `
      <div class="mp-loader-card">
        <div class="mp-loader-topo">
          <span class="mp-loader-etapa" id="mp-load-txt">${esc(etapas[0].txt)}</span>
          <span class="mp-loader-pct" id="mp-load-pct">${etapas[0].pct}%</span>
        </div>
        <div class="mp-barra-trilho">
          <div class="mp-barra-fill ${ehCard ? "azul-mp" : ""}" id="mp-load-bar" style="width:${etapas[0].pct}%"></div>
        </div>
        <div class="mp-skeleton-row">
          <div class="mp-skel-box" style="height:84px"></div>
          <div style="display:grid;gap:8px">
            <div class="mp-skel-box" style="height:14px;width:55%"></div>
            <div class="mp-skel-box" style="height:26px;width:45%"></div>
            <div class="mp-skel-box" style="height:12px;width:85%"></div>
          </div>
        </div>
      </div>`;

    let passo = 0;
    loaderAnimTimer = setInterval(() => {
      passo++;
      if (passo >= etapas.length) return;
      const txtEl = $("#mp-load-txt");
      const pctEl = $("#mp-load-pct");
      const barEl = $("#mp-load-bar");
      if (!txtEl || !pctEl || !barEl) {
        pararLoaderAnim();
        return;
      }
      txtEl.textContent = etapas[passo].txt;
      pctEl.textContent = etapas[passo].pct + "%";
      barEl.style.width = etapas[passo].pct + "%";
    }, 1400);
  }

  async function gerarCobrancaAtual(el, forcarNovo = false) {
    pararRadarMP();
    pararLoaderAnim();

    const metodoSolicitado = st.pagamento;
    const seqAtual = ++geracaoSeq;
    const chaveCache = `${st.txid}:${metodoSolicitado}:${total().toFixed(2)}`;

    if (!forcarNovo && st.cacheCobrancas[chaveCache]) {
      st.cobranca = st.cacheCobrancas[chaveCache];
      renderizarCobrancaNaTela(el, st.cobranca);
      iniciarRadarMP();
      return;
    }

    st.cobranca = null;
    mostrarLoaderPagamento(el, metodoSolicitado);

    const snapshotSacola = st.sacola.map(i => ({ produto: i.produto, tamanho: i.tamanho, qtd: i.qtd, tipo: (porId(i.produto) || {}).tipo }));
    const snapshotEntrega = st.entrega ? st.entrega.planilha : "MOTOQUEIRO FANTASMA";

    try {
      const r = await chamar({
        action: "criarCobrancaMP",
        txid: st.txid,
        cliente: st.cliente,
        itens: snapshotSacola,
        frete: snapshotEntrega,
        freteTipo: st.entrega ? st.entrega.tipo : "motoqueiro",
        freteValor: freteValor(),
        pagamento: metodoSolicitado
      }, { tempo: 25000, tentativas: 2 });

      if (seqAtual !== geracaoSeq || st.pagamento !== metodoSolicitado) return;

      pararLoaderAnim();

      if (r.status !== "sucesso") {
        el.innerHTML = `<div class="pag-caixa"><p class="nota" style="color:var(--coral)">${esc(r.detalhe || "Não foi possível gerar a cobrança agora.")}</p><button type="button" class="btn btn-principal" data-acao="regerar-mp">Tentar novamente</button></div>`;
        return;
      }

      st.cacheCobrancas[chaveCache] = r;
      st.cobranca = r;
      renderizarCobrancaNaTela(el, r);
      iniciarRadarMP();
    } catch (err) {
      if (seqAtual !== geracaoSeq || st.pagamento !== metodoSolicitado) return;
      pararLoaderAnim();
      el.innerHTML = `<div class="pag-caixa"><p class="nota" style="color:var(--coral)">Erro de conexão com o Mercado Pago: ${esc(err.message || "tente novamente")}</p><button type="button" class="btn btn-principal" data-acao="regerar-mp">Tentar novamente</button></div>`;
    }
  }

  function etapaPagamento(box) {
    const K = T.checkout, temPix = pixDisponivel();
    if (!temPix) st.pagamento = "card";
    if (!st.txid) {
      st.txid = "LJ" + Math.random().toString(36).substring(2, 8).toUpperCase();
      guarda.gravar("sc-txid", st.txid, ss);
    }

    box.innerHTML = `<div class="form" id="form-pag"><h2>${esc(K.pagamentoTitulo)}</h2>
      <fieldset class="opcoes">
        ${temPix ? `<label class="opcao"><input type="radio" name="pagamento" value="pix" ${st.pagamento === "pix" ? "checked" : ""}><span class="opcao-caixa"><span class="opcao-titulo">PIX</span><span class="opcao-desc">QR Code ou copia e cola com aprovação automática ⚡</span></span></label>` : ""}
        <label class="opcao"><input type="radio" name="pagamento" value="card" ${st.pagamento === "card" ? "checked" : ""}><span class="opcao-caixa"><span class="opcao-titulo">Cartão (+${taxaTexto()})</span><span class="opcao-desc">Mercado Pago com valor exato e aprovação automática 💳</span></span></label>
      </fieldset>
      <div id="pag-detalhe"></div>
      <div id="escape-container"></div>
      <div class="navega">
        <a class="link-btn" href="#/finalizar/entrega">${esc(K.voltar)}</a>
        <button type="button" class="btn btn-vidro" data-acao="checar-agora">Já paguei • Verificar agora</button>
      </div></div>`;

    const elDetalhe = $("#pag-detalhe");
    gerarCobrancaAtual(elDetalhe);
    renderizarAbaEscape();

    $$('input[name="pagamento"]').forEach(r => r.addEventListener("change", () => {
      st.pagamento = r.value;
      st.iniciouAcaoPagamento = false;
      desenharResumo();
      gerarCobrancaAtual(elDetalhe);
      renderizarAbaEscape();
    }));
  }

  function telaPedido(main, id) {
    aplicarTema(temaGlobal());
    document.title = `Pedido ${id} | NP Store`;
    const u = guarda.ler("sc-ultimo", ss);
    const meu = u && u.id === id ? u : null;
    const prodCamisa = meu && meu.produtoFoto ? porId(meu.produtoFoto) : listaCatalogo()[0];
    const ehManual = !!(meu && meu.manual);
    const msgZap = ehManual
      ? `Olá! Acabei de enviar o pedido *${id}* com comprovante na NP Store${meu ? ` (${meu.itens.join(", ")})` : ""}. Pode confirmar o recebimento?`
      : `Olá! Acabei de pagar o pedido *${id}* na NP Store${meu ? ` (${meu.itens.join(", ")})` : ""}. Quero acompanhar o andamento.`;
    const urlZap = `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(msgZap)}`;

    main.innerHTML = `
      <section class="confirmado-grid" aria-labelledby="titulo-ok">
        <div class="confirmado-card">
          <svg class="check" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><path d="M30 52l13 13 27-29"/></svg>
          <h1 id="titulo-ok">${ehManual ? "Pedido e comprovante enviados" : "Pagamento aprovado"}</h1>
          <p class="numero-pedido"><span>Número do pedido</span><strong>${esc(id)}</strong></p>
          ${meu ? `<div class="painel">
            <p><strong>Itens:</strong> ${esc(meu.itens.join(", "))}</p>
            <p><strong>Total:</strong> ${dinheiro(meu.total)} (${meu.pagamento === "pix" ? "PIX ⚡" : "Cartão 💳"})</p>
            <p><strong>Entrega:</strong> ${esc(meu.entrega)}</p>
          </div>` : ""}
          <p class="nota">${ehManual ? "Recebemos seu comprovante. Nossa equipe vai validar e te chamar no WhatsApp 📱" : "Seu pedido já foi registrado como pago na loja. Clique abaixo para acompanhar no WhatsApp 📱"}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;width:100%">
            <a class="btn btn-whats" href="${urlZap}" target="_blank" rel="noopener">WhatsApp da loja</a>
            <a class="btn btn-vidro" href="#/">Voltar para a loja</a>
          </div>
        </div>

        <div class="confirmado-palco">
          ${prodCamisa ? imgTag(prodCamisa, 0, 'alt="Camisa ' + esc(prodCamisa.nome) + '"') : ""}
          ${prodCamisa ? `<p class="confirmado-legenda">${esc(prodCamisa.nome)}</p>` : ""}
        </div>
      </section>
    `;
    if (meu && !calmo()) setTimeout(confete, 250);
  }

  function confete() {
    const cv = document.createElement("canvas");
    cv.className = "confete"; cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    const ctx = cv.getContext("2d");
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
    const cores = ["#FFFFFF", "#FFFFFF", "#D9D9DE", "#FFFFFF", "#E11D3A"];
    const ps = Array.from({ length: 120 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .35,
      vx: (Math.random() - .5) * 15, vy: -Math.random() * 14 - 5,
      w: 5 + Math.random() * 7, h: 7 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * .35,
      c: cores[Math.floor(Math.random() * cores.length)]
    }));
    const t0 = performance.now();
    const passo = agora => {
      const dt = (agora - t0) / 1000;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach(p => {
        p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - dt / 3.0);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (dt < 3.0) requestAnimationFrame(passo); else cv.remove();
    };
    requestAnimationFrame(passo);
  }

  function telaNada(main) {
    aplicarTema(temaGlobal());
    main.innerHTML = `<section class="vazio-tela"><h1>Página não encontrada</h1><a class="btn btn-principal" href="#/">Voltar à loja</a></section>`;
  }

  let pixTimer = null;
  let mpTimer = null;

  document.addEventListener("click", async e => {
    const alvo = e.target.closest("[data-acao]");
    if (!alvo) return;
    const acao = alvo.dataset.acao;
    if (acao === "tam") escolherTamanho(alvo);
    else if (acao === "adicionar") adicionar();
    else if (acao === "rapida") { e.preventDefault(); compraRapida(alvo); }
    else if (acao === "abrir-sacola") abrirSacola();
    else if (acao === "fechar-sacola") fecharSacola();
    else if (acao === "fechar-overlay") fecharOverlayPagamento();
    else if (acao === "mais") mudarQtd(+alvo.dataset.idx, +1);
    else if (acao === "menos") mudarQtd(+alvo.dataset.idx, -1);
    else if (acao === "remover") { st.sacola.splice(+alvo.dataset.idx, 1); salvarSacola(); st.cacheCobrancas = {}; desenharSacola(); atualizarContador(); }
    else if (acao === "ir-colecao") { e.preventDefault(); $("#colecao")?.scrollIntoView({ behavior: "smooth" }); }
    else if (acao === "foto") { const tr = $("#trilho"); tr.scrollTo({ left: tr.clientWidth * +alvo.dataset.i, behavior: "smooth" }); }
    else if (acao === "filtro") { guarda.gravar("sc-filtro", alvo.dataset.valor, ss); desenhar(rota()); }
    else if (acao === "regerar-mp") { const el = $("#pag-detalhe"); if (el) gerarCobrancaAtual(el, true); }
    else if (acao === "toggle-escape") { st.escapeAberto = !st.escapeAberto; renderizarAbaEscape(); }
    else if (acao === "enviar-escape") { await enviarPedidoComComprovante(); }
    else if (acao === "copiar-pix-escape") {
      const val = baseComFrete();
      const brCode = payloadPixEstatico(val);
      if (brCode && await copiarTextoSeguro(brCode)) {
        avisar(`PIX de contingência (${dinheiro(val)}) copiado ⚡ Pague e anexe o comprovante abaixo.`);
      }
    }
    else if (acao === "checar-agora") {
      if (!st.cobranca) return avisar("Aguarde a cobrança ser gerada.");
      abrirOverlayPagamento("Verificando seu pagamento...");
      const ok = await checarEConcluirEmUmPasso(false);
      if (!ok) {
        fecharOverlayPagamento();
        avisar("Ainda não recebemos a aprovação do Mercado Pago. Se já pagou e deu algum erro, use a aba abaixo para anexar o comprovante.");
      }
    }
    else if (acao === "copiar-pix") {
      if (!st.cobranca || !st.cobranca.qrCode) return;
      const val = st.cobranca.total;
      const ok = await copiarTextoSeguro(st.cobranca.qrCode);
      if (ok) {
        st.iniciouAcaoPagamento = true;
        const txtEl = $(".btn-txt", alvo);
        alvo.classList.add("feito");
        if (txtEl) txtEl.textContent = "Copiado";
        avisar(`PIX de ${dinheiro(val)} copiado ⚡ Pague no app do banco e aguarde nesta tela.`);
        clearTimeout(pixTimer);
        pixTimer = setTimeout(() => {
          if (document.contains(alvo)) {
            alvo.classList.remove("feito");
            if (txtEl) txtEl.textContent = `Copiar PIX (${dinheiro(val)})`;
          }
        }, 5000);
      } else {
        avisar("Não foi possível copiar automaticamente. Tente novamente.");
      }
    }
    else if (acao === "abrir-mp") {
      if (!st.cobranca || !st.cobranca.checkoutUrl) return;
      st.iniciouAcaoPagamento = true;
      const valCartao = st.cobranca.total;
      const txtEl = $(".btn-txt", alvo);
      const textoOriginal = txtEl ? txtEl.textContent : "";
      alvo.classList.add("azul");
      if (txtEl) txtEl.textContent = `Mercado Pago (${dinheiro(valCartao)})`;
      window.open(st.cobranca.checkoutUrl, "_blank", "noopener");
      clearTimeout(mpTimer);
      mpTimer = setTimeout(() => {
        if (document.contains(alvo)) {
          alvo.classList.remove("azul");
          if (txtEl && textoOriginal) txtEl.textContent = textoOriginal;
        }
      }, 5000);
    }
  });

  $("#sacola-btn").addEventListener("click", abrirSacola);
  $("#sacola-fechar").addEventListener("click", fecharSacola);
  $("#veu").addEventListener("click", fecharSacola);
  window.addEventListener("hashchange", navegar);

  const zapLoja = `https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(T.rodape.mensagemWhats)}`;
  $$(".js-whats").forEach(a => { a.href = zapLoja; a.target = "_blank"; });
  $$(".js-insta").forEach(a => { a.href = LOJA.instagram; a.target = "_blank"; });

  aplicarTema(temaGlobal());
  desenhar(rota());
  buscarEstoque(true);
  setInterval(() => { if (document.visibilityState === "visible" && rota().nome !== "finalizar") buscarEstoque(true); }, 30000);
})();
