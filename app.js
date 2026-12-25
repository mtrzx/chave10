'use strict';
const CHAVE = 'manutencao-carro-v1', CHAVE_ATIVO = 'manutencao-carro-ativo';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fkm = n => Math.round(n).toLocaleString('pt-BR') + ' km';
const freal = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Datas são guardadas como AAAA-MM-DD e tratadas no fuso local.
const paraData = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const fdata = s => paraData(s).toLocaleDateString('pt-BR');
const dias = (a, b) => Math.round((paraData(b) - paraData(a)) / 864e5);
function somaMeses(s, n) {
  const d = paraData(s), dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
}

// Intervalos genéricos de partida. O manual do carro é a referência correta.
const PLANO = [
  ['oleo', 'Óleo do motor e filtro', 10000, 12], ['filtro-ar', 'Filtro de ar', 20000, 12],
  ['filtro-cabine', 'Filtro de cabine', 15000, 12], ['filtro-comb', 'Filtro de combustível', 20000, 0],
  ['pneus', 'Rodízio, alinhamento e balanceamento', 10000, 0], ['pastilhas', 'Pastilhas de freio', 30000, 0],
  ['fluido-freio', 'Fluido de freio', 0, 24], ['arrefecimento', 'Líquido de arrefecimento', 0, 24],
  ['velas', 'Velas de ignição', 40000, 0], ['correia', 'Correia dentada', 60000, 48], ['bateria', 'Bateria', 0, 36]
].map(([id, nome, km, meses]) => ({ id, nome, km, meses, flexivel: id === 'bateria' }));

const TIPOS = [['combustao', 'Combustão'], ['eletrico', 'Elétrico']];
const nomeTipo = t => TIPOS.find(([id]) => id === t)?.[1];
// Sugestões para o plano: id, nome, km, meses, tipo de carro ('' serve para qualquer um), itens do
// plano inicial que já cobrem a sugestão e se começa como "Não obrigatório".
const SUGESTOES = [
  ['oleo-motor', 'Troca de óleo do motor', 10000, 12, 'combustao', ['oleo']],
  ['filtro-oleo', 'Troca do filtro de óleo', 10000, 12, 'combustao', ['oleo']],
  ['filtro-ar', 'Troca do filtro de ar', 20000, 12, 'combustao'],
  ['filtro-comb', 'Troca do filtro de combustível', 20000, 0, 'combustao'],
  ['velas', 'Troca das velas de ignição', 40000, 0, 'combustao'],
  ['correia-dentada', 'Verificação da correia dentada', 20000, 12, 'combustao', ['correia']],
  ['correia-acessorios', 'Verificação da correia de acessórios', 20000, 12, 'combustao'],
  ['radiador', 'Verificação do radiador', 20000, 12, 'combustao'],
  ['escapamento', 'Verificação do sistema de escapamento', 20000, 12, 'combustao'],
  ['cambio', 'Verificação do câmbio', 40000, 24, 'combustao'],
  ['embreagem', 'Verificação da embreagem', 20000, 12, 'combustao'],
  ['verif-bateria', 'Verificação da bateria', 0, 12, 'combustao', ['bateria'], true],
  ['bateria-alta', 'Verificação da bateria de alta tensão', 20000, 12, 'eletrico'],
  ['verif-bateria-12v', 'Verificação da bateria 12 V', 0, 12, 'eletrico', ['bateria'], true],
  ['recarga', 'Verificação do sistema de recarga', 0, 12, 'eletrico'],
  ['cabos', 'Verificação dos cabos e conectores elétricos', 0, 12, 'eletrico'],
  ['motor-eletrico', 'Verificação do motor elétrico', 20000, 12, 'eletrico'],
  ['regeneracao', 'Verificação do sistema de regeneração de energia', 20000, 12, 'eletrico'],
  ['software', 'Atualização de software', 0, 6, 'eletrico', [], true],
  ['calibragem', 'Calibragem dos pneus', 0, 1, '', [], true],
  ['alinhamento', 'Alinhamento', 10000, 12, '', ['pneus']],
  ['balanceamento', 'Balanceamento', 10000, 12, '', ['pneus']],
  ['rodizio', 'Rodízio dos pneus', 10000, 0, '', ['pneus']],
  ['freios', 'Verificação dos freios', 10000, 12, ''],
  ['fluido-freio', 'Troca do fluido de freio', 0, 24, ''],
  ['suspensao', 'Verificação da suspensão', 20000, 12, ''],
  ['direcao', 'Verificação da direção', 20000, 12, ''],
  ['verif-arrefecimento', 'Verificação do sistema de arrefecimento', 20000, 12, '', ['arrefecimento']],
  ['filtro-cabine', 'Troca do filtro de cabine', 15000, 12, ''],
  ['ar-condicionado', 'Verificação do ar-condicionado', 0, 12, '', [], true],
  ['limpadores', 'Verificação dos limpadores e palhetas', 0, 12, ''],
  ['iluminacao', 'Verificação da iluminação', 0, 6, '']
].map(([id, nome, km, meses, tipo, cobre = [], flexivel = false]) => ({ tipo, cobre: [id, ...cobre], item: { id, nome, km, meses, flexivel } }));
const sugestao = id => SUGESTOES.find(s => s.item.id === id).item;

