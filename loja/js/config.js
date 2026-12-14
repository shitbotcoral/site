/* ==========================================================================
   CONFIGURAÇÃO DA LOJA — NP Store
   ========================================================================== */
const LOJA = {
  destaqueNoSite: "arruda",
  taxaCartaoPercentual: 5,
  maxItens: 30,

  whatsapp: "5581994465372",
  instagram: "https://instagram.com/shitbotcoral",
  mercadoPago: "https://link.mercadopago.com.br/shitbotcoral",

  scriptUrl: "https://script.google.com/macros/s/AKfycbzkmdPNVlX-ECt0VqDl8ieFTg6SAcX7rTpTPOpYO6tOjbiaPtZPs1Gr9cT5KfRth-KJ/exec",

  pix: {
    chave: "d071f949-a0bb-432e-8ad6-d3659cdb3da8",
    nome: "Gabriel da Silva Marques",
    cidade: "Recife"
  },

  frete: {
    taxaMotoqueiro: 10.00,
    // Motoqueiro: taxaMotoqueiro (ou a da planilha) nessas cidades; nas outras da Grande Recife, taxaMotoqueiroLonge
    cidadesMotoPerto: ["recife", "olinda", "jaboatao dos guararapes"],
    taxaMotoqueiroLonge: 20.00,
    adicionalPorCamisaExtra: 5.20,

    cidadesRMR: [
      "recife", "jaboatao dos guararapes", "olinda", "paulista",
      "camaragibe", "sao lourenco da mata", "abreu e lima",
      "igarassu", "cabo de santo agostinho", "moreno"
    ],

    capitais: [
      "aracaju", "belem", "belo horizonte", "boa vista", "brasilia",
      "campo grande", "cuiaba", "curitiba", "florianopolis", "fortaleza",
      "goiania", "joao pessoa", "macapa", "maceio", "manaus", "natal",
      "palmas", "porto alegre", "porto velho", "recife", "rio branco",
      "rio de janeiro", "salvador", "sao luis", "sao paulo", "teresina", "vitoria"
    ],

    tabelaEstados: {
      "PE": { capital: 10.00, interior: 25.50, prazo: "6 a 9 dias úteis" },
      "AL": { capital: 26.50, interior: 33.50, prazo: "7 a 11 dias úteis" },
      "PB": { capital: 26.50, interior: 33.50, prazo: "7 a 11 dias úteis" },
      "RN": { capital: 28.90, interior: 37.90, prazo: "8 a 12 dias úteis" },
      "SE": { capital: 28.90, interior: 37.90, prazo: "8 a 12 dias úteis" },
      "CE": { capital: 30.90, interior: 41.50, prazo: "8 a 13 dias úteis" },
      "BA": { capital: 30.90, interior: 42.50, prazo: "8 a 13 dias úteis" },
      "PI": { capital: 33.50, interior: 45.90, prazo: "9 a 14 dias úteis" },
      "MA": { capital: 34.50, interior: 49.50, prazo: "9 a 15 dias úteis" },
      "SP": { capital: 30.90, interior: 42.50, prazo: "8 a 12 dias úteis" },
      "RJ": { capital: 32.50, interior: 44.90, prazo: "8 a 13 dias úteis" },
      "MG": { capital: 33.50, interior: 48.50, prazo: "9 a 14 dias úteis" },
      "ES": { capital: 33.50, interior: 45.90, prazo: "9 a 14 dias úteis" },
      "DF": { capital: 32.50, interior: 41.50, prazo: "8 a 12 dias úteis" },
      "GO": { capital: 34.50, interior: 50.50, prazo: "9 a 14 dias úteis" },
      "MS": { capital: 38.90, interior: 57.50, prazo: "10 a 16 dias úteis" },
      "MT": { capital: 41.50, interior: 63.50, prazo: "11 a 17 dias úteis" },
      "PR": { capital: 33.50, interior: 67.90, prazo: "9 a 15 dias úteis" },
      "SC": { capital: 34.50, interior: 56.50, prazo: "9 a 15 dias úteis" },
      "RS": { capital: 31.90, interior: 57.50, prazo: "9 a 15 dias úteis" },
      "TO": { capital: 40.50, interior: 60.90, prazo: "11 a 17 dias úteis" },
      "PA": { capital: 40.50, interior: 65.50, prazo: "11 a 18 dias úteis" },
      "AM": { capital: 44.90, interior: 80.50, prazo: "13 a 21 dias úteis" },
      "AP": { capital: 45.90, interior: 74.90, prazo: "13 a 21 dias úteis" },
      "RO": { capital: 48.50, interior: 76.90, prazo: "13 a 21 dias úteis" },
      "RR": { capital: 51.90, interior: 83.90, prazo: "15 a 23 dias úteis" },
      "AC": { capital: 51.90, interior: 83.90, prazo: "15 a 23 dias úteis" }
    }
  }
};
