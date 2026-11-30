const KEY = 'pista_lucro_v3';

function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - (off * 60000)).toISOString().split('T')[0];
}

const defaultState = {
  mesSelecionado: hojeISO().slice(0, 7),
  metaMensal: 4000,
  diasMetaMes: 24,
  cofrinhos: [
    { id: 'salario', nome: 'Salário (Livre)', modo: 'pct', pct: 50, valorFixo: 0, metaMensal: 0, fixo: true },
    { id: 'reserva', nome: 'Reserva', modo: 'pct', pct: 10, valorFixo: 0, metaMensal: 0, fixo: false },
    { id: 'manutencao', nome: 'Manutenção', modo: 'pct', pct: 15, valorFixo: 0, metaMensal: 0, fixo: false },
    { id: 'parcela', nome: 'Parcela do Carro', modo: 'fixo', pct: 15, valorFixo: 0, metaMensal: 0, fixo: false },
    { id: 'fatura', nome: 'Fatura', modo: 'pct', pct: 10, valorFixo: 0, metaMensal: 0, fixo: false }
  ],
  turnos: [],
  abastecimentos: [],
  despesas: [],
  baixasCofrinhos: [],
  manutencaoStatus: { freio: 'Pendente', correia: 'Pendente' }
};

let state = JSON.parse(localStorage.getItem(KEY)) || defaultState;
if (!state.mesSelecionado) state.mesSelecionado = hojeISO().slice(0, 7);
if (!state.baixasCofrinhos) state.baixasCofrinhos = [];

function formatarMesLabel(ym) {
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const [y, m] = ym.split('-').map(Number);
  return `${nomes[m - 1]}/${y}`;
}

function mudarMes(delta) {
  let [y, m] = state.mesSelecionado.split('-').map(Number);
  m += delta;
  if (m > 12) { m = 1; y++; }
  if (m < 1) { m = 12; y--; }
  state.mesSelecionado = `${y}-${String(m).padStart(2, '0')}`;
  salvarEstado();
}

function formatarDataBR(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function diaSemanaDeISO(iso) {
  const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const [y, m, d] = iso.split('-').map(Number);
  return dias[new Date(y, m - 1, d).getDay()];
}

function salvarEstado() {
  localStorage.setItem(KEY, JSON.stringify(state));
  renderizarTudo();
}

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function mudarAba(aba, btn) {
  document.querySelectorAll('.tab-view').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + aba).classList.add('active');
  btn.classList.add('active');
}

function abrirModal(id) { document.getElementById(id).classList.add('open'); }
function fecharModal(id) { document.getElementById(id).classList.remove('open'); }

function calcularDistribuicaoDia(baseLiquida) {
  let restante = Math.max(0, baseLiquida);
  const mapa = {};

  state.cofrinhos.filter(c => !c.fixo && c.modo === 'fixo').forEach(c => {
    const val = Math.min(restante, Number(c.valorFixo || 0));
    mapa[c.id] = { valor: val, pctReal: baseLiquida > 0 ? (val / baseLiquida) * 100 : 0 };
    restante -= val;
  });

  state.cofrinhos.filter(c => !c.fixo && c.modo === 'pct').forEach(c => {
    const desejado = baseLiquida * ((c.pct || 0) / 100);
    const val = Math.min(restante, desejado);
    mapa[c.id] = { valor: val, pctReal: baseLiquida > 0 ? (val / baseLiquida) * 100 : (c.pct || 0) };
    restante -= val;
  });

  const sal = state.cofrinhos.find(c => c.id === 'salario');
  if (sal) {
    mapa[sal.id] = { valor: restante, pctReal: baseLiquida > 0 ? (restante / baseLiquida) * 100 : 0 };
  }
  return mapa;
}

