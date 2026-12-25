'use strict';
// Conversa com o código Android (Ponte.kt). No navegador, ANDROID é falso e nada disso é usado.
const ANDROID = location.hostname === 'appassets.androidplatform.net' || !!window.Android;
const CHAVE_AVISOS = 'manutencao-carro-avisos';
const pedidos = new Map();
let ultimoPedido = 0;

if (window.Android) window.Android.onmessage = e => {
  const r = JSON.parse(e.data), p = pedidos.get(r.id);
  if (!p) return;
  pedidos.delete(r.id);
  if ('erro' in r) p.falha(new Error(r.erro)); else p.ok(r.valor);
};
function nativo(tipo, dados = {}) {
  return new Promise((ok, falha) => {
    if (!window.Android) return falha(new Error('Atualize o "Android System WebView" na Play Store.'));
    const id = ++ultimoPedido;
    pedidos.set(id, { ok, falha });
    window.Android.postMessage(JSON.stringify({ ...dados, tipo, id }));
  });
}

// O botão Voltar do Android pergunta aqui primeiro. true: já foi tratado.
function voltar() {
  if (confirma.open) { confirma.close(); return true; }
  if (folha.open) { cancelar(); return true; }
  if (dados.carro && !precisaLogin() && aba !== 'inicio') { $('[data-aba=inicio]').click(); return true; }
  return false;
}

const avisosAtivos = () => ANDROID && localStorage.getItem(CHAVE_AVISOS) === '1';
// Manda ao Android os prazos de todos os carros. Ele confere uma vez por dia, mesmo com o app fechado.
function enviarAvisos() {
  if (!avisosAtivos()) return;
  const itens = banco.carros.flatMap(c => c.plano.map(p => ({ p, s: situacao(p, c) })).filter(({ s }) => s.ult)
    .map(({ p, s }) => ({ chave: [c.id, p.id, s.ult.id, s.fim].join('|'), carro: c.carro.nome, item: p.nome, data: s.fim, kmVencido: s.kmVencido, previsto: s.previsto, flexivel: p.flexivel, limite: fkm(s.limite) })));
  const carros = banco.carros.map(c => ({ id: c.id, nome: c.carro.nome, kmEm: c.carro.kmEm }));
  nativo('avisos', { ativo: true, itens, carros }).catch(console.error);
}
function desligarAvisos() {
  localStorage.removeItem(CHAVE_AVISOS);
  if (ANDROID) nativo('avisos', { ativo: false }).catch(console.error);
}
const acoesNativas = {
  async avisos() {
    if (avisosAtivos()) { desligarAvisos(); desenhar(); return avisar('Avisos desligados'); }
    try {
      if (!await nativo('permitirAvisos')) return avisar('Permita as notificações do Chave 10 nas configurações do celular.');
      localStorage.setItem(CHAVE_AVISOS, '1');
      enviarAvisos(); desenhar(); avisar('Avisos ligados');
    } catch (e) { console.error(e); avisar(e.message); }
  },
  async testarAviso() {
    try {
      if (!await nativo('permitirAvisos')) return avisar('Permita as notificações do Chave 10 nas configurações do celular.');
      await nativo('testarAviso'); avisar('Feche o app: o aviso chega em alguns segundos.');
    } catch (e) { console.error(e); avisar(e.message); }
  },
  ajustesDoApp: () => nativo('ajustesDoApp').catch(e => { console.error(e); avisar(e.message); })
};
const secaoAvisos = () => !ANDROID ? '' : `<h2>Avisos no celular</h2><ul class="grupo"><li><button class="lin" data-acao="avisos" role="switch" aria-checked="${avisosAtivos()}">
  <span class="corpo">Avisar sobre manutenções</span><span class="chave"></span></button></li>${avisosAtivos() ? `<li><button class="lin acao" data-acao="testarAviso">Testar aviso</button></li>
  <li><button class="lin acao" data-acao="ajustesDoApp">Abrir configurações do celular</button></li>` : ''}</ul>
  <p class="nota">Avisa 7 dias antes da data, 15 dias antes de chegar ao limite de km no seu ritmo, quando vence e quando faz 30 dias que a quilometragem não é atualizada.${avisosAtivos() ? ' Se o teste não chegar com o app fechado, permita nas configurações o início automático e a bateria sem restrições.' : ''}</p>`;