// O elétrico não tem óleo, velas, correia nem filtro de combustível.
const planoInicial = tipo => tipo !== 'eletrico' ? PLANO : [
  sugestao('bateria-alta'), sugestao('recarga'), ...PLANO.filter(p => ['pneus', 'filtro-cabine', 'fluido-freio', 'arrefecimento'].includes(p.id)),
  sugestao('freios'), { ...PLANO.find(p => p.id === 'bateria'), nome: 'Bateria 12 V' }];
const simples = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// O que serve para o carro e ainda não está no plano, nem com outro nome conhecido.
function sugestoes(d = dados) {
  const ids = new Set(d.plano.map(p => p.id)), nomes = new Set(d.plano.map(p => simples(p.nome)));
  return SUGESTOES.filter(s => (!s.tipo || s.tipo === d.carro.tipo) && !s.cobre.some(id => ids.has(id)) && !nomes.has(simples(s.item.nome)));
}

// banco tem todos os carros e é o que vai para o Drive. dados é o carro aberto agora,
// uma escolha só deste aparelho.
const VAZIO = { carro: null, plano: PLANO, servicos: [] };
const BANCO_VAZIO = { versao: 2, carros: [] };
let banco = BANCO_VAZIO, dados = VAZIO;
let aba = 'inicio';
let rolagem = {}; // posição de cada aba
function irAoTopo() { rolagem = {}; $('#tela').scrollTop = 0; }
try { const s = localStorage.getItem(CHAVE); if (s) { banco = validar(JSON.parse(s)); abrirCarro(localStorage.getItem(CHAVE_ATIVO)); } }
catch (e) { console.error(e); avisar('Não foi possível ler os dados salvos.'); }

function validar(d) {
  // Formato antigo, com um carro só.
  if (d && !d.versao && 'carro' in d) d = { versao: 2, carros: d.carro ? [{ id: 'carro1', carro: d.carro, plano: d.plano, servicos: d.servicos }] : [] };
  const num = n => Number.isFinite(n) && n >= 0;
  const dataOk = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(paraData(s)) === s;
  const carroOk = c => c && typeof c.id === 'string' && c.id && Array.isArray(c.plano) && Array.isArray(c.servicos) &&
    c.carro && typeof c.carro.nome === 'string' && num(c.carro.km) && dataOk(c.carro.kmEm) &&
    (c.carro.log === undefined || Array.isArray(c.carro.log) && c.carro.log.every(x => x && dataOk(x.data) && num(x.km))) &&
    c.plano.every(p => p && typeof p.id === 'string' && typeof p.nome === 'string' && num(p.km) && num(p.meses)) &&
    c.servicos.every(s => s && typeof s.id === 'string' && dataOk(s.data) && num(s.km) && num(s.valor) && Array.isArray(s.itens));
  if (d?.versao !== 2 || !Array.isArray(d.carros) || !d.carros.every(carroOk) || new Set(d.carros.map(c => c.id)).size !== d.carros.length) throw new Error('Formato inválido');
  // Planos de antes da opção "Não obrigatório": só a bateria começa com ela ligada.
  const item = p => ({ ...p, flexivel: p.flexivel === undefined ? p.id === 'bateria' : !!p.flexivel });
  // Carros de antes da escolha do tipo ficam sem ele até a pessoa informar.
  const semTipo = ({ tipo, ...c }) => nomeTipo(tipo) ? { ...c, tipo } : c;
  return { versao: 2, carros: d.carros.map(({ id, carro, plano, servicos }) => ({ id, carro: semTipo(carro), plano: plano.map(item), servicos })) };
}
function abrirCarro(id) { dados = banco.carros.find(c => c.id === id) || banco.carros[0] || VAZIO; }
function gravar(novo, id, doDrive) {
  try { localStorage.setItem(CHAVE, JSON.stringify(novo)); localStorage.setItem(CHAVE_ATIVO, id || ''); }
  catch (e) { console.error(e); avisar('Não foi possível salvar.'); return false; }
  banco = novo; abrirCarro(id); if (!doDrive) aoSalvar(); enviarAvisos(); desenhar(); return true;
}
// Salva um carro. Sem id, é um carro novo.
function salvar({ id = novoId(), carro, plano, servicos }) {
  const c = { id, carro, plano, servicos }, existe = banco.carros.some(x => x.id === id);
  return gravar({ versao: 2, carros: existe ? banco.carros.map(x => x.id === id ? c : x) : [...banco.carros, c] }, id);
}
let relogio;
function avisar(t) { $('#aviso').textContent = t; clearTimeout(relogio); relogio = setTimeout(() => $('#aviso').textContent = '', 3000); }

const recentes = (d = dados) => [...d.servicos].sort((a, b) => b.data.localeCompare(a.data) || b.km - a.km);
const nomeItem = id => dados.plano.find(p => p.id === id)?.nome;
const titulo = s => [...s.itens.map(nomeItem), s.outro].filter(Boolean).join(', ') || 'Serviço';