function obterSaldosMes(ym) {
  const totais = {};
  state.cofrinhos.forEach(c => totais[c.id] = 0);

  state.turnos.filter(t => (t.dataISO || '').startsWith(ym)).forEach(t => {
    const base = Math.max(0, t.bruto - (t.lanche || 0));
    const dist = calcularDistribuicaoDia(base);
    Object.keys(dist).forEach(id => {
      if (totais[id] !== undefined) totais[id] += dist[id].valor;
    });
  });

  state.baixasCofrinhos.filter(b => (b.dataISO || '').startsWith(ym)).forEach(b => {
    if (totais[b.id] !== undefined) totais[b.id] = Math.max(0, totais[b.id] - b.valor);
  });
  return totais;
}

function abrirModalTurno(editId = null) {
  document.getElementById('turno-edit-id').value = editId || '';
  if (editId) {
    const t = state.turnos.find(x => x.id === editId);
    document.getElementById('modal-turno-titulo').innerText = 'Editar Turno';
    document.getElementById('turno-data').value = t.dataISO || hojeISO();
    document.getElementById('turno-bruto').value = t.bruto;
    document.getElementById('turno-kmi').value = t.kmi || '';
    document.getElementById('turno-kmf').value = t.kmf || '';
    document.getElementById('turno-horas').value = t.horas || '';
    document.getElementById('turno-lanche').value = t.lanche || '';
  } else {
    document.getElementById('modal-turno-titulo').innerText = 'Fechar Turno';
    document.getElementById('turno-data').value = hojeISO();
    ['turno-bruto','turno-kmi','turno-kmf','turno-horas','turno-lanche'].forEach(i => document.getElementById(i).value = '');
  }
  atualizarPreviewDivisao();
  abrirModal('modal-turno');
}

function atualizarPreviewDivisao() {
  const bruto = parseFloat(document.getElementById('turno-bruto').value) || 0;
  const lanche = parseFloat(document.getElementById('turno-lanche').value) || 0;
  const base = Math.max(0, bruto - lanche);
  const box = document.getElementById('preview-divisao');
  if (base <= 0) {
    box.innerHTML = 'Digite o ganho bruto para ver quanto vai para cada cofrinho.';
    return;
  }
  const dist = calcularDistribuicaoDia(base);
  box.innerHTML = state.cofrinhos.map(c => {
    const item = dist[c.id] || { valor: 0, pctReal: 0 };
    return `<div class="row-between"><span>${c.nome}:</span><strong class="txt-green">${fmt(item.valor)} (${item.pctReal.toFixed(0)}%)</strong></div>`;
  }).join('');
}

function salvarTurno() {
  const editId = document.getElementById('turno-edit-id').value;
  const dataISO = document.getElementById('turno-data').value || hojeISO();
  const bruto = parseFloat(document.getElementById('turno-bruto').value) || 0;
  const kmi = parseFloat(document.getElementById('turno-kmi').value) || 0;
  const kmf = parseFloat(document.getElementById('turno-kmf').value) || 0;
  const horas = parseFloat(document.getElementById('turno-horas').value) || 0;
  const lanche = parseFloat(document.getElementById('turno-lanche').value) || 0;

  if (bruto <= 0) return alert('Informe o ganho bruto do turno.');
  const kmRodado = kmf > kmi ? (kmf - kmi) : 0;

  const registro = {
    id: editId || ('t_' + Date.now()),
    dataISO,
    data: formatarDataBR(dataISO),
    diaSemana: diaSemanaDeISO(dataISO),
    bruto, kmi, kmf, kmRodado, horas, lanche
  };

  if (editId) {
    const idx = state.turnos.findIndex(x => x.id === editId);
    if (idx !== -1) state.turnos[idx] = registro;
  } else {
    state.turnos.unshift(registro);
  }

  state.mesSelecionado = dataISO.slice(0, 7);
  state.turnos.sort((a, b) => (b.dataISO || '').localeCompare(a.dataISO || ''));
  fecharModal('modal-turno');
  salvarEstado();
}

