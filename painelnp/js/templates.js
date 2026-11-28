window.NP = window.NP || {};

NP.templates = (function () {
    const MODELOS = {
        rota_hoje: `Fala, {nome}! Tudo certo? 🏴‍☠️🇾🇪

Boas notícias: o seu pedido *({pedido})* tá saindo pra jogo hoje! 🏍️🔥

Confere os detalhes da entrega:
👕 *Item:* {item}
🚚 *Modalidade:* {entrega}
📍 *Endereço:* {endereco}

Deixa alguém de sobreaviso no endereço pra receber o manto! Qualquer imprevisto, dá um salve por aqui. Vamo simbora! 🐍🏟️`,

        arruda_confirmacao: `Fala, {nome}! Tudo certo? 🏴‍☠️🇾🇪

Seu pedido *({pedido})* foi anotado com sucesso por aqui! ✅🏟️

Confere os detalhes do manto:
👕 *Item:* {item}
🚚 *Entrega:* {entrega}
📍 *Endereço:* {endereco}

A produção tá a todo vapor e os envios/entregas começam a partir do dia *26 de novembro* 🔥📦. Assim que o teu manto sair pra jogo, a gente te avisa por aqui!

Qualquer dúvida ou ajuste nos dados, é só dar um salve. Vamo simbora! 🐍✨`,

        pos_venda: `Fala, {nome}! Tudo tranquilo? 🏴‍☠️🇾🇪

Passando aqui pra fazer um pós-venda rápido e confirmar se o seu pedido *({pedido})* chegou tudo certinho por aí. 📦

Pra gente continuar melhorando por aqui, queria te pedir duas notas rápidas, de 0 a 10:
👕 *Nota pro Produto:* (A camisa atendeu as expectativas?)
💬 *Nota pro Atendimento:* (Como foi a entrega e o nosso atendimento?)

Pode mandar a real e responder aqui mesmo!
Tamo junto. Saudações tricolores! 🐍🔥`,

        rastreio_correios: `Fala, {nome}! Tudo certo? 🏴‍☠️🇾🇪

Boas notícias: o seu pedido *({pedido})* já foi postado nos Correios e o manto tá a caminho! 📦🔥

Segue o código de rastreio pra você acompanhar a viagem:
🔎 *Código:* {rastreio}
🔗 *Rastreio direto:* https://rastreamento.correios.com.br/app/index.php

Você pode acompanhar cada passo direto pelo site ou app dos Correios. Qualquer dúvida no caminho, é só chamar por aqui. Tamo junto! 🐍✅`,

        aviso_oversize: `Fala, {nome}! Tudo tranquilo? 🏴‍☠️🇾🇪

Cara, muita gente passou por isso. Como a modelagem da Navio Pirata é oversize, ela realmente acaba vestindo maior que o padrão.

O problema é que a saída foi tanta que nosso estoque zerou completamente, então tô sem nenhuma peça menor aqui pra conseguir fazer a troca agora.

Mas fica tranquilo: a gente já tá organizando um novo lote pro próximo mês. Assim que chegar, a gente desenrola essa troca pra você, fechado?

Segura o manto aí por enquanto e qualquer dúvida é só falar. Tamo junto! 🐍`
    };

    function formatarPrimeiroNome(nomeCompleto) {
        if (!nomeCompleto || nomeCompleto === "Não Identificado") return "Torcedor";
        const primeiro = nomeCompleto.trim().split(/\s+/)[0];
        return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
    }

    function compilarMensagem(template, cli, rastreio = "") {
        const codRastreio = (rastreio || cli.rastreio || "").trim() || "[CÓDIGO DE RASTREIO]";
        return template
            .replace(/{nome}/g, formatarPrimeiroNome(cli.nome))
            .replace(/{pedido}/g, cli.id)
            .replace(/{item}/g, cli.item)
            .replace(/{tamanho}/g, cli.item)
            .replace(/{qtd}/g, cli.qtd)
            .replace(/{entrega}/g, cli.entrega)
            .replace(/{endereco}/g, cli.endereco)
            .replace(/{status}/g, cli.status)
            .replace(/{rastreio}/g, codRastreio);
    }

    function gerarLinkWhatsApp(numeroBruto, mensagem) {
        let digitos = String(numeroBruto || "").replace(/\D/g, "");
        if (digitos.length === 10 || digitos.length === 11) {
            digitos = "55" + digitos;
        }
        return `https://web.whatsapp.com/send?phone=${digitos}&text=${encodeURIComponent(mensagem)}`;
    }

    return {
        MODELOS,
        formatarPrimeiroNome,
        compilarMensagem,
        gerarLinkWhatsApp
    };
})();