// Guarda cada leitura do painel. Uma leitura nova corrige as que a contradizem.
function lerPainel(c, km, data) {
  const log = (c.log || (c.kmEm ? [{ data: c.kmEm, km: c.km }] : []))
    .filter(x => x.data !== data && (x.data < data ? x.km <= km : x.km >= km));
  return { km, kmEm: data, log: [...log, { data, km }].sort((a, b) => a.data.localeCompare(b.data)).slice(-200) };
}
// Km por dia, pelas leituras do painel e pelos serviços. Usa os últimos 6 meses ou, sem dados
// neles, a leitura anterior mais próxima. null: ainda não há 14 dias entre duas leituras.
const DIAS_RITMO = 180, MIN_RITMO = 14, KM_DIA_MAX = 1500;
function ritmo(d) {
  const fim = { data: d.carro.kmEm, km: d.carro.km };
  let seg = fim, base = null;
  const antes = [...(d.carro.log || []), ...d.servicos].filter(x => x.data < fim.data && x.km > 0)
    .sort((a, b) => b.data.localeCompare(a.data) || b.km - a.km);
  for (const x of antes) {
    // Pula leituras impossíveis, como um dígito a menos.
    if (x.data === seg.data || x.km > seg.km || (seg.km - x.km) / dias(x.data, seg.data) > KM_DIA_MAX) continue;
    const n = dias(x.data, fim.data);
    if (n > DIAS_RITMO && base) break;
    if (n >= MIN_RITMO) base = x;
    seg = x;
  }
  if (!base || base.km === fim.km) return null;
  return { porDia: (fim.km - base.km) / dias(base.data, fim.data), desde: base.data, ate: fim.data };
}
const somaDias = (s, n) => { const d = paraData(s); d.setDate(d.getDate() + n); return iso(d); };
// Perto, mostra o dia. Longe, só o mês: a estimativa não é tão precisa.
const quando = s => dias(hoje(), s) <= 60 ? `por volta de ${fdata(s)}` : `em ${paraData(s).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`;

function situacao(p, d = dados) {
  const ult = recentes(d).find(s => s.itens.includes(p.id));
  if (!ult) return { p, cls: 'sem', txt: 'Sem registro', uso: -1 };
  let fim = '', kmVencido = false, previsto = '', alerta = '';
  let uso = 0, atraso = false, breve = false; const partes = [];
  if (p.km) {
    const r = ult.km + p.km - d.carro.km;
    uso = Math.max(uso, 1 - r / p.km); atraso ||= r <= 0; breve ||= r <= Math.min(1000, p.km * .2); kmVencido = r <= 0;
    partes.push(r > 0 ? `faltam ${fkm(r)}` : r === 0 ? 'vence nesta quilometragem' : `passou ${fkm(-r)}`);
  }
  if (p.meses) {
    fim = somaMeses(ult.data, p.meses); const r = dias(hoje(), fim);
    uso = Math.max(uso, 1 - r / Math.max(1, dias(ult.data, fim))); atraso ||= r <= 0; breve ||= r <= 30;
    partes.push(r > 0 ? `até ${fdata(fim)}` : r === 0 ? 'vence hoje' : `venceu em ${fdata(fim)}`);
  }
  // Estimativa: em que dia o painel chega ao limite, se o ritmo continuar.
  const rit = p.km && !atraso ? ritmo(d) : null, limite = ult.km + p.km;
  if (rit) {
    const n = Math.ceil((limite - d.carro.km) / rit.porDia), dia = n < 3650 ? somaDias(d.carro.kmEm, n) : '';
    // Se o prazo em data vence antes, é ele que vale.
    if (dia && (!fim || dia < fim)) {
      previsto = dia; const falta = dias(hoje(), dia); breve ||= falta <= 30;
      alerta = falta <= 0 ? `Nesse ritmo, já deve ter chegado a ${fkm(limite)}. Confira o painel.`
        : `Nesse ritmo, passa de ${fkm(limite)} ${quando(dia)}${fim ? `, antes do prazo de ${fdata(fim)}` : ''}.`;
    }
  }
  // Item "Não obrigatório": nunca fica vermelho nem conta como vencido.
  const cls = p.flexivel ? (atraso ? 'breve' : 'ok') : atraso ? 'atraso' : breve ? 'breve' : 'ok';
  const conferir = p.flexivel && atraso;
  return { p, ult, fim, kmVencido, previsto, alerta, limite, cls, uso: Math.max(0, uso), conferir, txt: conferir ? 'Vale conferir' : { atraso: 'Fazer agora', breve: 'Em breve', ok: 'Em dia' }[cls], det: partes.join(' ou ') };
}