function excluirTurno(id) {
  if (!confirm('Apagar este dia e recalcular o mês?')) return;
  state.turnos = state.turnos.filter(t => t.id !== id);
  salvarEstado();
}

function limparTurnosMes() {
  if (!confirm(`Apagar todos os turnos de ${formatarMesLabel(state.mesSelecionado)}?`)) return;
  state.turnos = state.turnos.filter(t => !(t.dataISO || '').startsWith(state.mesSelecionado));
  salvarEstado();
}

function alternarModoCofrinho(id) {
  const c = state.cofrinhos.find(x => x.id === id);
  if (!c || c.fixo) return;
  c.modo = c.modo === 'pct' ? 'fixo' : 'pct';
  salvarEstado();
}

function ajustarPct(id, novaPct) {
  novaPct = parseInt(novaPct) || 0;
  const alvo = state.cofrinhos.find(c => c.id === id);
  if (!alvo) return;
  const outrosPct = state.cofrinhos
    .filter(c => c.id !== id && !c.fixo && c.modo === 'pct')
    .reduce((acc, c) => acc + c.pct, 0);
  if (outrosPct + novaPct > 100) novaPct = 100 - outrosPct;
  alvo.pct = novaPct;
  salvarEstado();
}

function ajustarValorFixo(id, novoVal) {
  const alvo = state.cofrinhos.find(c => c.id === id);
  if (!alvo) return;
  alvo.valorFixo = parseFloat(novoVal) || 0;
  salvarEstado();
}

function editarMetaCofrinho(id) {
  const c = state.cofrinhos.find(x => x.id === id);
  const val = prompt(`Qual o valor alvo no mês para "${c.nome}"? (R$)`, c.metaMensal || '');
  if (val !== null) {
    c.metaMensal = parseFloat(val.replace(',', '.')) || 0;
    salvarEstado();
  }
}

function darBaixaCofrinho(id) {
  const saldos = obterSaldosMes(state.mesSelecionado);
  const c = state.cofrinhos.find(x => x.id === id);
  const disp = saldos[id] || 0;
  const val = prompt(`Quanto vai usar/pagar de "${c.nome}" em ${formatarMesLabel(state.mesSelecionado)}? (Disponível: ${fmt(disp)})`);
  const num = parseFloat((val || '').replace(',', '.')) || 0;
  if (num > 0) {
    const dataRef = state.mesSelecionado === hojeISO().slice(0, 7) ? hojeISO() : `${state.mesSelecionado}-01`;
    state.baixasCofrinhos.unshift({ id, dataISO: dataRef, valor: num });
    state.despesas.unshift({
      dataISO: dataRef,
      data: formatarDataBR(dataRef),
      desc: `Pago c/ Cofrinho: ${c.nome}`,
      valor: num
    });
    salvarEstado();
  }
}

function criarCofrinho() {
  const nome = document.getElementById('meta-nome').value.trim();
  const valor = parseFloat(document.getElementById('meta-valor').value) || 0;
  const modo = document.getElementById('meta-modo').value;
  const regraVal = parseFloat(document.getElementById('meta-regra-val').value) || 0;
  if (!nome) return alert('Digite um nome para o cofrinho.');

  const novoId = 'meta_' + Date.now();
  state.cofrinhos.push({
    id: novoId,
    nome,
    modo,
    pct: 0,
    valorFixo: modo === 'fixo' ? regraVal : 0,
    metaMensal: valor,
    fixo: false
  });
  if (modo === 'pct') ajustarPct(novoId, regraVal);
  else salvarEstado();

  ['meta-nome','meta-valor','meta-regra-val'].forEach(i => document.getElementById(i).value = '');
  fecharModal('modal-meta');
}

function abrirModalAbastecer() {
  document.getElementById('abast-data').value = hojeISO();
  abrirModal('modal-abastecer');
}

