window.NP = window.NP || {};
/* Escapa texto de cliente antes de ir pra tela (ninguém injeta código pelo nome ou endereço) */
NP.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
NP.parser = (function () {
  function extrairTamanhosDoTextoOficial(textoItem) { const tamanhos = {}; if (!textoItem) return tamanhos; const regex = /(\d+)\s*[x\u00D7]\s*(XXG|XG|GG|G|M|P|PP)\b/gi; let m; while ((m = regex.exec(textoItem)) !== null) { const q = parseInt(m[1], 10); const tam = m[2].toUpperCase(); tamanhos[tam] = (tamanhos[tam] || 0) + q; } return tamanhos; }
  function normalizarPedidoApi(raw) { const itemOficial = String(raw.item || "Item nao informado").trim(); const qtdOficial = Number(raw.qtd) || 1; const rastreioOficial = String(raw.rastreio || "").trim().toUpperCase(); return { id: String(raw.id || "").replace(/[<>"'&\\]/g, "").trim(), nome: String(raw.nome || "Nao Identificado").trim(), whatsapp: String(raw.whatsapp || "").trim(), item: itemOficial, qtd: qtdOficial, tamanhos: extrairTamanhosDoTextoOficial(itemOficial), entrega: String(raw.entrega || "RETIRADA").toUpperCase().trim(), endereco: String(raw.endereco || "RETIRADA / NAO INFORMADO").trim(), status: String(raw.status || "PENDENTE").trim(), rastreio: rastreioOficial, cpf: String(raw.cpf || "").trim(), obs: "", rk: String(raw.rk || "") }; }
  function validarTelefone(w) { const d = String(w || "").replace(/\D/g, ""); return d.length >= 10 && d.length <= 13; }
  return { extrairTamanhosEQtd: function (t) { return { tamanhos: extrairTamanhosDoTextoOficial(t) }; }, normalizarPedidoApi, validarTelefone };
})();