const SETA = '<svg class="seta" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 2l5 5-5 5"/></svg>';
const CHECK = '<svg class="check" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.500l4 4 8-9"/></svg>';
// Igual em todas as abas: mostra de qual carro são os dados e abre a lista de carros.
function trocar() {
  if (!dados.carro) return '';
  const outro = banco.carros.some(c => c.id !== dados.id && vencidas(c));
  return `<button class="troca" data-acao="carros" aria-label="Carro aberto: ${esc(dados.carro.nome)}. ${outro ? 'Outro carro tem manutenção vencida. ' : ''}Trocar de carro"><span>${esc(dados.carro.nome)}</span><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5l4 4 4-4"/></svg>${outro ? '<i></i>' : ''}</button>`;
}
const topo = (t, acao, rot) => `<div class="topo"><div class="tit"><h1>${t}</h1>${trocar()}</div>${acao ? `<button class="mais" data-acao="${acao}" aria-label="${rot}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>` : ''}</div>`;
const linha = (attrs, corpo) => `<li><button class="lin" ${attrs}><div class="corpo">${corpo}</div>${SETA}</button></li>`;

const vencidas = d => d.plano.filter(p => situacao(p, d).cls === 'atraso').length;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const resumo = b => `${plural(b.carros.length, 'carro', 'carros')} e ${plural(b.carros.reduce((t, c) => t + c.servicos.length, 0), 'serviço', 'serviços')}`;

function odometro(c) {
  const t = String(Math.round(c.km)).padStart(6, '0'), z = t.search(/[1-9]|.$/);
  return `<button class="odo" data-acao="km" aria-label="Quilometragem: ${fkm(c.km)}. Atualizar">
    <div class="num">${[...t].map((d, i) => `<b class="${i < z ? 'zero' : ''}">${d}</b>`).join('')}<span>km</span></div>
    <div class="pe"><div><div class="acao">Atualizar quilometragem</div><div class="suave">Última em ${fdata(c.kmEm)}</div></div>${c.placa ? `<div class="placa">${esc(c.placa)}</div>` : ''}</div></button>`;
}
const linhaServico = s => linha(`data-acao="servico" data-id="${esc(s.id)}"`, `<div class="par"><span>${esc(titulo(s))}</span><span>${s.valor ? freal(s.valor) : ''}</span></div>
  <div class="suave">${fdata(s.data)}, ${fkm(s.km)}${s.oficina ? ', ' + esc(s.oficina) : ''}</div>`);
function notaRitmo() {
  const r = ritmo(dados);
  return `<p class="nota">${r ? `Seu ritmo é de cerca de ${fkm(Math.max(10, Math.round(r.porDia * 3) * 10))} por mês, medido de ${fdata(r.desde)} a ${fdata(r.ate)}. Quanto mais você atualiza a quilometragem, melhor fica a estimativa.`
    : `Para estimar as próximas datas pelo seu ritmo, o app precisa de quilometragens diferentes com pelo menos ${MIN_RITMO} dias entre elas. Atualize o painel de vez em quando ou registre serviços antigos.`}</p>`;
}
const intervalo = p => 'A cada ' + [p.km && fkm(p.km), p.meses && `${p.meses} ${p.meses === 1 ? 'mês' : 'meses'}`].filter(Boolean).join(' ou ');