function previewLitros() {
  const v = parseFloat(document.getElementById('abast-valor').value) || 0;
  const p = parseFloat(document.getElementById('abast-preco').value) || 0;
  const l = p > 0 ? (v / p) : 0;
  document.getElementById('abast-litros-preview').innerText = `Litros estimados: ${l.toFixed(2)} L`;
}

function salvarAbastecimento() {
  const dataISO = document.getElementById('abast-data').value || hojeISO();
  const valor = parseFloat(document.getElementById('abast-valor').value) || 0;
  const preco = parseFloat(document.getElementById('abast-preco').value) || 0;
  const km = parseFloat(document.getElementById('abast-km').value) || 0;
  const pgto = document.getElementById('abast-pgto').value;
  if (valor <= 0 || preco <= 0) return alert('Preencha valor e preço do litro.');

  const litros = valor / preco;
  let kml = 0;
  if (state.abastecimentos.length > 0 && km > state.abastecimentos[0].km && state.abastecimentos[0].km > 0) {
    kml = (km - state.abastecimentos[0].km) / litros;
  }

  if (pgto === 'fatura') {
    const fatura = state.cofrinhos.find(c => c.id === 'fatura');
    if (fatura) fatura.metaMensal = (fatura.metaMensal || 0) + valor;
  }

  state.abastecimentos.unshift({
    dataISO,
    data: formatarDataBR(dataISO),
    valor, preco, litros, km, pgto, kml
  });

  state.mesSelecionado = dataISO.slice(0, 7);
  ['abast-valor','abast-preco','abast-km'].forEach(i => document.getElementById(i).value = '');
  fecharModal('modal-abastecer');
  salvarEstado();
}

function abrirModalDespesa() {
  document.getElementById('desp-data').value = hojeISO();
  abrirModal('modal-despesa');
}

function salvarDespesaExtra() {
  const dataISO = document.getElementById('desp-data').value || hojeISO();
  const desc = document.getElementById('desp-desc').value.trim();
  const valor = parseFloat(document.getElementById('desp-valor').value) || 0;
  if (!desc || valor <= 0) return alert('Informe descrição e valor.');
  state.despesas.unshift({ dataISO, data: formatarDataBR(dataISO), desc, valor });
  document.getElementById('desp-desc').value = '';
  document.getElementById('desp-valor').value = '';
  fecharModal('modal-despesa');
  salvarEstado();
}

function editarMetaMensal() {
  const v = prompt('Qual sua meta de Salário Limpo no MÊS? (R$)', state.metaMensal);
  if (v !== null) {
    state.metaMensal = parseFloat(v.replace(',', '.')) || 4000;
    const d = prompt('Quantos dias pretende trabalhar neste mês?', state.diasMetaMes || 24);
    if (d !== null) state.diasMetaMes = parseInt(d) || 24;
    salvarEstado();
  }
}

function alternarStatusManut(item) {
  state.manutencaoStatus[item] = state.manutencaoStatus[item] === 'Pendente' ? 'Feito ✔' : 'Pendente';
  salvarEstado();
}

function calcularReverso() {
  const desejado = parseFloat(document.getElementById('calc-desejado').value) || 0;
  const fixosTotal = state.cofrinhos.filter(c => !c.fixo && c.modo === 'fixo').reduce((s, c) => s + (c.valorFixo || 0), 0);
  const pctOutros = state.cofrinhos.filter(c => !c.fixo && c.modo === 'pct').reduce((s, c) => s + (c.pct || 0), 0);
  const sobraPct = Math.max(0.05, (100 - pctOutros) / 100);
  const brutoNecessario = (desejado + fixosTotal) / sobraPct;
  document.getElementById('calc-resultado').innerText = fmt(brutoNecessario);
}

