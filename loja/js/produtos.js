/* ==========================================================================
   PRODUTOS DA LOJA — NP Store
   ========================================================================== */
const PRODUTOS = [
  {
    id: "navio-pirata",
    nome: "Navio Pirata",
    categoria: "Camisa",
    tipo: "pronta-entrega",
    status: "ativo",
    tema: "escuro",
    ajuste: "conter",
    preco: 159.90,
    tamanhos: ["P", "M", "G", "GG", "XG", "XXG"],
    fotos: [
      { arquivo: "1", alt: "Camisa Navio Pirata do Arruda, frente" },
      { arquivo: "2", alt: "Camisa Navio Pirata do Arruda, costas" },
      { arquivo: "3", alt: "foto 1" },
      { arquivo: "4", alt: "foto 2" },
      { arquivo: "5", alt: "foto 3" }
    ],
    resumo: {
      "pre-venda": "A camisa ainda vai ser produzida. Você garante a sua agora e recebe quando a produção ficar pronta.",
      "pronta-entrega": "Pronta entrega. Motoqueiro Fantasma (a partir de R$ 10 na Grande Recife) ou Correios para todo o Brasil."
    },
    entregaPrevista: "16 de outubro",
    encerraEm: "",
    detalhes: [
      "Entrega via Motoqueiro Fantasma (a partir de R$ 10 na Grande Recife) ou Correios para todo o Brasil",
      "A gente avisa cada etapa do pedido pelo WhatsApp"
    ],
    medidas: null
  },
  {
    id: "pipico",
    nome: "Pipico",
    categoria: "Camisa",
    tipo: "pronta-entrega",
    status: "ativo",
    tema: "claro",
    ajuste: "conter",
    preco: 99.90,
    tamanhos: ["P", "M", "G", "GG", "XG", "XXG"],
    fotos: [
      { arquivo: "1", alt: "Camisa Pipico, frente" },
      { arquivo: "2", alt: "Camisa Pipico, costas" }
    ],
    resumo: "Pronta entrega. Motoqueiro Fantasma (a partir de R$ 10 na Grande Recife) ou Correios para todo o Brasil.",
    detalhes: [
      "Pronta entrega",
      "Entrega via Motoqueiro Fantasma (a partir de R$ 10 na Grande Recife) ou Correios para todo o Brasil"
    ],
    medidas: null
  },
  {
    id: "arruda",
    nome: "Arruda minha casa",
    categoria: "Camisa",
    tipo: "pre-venda",
    status: "ativo",
    tema: "claro",
    ajuste: "conter",
    preco: 139.90,
    tamanhos: ["P", "M", "G", "GG", "XG", "XXG"],
    fotos: [
      { arquivo: "1", alt: "Camisa Arruda, frente" },
      { arquivo: "2", alt: "Camisa Arruda, costas" }
    ],
    resumo: "A camisa ainda vai ser produzida. Você garante a sua agora e recebe quando a produção ficar pronta.",
    entregaPrevista: "26 de novembro",
    encerraEm: "2026-11-26T23:59:00-03:00",
    detalhes: [
      "Pré-venda: produção iniciada após o fechamento",
      "Entrega via Motoqueiro Fantasma (a partir de R$ 10 na Grande Recife) ou Correios para todo o Brasil",
      "A gente avisa cada etapa do pedido pelo WhatsApp"
    ],
    medidas: null
  },
  {
    id: "proximo",
    nome: "Próximo lançamento",
    categoria: "Em breve",
    tipo: "pre-venda",
    status: "em-breve",
    tema: "escuro",
    preco: 0,
    tamanhos: [],
    fotos: [],
    resumo: "Tem coisa nova vindo. Siga a gente no Instagram para saber primeiro."
  }
];