const telas = {
  inicio() {
    const sit = dados.plano.map(p => situacao(p)), ordem = { atraso: 0, breve: 1, ok: 3 }, lugar = s => s.conferir ? 2 : ordem[s.cls];
    const com = sit.filter(s => s.cls !== 'sem').sort((a, b) => lugar(a) - lugar(b) || b.uso - a.uso);
    const sem = sit.length - com.length;
    return `${topo('Início', 'servico', 'Registrar serviço')}${avisoNuvem()}${odometro(dados.carro)}<h2>Próximas manutenções</h2>
      ${com.length ? `<ul class="grupo">${com.map(s => linha(`data-acao="servico" data-item="${esc(s.p.id)}"`, `<div class="par"><span>${esc(s.p.nome)}</span><span class="st ${s.cls}">${s.txt}</span></div>
        <div class="trilho ${s.cls}"><i style="width:${Math.min(100, s.uso * 100)}%"></i></div><div class="suave">${s.det}</div>${s.alerta ? `<div class="ritmo ${s.cls}">${s.alerta}</div>` : ''}`)).join('')}</ul>
        ${notaRitmo()}
        <p class="nota">Toque em um item para registrar que ele foi feito.${sem ? ` ${sem} ${sem === 1 ? 'item do plano ainda está' : 'itens do plano ainda estão'} sem registro.` : ''}</p>`
        : `<div class="vazio">Registre a última vez que fez cada manutenção, e o app calcula quando será a próxima.<button class="cheio" data-acao="servico">Registrar serviço</button></div>`}`;
  },
  historico() {
    const l = recentes(), ano = hoje().slice(0, 4), soma = x => x.reduce((t, s) => t + s.valor, 0), cab = topo('Histórico', 'servico', 'Registrar serviço');
    if (!l.length) return `${cab}<div class="vazio">Nenhum serviço registrado ainda. Os serviços que você registrar aparecem aqui, separados por ano.</div>`;
    const total = (r, v) => `<li class="lin"><div class="corpo par"><span>${r}</span><span class="valor">${freal(v)}</span></div></li>`;
    return `${cab}<ul class="grupo">${total(`Gasto em ${ano}`, soma(l.filter(s => s.data.startsWith(ano))))}${total('Gasto total', soma(l))}</ul>
      ${[...new Set(l.map(s => s.data.slice(0, 4)))].map(a => `<h2>${a}</h2><ul class="grupo">${l.filter(s => s.data.startsWith(a)).map(linhaServico).join('')}</ul>`).join('')}`;
  },
  plano: () => `${topo('Plano', 'item', 'Adicionar item ao plano')}<div class="grupo antes"><button class="lin" data-acao="sugestoes"><div class="corpo"><div class="acao">Ver sugestões de manutenção</div><div class="suave">${dados.carro.tipo ? plural(sugestoes().length, 'opção', 'opções') + ' para o seu carro' : 'Diga se o carro é a combustão ou elétrico'}</div></div>${SETA}</button></div><ul class="grupo">${dados.plano.map(p => { const s = situacao(p);
    return linha(`data-acao="item" data-id="${esc(p.id)}"`, `<div class="par"><span>${esc(p.nome)}</span><span class="st ${s.cls}">${s.txt}</span></div><div class="suave">${intervalo(p)}${p.flexivel ? '. Não obrigatório' : ''}</div>`); }).join('')}</ul>
    <p class="nota">Os intervalos iniciais são genéricos. Ajuste conforme o manual do seu carro. No botão +, você cria qualquer outro item.</p>`,
  carro() {
    const c = dados.carro, l = (r, v) => `<li class="lin"><div class="corpo par"><span>${r}</span></div><span class="valor">${v}</span></li>`;
    return `${topo('Carro')}<ul class="grupo">${l('Modelo', esc(c.nome))}${l('Tipo', nomeTipo(c.tipo) || 'Não informado')}${l('Placa', esc(c.placa) || 'Não informada')}${l('Quilometragem', fkm(c.km))}
      <li><button class="lin acao" data-acao="carro">Editar carro</button></li>
      <li><button class="lin acao" data-acao="novoCarro">Adicionar outro carro</button></li><li><button class="lin per" data-acao="excluirCarro">Excluir este carro</button></li></ul>
      ${secaoAvisos()}${secaoDrive()}<h2>Backup em arquivo</h2><ul class="grupo"><li><button class="lin acao" data-acao="exportar">Exportar dados</button></li><li><button class="lin acao" data-acao="importar">Importar dados</button></li></ul>
      <p class="nota">Exporte uma cópia para guardar onde quiser.</p>
      <h2>Privacidade</h2><ul class="grupo"><li><a class="lin acao" href="site/privacidade.html" target="_blank" rel="noopener">Política de privacidade</a></li><li><button class="lin per" data-acao="apagarTudo">Apagar meus dados</button></li></ul><input type="file" id="arquivo" accept=".json,application/json" hidden>`;
  }
};
const campo = (id, rot, attrs) => `<div class="campo"><label for="${id}">${rot}</label><input id="${id}" name="${id}" autocomplete="off" ${attrs}></div>`;
const camposCarro = c => `<div class="grupo">${campo('nome', 'Modelo', `required maxlength="40" value="${esc(c?.nome)}" placeholder="Onix 1.0 2019"`)}${campo('placa', 'Placa', `maxlength="8" autocapitalize="characters" value="${esc(c?.placa)}" placeholder="Opcional"`)}${campo('km', 'Km atual', `required inputmode="numeric" value="${esc(c?.km)}" placeholder="0"`)}</div>
  <h2 id="rot-tipo">Tipo do carro</h2><div class="grupo" role="radiogroup" aria-labelledby="rot-tipo">${TIPOS.map(([id, n]) => `<label class="lin"><input class="marca" type="radio" name="tipo" value="${id}" ${c?.tipo === id ? 'checked' : ''}><span class="corpo">${n}</span>${CHECK}</label>`).join('')}</div>`;