function exportarCSV() {
  let csv = 'Data;Dia;Bruto;KM_Inicial;KM_Final;KM_Rodado;Horas;Lanche\n';
  state.turnos.forEach(t => {
    csv += `${t.data};${t.diaSemana};${t.bruto.toFixed(2)};${t.kmi||0};${t.kmf||0};${t.kmRodado};${t.horas};${(t.lanche||0).toFixed(2)}\n`;
  });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pista_e_lucro_${state.mesSelecionado}.csv`;
  a.click();
}

function copiarBackup() {
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  navigator.clipboard.writeText(code).then(() => alert('Código de backup copiado! Cole no seu WhatsApp para salvar ou transferir.'));
}

function restaurarBackup() {
  const code = prompt('Cole o código de backup aqui:');
  if (!code) return;
  try {
    state = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
    salvarEstado();
    alert('Dados restaurados com sucesso!');
  } catch (e) {
    alert('Código inválido.');
  }
}

function resetarSistemaGeral() {
  if (!confirm('Apagar TODOS os meses, turnos, abastecimentos e zerar tudo?')) return;
  localStorage.removeItem(KEY);
  state = JSON.parse(JSON.stringify(defaultState));
  salvarEstado();
}

function renderizarTudo() {
  const ym = state.mesSelecionado;
  document.getElementById('mes-atual-label').innerText = formatarMesLabel(ym);

  const turnosMes = state.turnos.filter(t => (t.dataISO || '').startsWith(ym));
  const abastMes = state.abastecimentos.filter(a => (a.dataISO || '').startsWith(ym));
  const despMes = state.despesas.filter(d => (d.dataISO || '').startsWith(ym));

  const brutoTotal = turnosMes.reduce((s, t) => s + t.bruto, 0);
  const kmTotal = turnosMes.reduce((s, t) => s + t.kmRodado, 0);
  const horasTotal = turnosMes.reduce((s, t) => s + t.horas, 0);
  const lanchesTotal = turnosMes.reduce((s, t) => s + (t.lanche || 0), 0);
  const abastTotal = abastMes.reduce((s, a) => s + a.valor, 0);
  const despTotal = despMes.reduce((s, d) => s + d.valor, 0);
  const gastosGeral = lanchesTotal + abastTotal + despTotal;

  const saldos = obterSaldosMes(ym);
  const saldoSalario = saldos['salario'] || 0;
  const outrosPotes = Object.keys(saldos).filter(k => k !== 'salario').reduce((s, k) => s + saldos[k], 0);

  document.getElementById('kpi-bruto').innerText = fmt(brutoTotal);
  document.getElementById('kpi-gastos').innerText = fmt(gastosGeral);
  document.getElementById('kpi-liquido').innerText = fmt(saldoSalario);
  document.getElementById('kpi-rkm').innerText = kmTotal > 0 ? `${fmt(brutoTotal / kmTotal)}/km` : 'R$ 0,00/km';
  document.getElementById('kpi-rh').innerText = horasTotal > 0 ? `${fmt(brutoTotal / horasTotal)}/h` : 'R$ 0,00/h';
  document.getElementById('kpi-dias-rodados').innerText = `${turnosMes.length} ${turnosMes.length === 1 ? 'dia' : 'dias'}`;

  // Meta Mensal + Ritmo diário restante
  const pctMeta = Math.min(100, (saldoSalario / (state.metaMensal || 1)) * 100);
  document.getElementById('meta-atual-txt').innerText = fmt(saldoSalario);
  document.getElementById('meta-alvo-txt').innerText = `de ${fmt(state.metaMensal)}`;
  document.getElementById('meta-bar').style.width = pctMeta + '%';
  const falta = Math.max(0, state.metaMensal - saldoSalario);
  const diasRestantes = Math.max(1, (state.diasMetaMes || 24) - turnosMes.length);
  document.getElementById('meta-falta-txt').innerText = falta > 0
    ? `Faltam ${fmt(falta)} (${fmt(falta / diasRestantes)}/dia nos ${diasRestantes} dias restantes).`
    : 'Meta mensal batida! 🚀';

  // Gráfico do Mês
  const maxVal = Math.max(brutoTotal, gastosGeral, outrosPotes, saldoSalario, 1);
  document.getElementById('bar-bruto').style.height = Math.max(8, (brutoTotal / maxVal) * 100) + '%';
  document.getElementById('bar-gasto').style.height = Math.max(8, (gastosGeral / maxVal) * 100) + '%';
  document.getElementById('bar-potes').style.height = Math.max(8, (outrosPotes / maxVal) * 100) + '%';
  document.getElementById('bar-livre').style.height = Math.max(8, (saldoSalario / maxVal) * 100) + '%';

  // Cofrinhos do Mês
  const ultimoTurno = turnosMes[0];
  const baseRef = ultimoTurno ? Math.max(0, ultimoTurno.bruto - (ultimoTurno.lanche || 0)) : 0;
  const distRef = baseRef > 0 ? calcularDistribuicaoDia(baseRef) : null;

  const listaCof = document.getElementById('lista-cofrinhos');
  listaCof.innerHTML = '';
  state.cofrinhos.forEach(c => {
    const saldoAtual = saldos[c.id] || 0;
    const pctAlvo = c.metaMensal > 0 ? Math.min(100, (saldoAtual / c.metaMensal) * 100) : 0;
    const infoRef = distRef && distRef[c.id] ? distRef[c.id] : null;

    let badgeRegra = '';
    if (c.fixo) {
      badgeRegra = `<span class="txt-green" style="font-weight:800; margin-left:6px;">${infoRef ? infoRef.pctReal.toFixed(0) + '%' : 'Sobra'}</span>`;
    } else if (c.modo === 'pct') {
      badgeRegra = `<span class="txt-green" style="font-weight:800; margin-left:6px;">${c.pct}%</span>`;
    } else {
      badgeRegra = `<span class="txt-blue" style="font-weight:800; margin-left:6px;">${fmt(c.valorFixo)}/dia ${infoRef ? '(' + infoRef.pctReal.toFixed(0) + '%)' : ''}</span>`;
    }

    let controleHtml = '';
    if (c.fixo) {
      controleHtml = `<small class="txt-muted block mt-6">Recebe automaticamente o que sobrar dos outros potes</small>`;
    } else if (c.modo === 'pct') {
      controleHtml = `<input type="range" min="0" max="100" value="${c.pct}" oninput="ajustarPct('${c.id}', this.value)">`;
    } else {
      controleHtml = `
        <div class="mt-8">
          <label>Valor fixo separado por turno (R$)</label>
          <input type="number" step="0.01" value="${c.valorFixo || ''}" placeholder="Ex: 50.00" onchange="ajustarValorFixo('${c.id}', this.value)">
        </div>
      `;
    }

    listaCof.innerHTML += `
      <div class="card">
        <div class="row-between">
          <div>
            <strong>${c.nome}</strong>
            ${badgeRegra}
          </div>
          <div style="display:flex; gap:6px;">
            ${!c.fixo ? `<button class="btn-mode" onclick="alternarModoCofrinho('${c.id}')">${c.modo === 'pct' ? 'Mudar p/ R$' : 'Mudar p/ %'}</button>` : ''}
            <button class="btn-ghost" onclick="editarMetaCofrinho('${c.id}')">Alvo</button>
            <button class="btn-ghost" onclick="darBaixaCofrinho('${c.id}')">Pagar</button>
          </div>
        </div>
        <div class="row-between mt-6">
          <strong class="txt-green">${fmt(saldoAtual)}</strong>
          <small class="txt-muted">${c.metaMensal > 0 ? 'Meta Mês: ' + fmt(c.metaMensal) : 'Sem alvo mensal'}</small>
        </div>
        ${c.metaMensal > 0 ? `<div class="progress-bg"><div class="progress-fill" style="width:${pctAlvo}%"></div></div>` : ''}
        ${controleHtml}
      </div>
    `;
  });

  // Gasolina & Custo por KM
  const comKml = state.abastecimentos.filter(a => a.kml > 0);
  const mediaKml = comKml.length ? (comKml.reduce((s, a) => s + a.kml, 0) / comKml.length) : 0;
  document.getElementById('kpi-kml').innerText = mediaKml > 0 ? `${mediaKml.toFixed(1)} km/l` : '-- km/l';
  document.getElementById('kpi-custo-km').innerText = kmTotal > 0 ? `${fmt(abastTotal / kmTotal)}/km` : 'R$ 0,00/km';
  document.getElementById('btn-freio').innerText = state.manutencaoStatus.freio;
  document.getElementById('btn-correia').innerText = state.manutencaoStatus.correia;

  const listaAbast = document.getElementById('lista-abastecimentos');
  listaAbast.innerHTML = abastMes.length ? '' : '<small class="txt-muted">Nenhum abastecimento neste mês.</small>';
  abastMes.forEach(a => {
    listaAbast.innerHTML += `
      <div class="list-row">
        <div>
          <strong>${fmt(a.valor)}</strong> <small class="txt-muted">(${a.litros.toFixed(1)}L • ${a.pgto === 'fatura' ? 'Cartão' : 'Caixa'})</small>
          <small class="block txt-muted">${a.data} ${a.kml > 0 ? '• ' + a.kml.toFixed(1) + ' km/l' : ''}</small>
        </div>
        <span class="txt-green">${fmt(a.preco)}/L</span>
      </div>
    `;
  });

  // Lista de Dias do Mês Editável
  const listaDias = document.getElementById('lista-dias');
  listaDias.innerHTML = turnosMes.length ? '' : '<small class="txt-muted">Nenhum turno fechado neste mês.</small>';
  turnosMes.forEach(t => {
    listaDias.innerHTML += `
      <div class="list-row">
        <div>
          <strong>${t.data} (${t.diaSemana})</strong>
          <small class="block txt-muted">Bruto: ${fmt(t.bruto)} • ${t.kmRodado} km • ${t.horas}h</small>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn-ghost" onclick="abrirModalTurno('${t.id}')">Editar</button>
          <button class="btn-danger-sm" onclick="excluirTurno('${t.id}')">✕</button>
        </div>
      </div>
    `;
  });

  // Ranking dias da semana (baseado em todo histórico)
  const porDia = {};
  state.turnos.forEach(t => {
    if (!porDia[t.diaSemana]) porDia[t.diaSemana] = { bruto: 0, horas: 0 };
    porDia[t.diaSemana].bruto += t.bruto;
    porDia[t.diaSemana].horas += t.horas;
  });
  const rankDiv = document.getElementById('ranking-dias');
  const diasKeys = Object.keys(porDia);
  rankDiv.innerHTML = diasKeys.length ? '' : '<small class="txt-muted">Feche turnos para ver seus melhores dias.</small>';
  diasKeys.sort((a, b) => (porDia[b].bruto / (porDia[b].horas || 1)) - (porDia[a].bruto / (porDia[a].horas || 1)))
    .forEach(d => {
      const rh = porDia[d].horas > 0 ? (porDia[d].bruto / porDia[d].horas) : porDia[d].bruto;
      rankDiv.innerHTML += `<div class="list-row"><strong>${d}</strong><span class="txt-green">${fmt(rh)}/h</span></div>`;
    });

  const listaExt = document.getElementById('lista-extrato');
  listaExt.innerHTML = despMes.length ? '' : '<small class="txt-muted">Nenhuma despesa extra neste mês.</small>';
  despMes.forEach(d => {
    listaExt.innerHTML += `<div class="list-row"><div><strong>${d.desc}</strong><small class="block txt-muted">${d.data}</small></div><span class="txt-red">- ${fmt(d.valor)}</span></div>`;
  });
}

renderizarTudo();