window.NP = window.NP || {};

NP.parser = (function () {
    function extrairTamanhosDoTextoOficial(textoItem) {
        const tamanhos = {};
        if (!textoItem) return tamanhos;

        const regexPecas = /(\d+)\s*[x×]\s*(XXG|XG|GG|G|M|P|PP)\b/gi;
        let match;
        while ((match = regexPecas.exec(textoItem)) !== null) {
            const q = parseInt(match[1], 10);
            const tam = match[2].toUpperCase();
            tamanhos[tam] = (tamanhos[tam] || 0) + q;
        }
        return tamanhos;
    }

    function normalizarPedidoApi(raw) {
        const itemOficial = String(raw.item || "Item não informado").trim();
        const qtdOficial = Number(raw.qtd) || 1;
        const rastreioOficial = String(raw.rastreio || "").trim().toUpperCase();

        return {
            id: String(raw.id || "").trim(),
            nome: String(raw.nome || "Não Identificado").trim(),
            whatsapp: String(raw.whatsapp || "").trim(),
            item: itemOficial,
            qtd: qtdOficial,
            tamanhos: extrairTamanhosDoTextoOficial(itemOficial),
            entrega: String(raw.entrega || "RETIRADA").toUpperCase().trim(),
            endereco: String(raw.endereco || "RETIRADA / NÃO INFORMADO").trim(),
            status: String(raw.status || "PENDENTE").trim(),
            rastreio: rastreioOficial,
            obs: ""
        };
    }

    function validarTelefone(whatsapp) {
        const digitos = String(whatsapp || "").replace(/\D/g, "");
        return digitos.length >= 10 && digitos.length <= 13;
    }

    return {
        extrairTamanhosEQtd: function (t) {
            return { tamanhos: extrairTamanhosDoTextoOficial(t) };
        },
        normalizarPedidoApi,
        validarTelefone
    };
})();