function desenhar() {
  // Não redesenha o cadastro inicial enquanto a pessoa digita, só a conta embaixo dele.
  const cadastro = $('#tela [data-form=carro]');
  if (cadastro && !dados.carro && !precisaLogin()) { $('#conta').innerHTML = secaoDrive(); return; }
  $('#abas').hidden = !dados.carro || precisaLogin();
  $('#tela').innerHTML = precisaLogin() ? telaLogin() : dados.carro ? telas[aba]() : `${topo('Qual é o seu carro?')}<form data-form="carro" novalidate>${camposCarro()}
    <p class="nota">Com a quilometragem, o app mostra quando cada manutenção estiver chegando.</p><p class="erro" role="alert"></p><button class="cheio">Começar</button></form><div id="conta">${secaoDrive()}</div>`;
  document.querySelectorAll('#abas button').forEach(b => b.dataset.aba === aba ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const n = dados.carro ? vencidas(dados) : 0;
  $('#abas i').textContent = n || '';
  $('[data-aba=inicio]').setAttribute('aria-label', n ? `Início, ${n} para fazer agora` : 'Início');
}

// A folha entra no histórico para o botão Voltar do Android fechá-la.
const folha = $('#folha'), confirma = $('#confirma');
let sujo = false, forcado = false, aoConfirmar;
function abrir(tit, form, attrs, html, curta, botao = 'Salvar') {
  mostrar(`<form data-form="${form}" novalidate ${attrs}><div class="cab"><div><button type="button" data-acao="cancelar">Cancelar</button><h2>${tit}</h2><button>${botao}</button></div><p class="erro" role="alert"></p></div><div class="conteudo">${html}</div></form>`, curta);
}
function mostrar(html, curta) {
  folha.className = curta ? 'curta' : ''; folha.style.transform = ''; folha.innerHTML = html; sujo = false;
  if (!folha.open) { history.pushState({ folha: 1 }, ''); folha.showModal(); }
  folha.scrollTop = 0;
}
const fechar = () => { forcado = true; history.back(); };
const descartar = () => confirmar('Descartar alterações?', 'O que você preencheu não será salvo.', 'Descartar', fechar);
const cancelar = () => sujo ? descartar() : fechar();
function confirmar(tit, txt, rot, fn) {
  if (confirma.open) return;
  aoConfirmar = fn;
  confirma.innerHTML = `<h2>${tit}</h2><p class="suave">${txt}</p><button class="per" data-acao="confirmar">${rot}</button><button data-acao="desistir" autofocus>Cancelar</button>`;
  confirma.showModal();
}
addEventListener('popstate', () => {
  if (folha.open && sujo && !forcado) { history.pushState({ folha: 1 }, ''); descartar(); }
  else if (folha.open) folha.close();
  forcado = false;
});
folha.addEventListener('input', () => sujo = true);
folha.addEventListener('cancel', e => { if (e.target === folha) { e.preventDefault(); cancelar(); } });
folha.addEventListener('click', e => { if (e.target === folha && e.clientY < folha.getBoundingClientRect().top) cancelar(); });
// Arrastar o cabeçalho para baixo fecha a folha.
let y0 = null;
folha.addEventListener('pointerdown', e => { if (e.target.closest('.cab') && !e.target.closest('button')) { y0 = e.clientY; folha.setPointerCapture(e.pointerId); } });
folha.addEventListener('pointermove', e => { if (y0 !== null) folha.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
folha.addEventListener('pointerup', e => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; folha.style.transform = ''; if (d > 110) cancelar(); });
folha.addEventListener('pointercancel', () => { y0 = null; folha.style.transform = ''; });
const excluir = (id, rot) => id ? `<div class="grupo"><button type="button" class="lin per" data-acao="excluir">${rot}</button></div>` : '';

const acoes = {
  ...acoesDrive,
  ...acoesNativas,
  cancelar,
  confirmar() { confirma.close(); aoConfirmar(); },
  desistir: () => confirma.close(),
  km: () => abrir('Quilometragem', 'km', '', `<div class="grupo">${campo('km', 'Km no painel', `required autofocus inputmode="numeric" value="${dados.carro.km}"`)}</div>`, true),
  carro: () => abrir('Editar carro', 'carro', '', camposCarro(dados.carro) + '<p class="nota">Mudar o tipo troca as sugestões, mas não mexe nos itens que já estão no plano.</p>', true),
  carros: () => mostrar(`<div class="cab"><div><button data-acao="cancelar">Fechar</button><h2>Meus carros</h2><span></span></div></div><div class="conteudo">
    <ul class="grupo">${banco.carros.map(c => { const n = vencidas(c), aberto = c.id === dados.id;
      return `<li><button class="lin" data-acao="usarCarro" data-id="${esc(c.id)}" ${aberto ? 'aria-current="true"' : ''}><div class="corpo"><div>${esc(c.carro.nome)}</div>
        <div class="suave">${c.carro.placa ? esc(c.carro.placa) + ', ' : ''}${fkm(c.carro.km)}</div>${n ? `<div class="st atraso">${plural(n, 'manutenção vencida', 'manutenções vencidas')}</div>` : ''}</div>${aberto ? CHECK : ''}</button></li>`; }).join('')}</ul>
    <div class="grupo"><button class="lin acao" data-acao="novoCarro">Adicionar carro</button></div></div>`, true),
  usarCarro({ id }) {
    try { localStorage.setItem(CHAVE_ATIVO, id); } catch (e) { console.error(e); }
    abrirCarro(id); irAoTopo(); desenhar(); fechar();
  },
  novoCarro: () => abrir('Novo carro', 'carro', 'data-novo="1"', camposCarro() + '<p class="nota">Ele começa com um plano de manutenção para o tipo escolhido, que você pode ajustar.</p>', true),
  excluirCarro() {
    const { id, carro } = dados;
    confirmar(`Excluir ${esc(carro.nome)}?`, 'O histórico e o plano deste carro também serão apagados. Não é possível desfazer.', 'Excluir', () => {
      irAoTopo(); if (gravar({ versao: 2, carros: banco.carros.filter(c => c.id !== id) })) avisar('Carro excluído');
    });
  },
  servico({ id, item }) {
    const s = dados.servicos.find(x => x.id === id) || { itens: item ? [item] : [], data: hoje(), km: dados.carro.km };
    abrir(id ? 'Editar serviço' : 'Novo serviço', 'servico', `data-id="${esc(id)}"`, `
      <div class="grupo">${campo('data', 'Data', `type="date" required max="${hoje()}" value="${s.data}"`)}${campo('km', 'Quilometragem', `required inputmode="numeric" value="${s.km}"`)}${campo('valor', 'Valor (R$)', `inputmode="decimal" placeholder="0,00" value="${s.valor ? s.valor.toFixed(2).replace('.', ',') : ''}"`)}${campo('oficina', 'Oficina', `maxlength="60" placeholder="Opcional" value="${esc(s.oficina)}"`)}</div>
      <h2 id="feito">O que foi feito</h2><div class="grupo" role="group" aria-labelledby="feito">${dados.plano.map(p => `<label class="lin"><input class="marca" type="checkbox" name="itens" value="${esc(p.id)}" ${s.itens.includes(p.id) ? 'checked' : ''}><span class="corpo">${esc(p.nome)}</span>${CHECK}</label>`).join('')}${campo('outro', 'Outro', `maxlength="80" value="${esc(s.outro)}" placeholder="Descreva o serviço"`)}</div>
      <h2>Observações</h2><div class="grupo"><textarea name="obs" maxlength="500" aria-label="Observações" placeholder="Peças, marcas, garantia">${esc(s.obs)}</textarea></div>${excluir(id, 'Excluir serviço')}`);
  },
  sugestoes() {
    if (!dados.carro.tipo) return mostrar(`<div class="cab"><div><button data-acao="cancelar">Cancelar</button><h2>Tipo do carro</h2><span></span></div></div><div class="conteudo">
      <p class="guia">Para sugerir as manutenções certas, diga como é o ${esc(dados.carro.nome)}:</p>
      <ul class="grupo">${TIPOS.map(([id, n]) => `<li><button class="lin acao" data-acao="definirTipo" data-tipo="${id}">${n}</button></li>`).join('')}</ul></div>`, true);
    const l = sugestoes(), grupo = (tit, x) => x.length ? `<h2>${tit}</h2><div class="grupo" role="group" aria-label="${tit}">${x.map(({ item: p }) => `<label class="lin"><input class="marca" type="checkbox" name="sug" value="${p.id}"><span class="corpo"><span>${p.nome}</span><span class="suave bloco">${intervalo(p)}${p.flexivel ? '. Não obrigatório' : ''}</span></span>${CHECK}</label>`).join('')}</div>` : '';
    const html = `${l.length ? '<p class="guia">Marque o que quer acompanhar. O que já está no seu plano não aparece aqui.</p>' : '<p class="guia">Todas as sugestões para este carro já estão no seu plano.</p>'}
      ${grupo(dados.carro.tipo === 'eletrico' ? 'Carro elétrico' : 'Carro a combustão', l.filter(s => s.tipo))}${grupo('Qualquer carro', l.filter(s => !s.tipo))}
      <p class="nota">Os intervalos são genéricos. Depois de adicionar, toque no item para ajustar conforme o manual.${dados.carro.tipo === 'eletrico' ? ' Serviços na parte de alta tensão são só para oficina especializada.' : ''} Para criar um item seu, use o botão + do Plano.</p>`;
    abrir('Sugestões', 'sugestoes', '', html, false, 'Adicionar');
  },
  definirTipo({ tipo }) { if (salvar({ ...dados, carro: { ...dados.carro, tipo } })) acoes.sugestoes(); },
  item({ id }) {
    const p = dados.plano.find(x => x.id === id) || {};
    abrir(id ? 'Editar item' : 'Novo item', 'item', `data-id="${esc(id)}"`, `<div class="grupo">${campo('nome', 'Nome', `required maxlength="60" value="${esc(p.nome)}" placeholder="Palhetas"`)}</div>
      <div class="grupo">${campo('km', 'A cada (km)', `inputmode="numeric" placeholder="Não usar" value="${p.km || ''}"`)}${campo('meses', 'A cada (meses)', `inputmode="numeric" placeholder="Não usar" value="${p.meses || ''}"`)}</div>
      <p class="nota">Com os dois preenchidos, vale o que vencer primeiro.</p>
      <div class="grupo"><label class="lin"><input class="marca" type="checkbox" name="flexivel" ${p.flexivel ? 'checked' : ''}><span class="corpo">Não obrigatório</span>${CHECK}</label></div>
      <p class="nota">Ao passar do prazo, o app só sugere conferir, sem marcar como atrasado. Não use em freios, óleo ou correia dentada.</p>${excluir(id, 'Excluir item')}`, true);
  },
  excluir(_, b) {
    const f = b.closest('form'), id = f.dataset.id;
    const novo = f.dataset.form === 'servico' ? { ...dados, servicos: dados.servicos.filter(s => s.id !== id) }
      : { ...dados, plano: dados.plano.filter(p => p.id !== id),
          // Mantém o nome no histórico mesmo sem o item no plano.
          servicos: dados.servicos.map(s => s.itens.includes(id) ? { ...s, itens: s.itens.filter(i => i !== id), outro: [s.outro, nomeItem(id)].filter(Boolean).join(', ') } : s) };
    const serv = f.dataset.form === 'servico';
    confirmar(serv ? 'Excluir este serviço?' : 'Excluir este item?', serv ? 'Ele sai do histórico e não pode ser recuperado.' : 'O histórico de serviços continua salvo.', 'Excluir', () => { if (salvar(novo)) { fechar(); avisar('Excluído'); } });
  },
  async exportar() {
    const nome = `chave10-${hoje()}.json`, texto = JSON.stringify(banco, null, 2);
    if (ANDROID) {
      try { if (await nativo('exportar', { nome, texto })) avisar('Backup salvo'); } catch (e) { console.error(e); avisar(e.message); }
      return;
    }
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  },
  importar: () => $('#arquivo').click()
};

const inteiro = t => { const s = String(t).trim().replace(/[.\s]/g, ''); return /^\d{1,7}$/.test(s) ? Number(s) : NaN; };
function dinheiro(t) {
  let s = String(t).replace(/[R$\s]/g, ''); if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
const formularios = {
  carro(v, f) {
    const km = inteiro(v.km), novo = !dados.carro || !!f.dataset.novo;
    if (!v.nome) return 'Informe o modelo.';
    if (isNaN(km)) return 'Informe a quilometragem só com números.';
    if (!nomeTipo(v.tipo)) return 'Escolha se o carro é a combustão ou elétrico.';
    if (salvar({ ...(novo ? { ...VAZIO, plano: planoInicial(v.tipo) } : dados), carro: { ...(novo ? {} : dados.carro), nome: v.nome, tipo: v.tipo, placa: v.placa.toUpperCase().replace(/[^A-Z0-9]/g, ''), ...(novo || km !== dados.carro.km ? lerPainel(novo ? {} : dados.carro, km, hoje()) : {}) } }) && folha.open) {
      fechar(); if (novo) { irAoTopo(); aba = 'inicio'; desenhar(); avisar('Carro adicionado'); }
    }
  },
  km(v) {
    const km = inteiro(v.km); if (isNaN(km)) return 'Informe a quilometragem só com números.';
    if (salvar({ ...dados, carro: { ...dados.carro, ...lerPainel(dados.carro, km, hoje()) } })) fechar();
  },
  servico(v, f) {
    const itens = [...f.querySelectorAll('[name=itens]:checked')].map(i => i.value), km = inteiro(v.km), valor = dinheiro(v.valor);
    if (!itens.length && !v.outro) return 'Escolha um item ou descreva o serviço.';
    if (!v.data || v.data > hoje()) return 'Informe uma data até hoje.';
    if (isNaN(km)) return 'Informe a quilometragem só com números.';
    if (isNaN(valor)) return 'Valor inválido. Use, por exemplo, 350,00.';
    const s = { id: f.dataset.id || novoId(), itens, outro: v.outro, data: v.data, km, valor, oficina: v.oficina, obs: v.obs };
    const carro = km > dados.carro.km ? { ...dados.carro, ...lerPainel(dados.carro, km, v.data) } : dados.carro;
    if (salvar({ ...dados, carro, servicos: [...dados.servicos.filter(x => x.id !== s.id), s] })) { fechar(); avisar('Serviço salvo'); }
  },
  sugestoes(_, f) {
    const novos = [...f.querySelectorAll('[name=sug]:checked')].map(i => ({ ...sugestao(i.value) }));
    if (!novos.length) return 'Marque pelo menos uma sugestão.';
    if (salvar({ ...dados, plano: [...dados.plano, ...novos] })) { fechar(); avisar(plural(novos.length, 'item adicionado', 'itens adicionados')); }
  },
  item(v, f) {
    const km = v.km ? inteiro(v.km) : 0, meses = v.meses ? inteiro(v.meses) : 0, id = f.dataset.id;
    if (!v.nome) return 'Informe o nome.';
    if (isNaN(km) || isNaN(meses) || meses > 600) return 'Use só números nos intervalos.';
    if (!km && !meses) return 'Informe um intervalo em km ou em meses.';
    const p = { id: id || novoId(), nome: v.nome, km, meses, flexivel: !!v.flexivel };
    if (salvar({ ...dados, plano: id ? dados.plano.map(x => x.id === id ? p : x) : [...dados.plano, p] })) fechar();
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.aba) { rolagem[aba] = $('#tela').scrollTop; aba = b.dataset.aba; desenhar(); $('#tela').scrollTop = rolagem[aba] || 0; }
  else if (b.dataset.acao) acoes[b.dataset.acao](b.dataset, b);
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, v = {};
  for (const [k, x] of new FormData(f)) v[k] = String(x).trim();
  const erro = f.querySelector('.erro');
  erro.textContent = formularios[f.dataset.form](v, f) || '';
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'arquivo' || !e.target.files[0]) return;
  try {
    const novo = validar(JSON.parse(await e.target.files[0].text()));
    confirmar('Substituir os dados?', `O arquivo tem ${resumo(novo)}. Tudo o que está no app agora será trocado por ele.`, 'Substituir', () => { if (gravar(novo)) avisar('Dados importados'); });
  } catch (err) { console.error(err); avisar('Este arquivo não é um backup válido.'); }
  e.target.value = '';
});
// Ao voltar para o app, atualiza as datas e busca mudanças feitas em outro aparelho.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !confirma.open && !folha.open) sincronizar(); });
desenhar();
if (ANDROID) { enviarAvisos(); sincronizar(); }
