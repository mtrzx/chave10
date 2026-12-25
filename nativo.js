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
      enviarAvisos(); desenhar(); await acoesNativas.guiaAvisos();
    } catch (e) { console.error(e); avisar(e.message); }
  },
  async testarAviso() {
    try {
      if (!await nativo('permitirAvisos')) return avisar('Permita as notificações do Chave 10 nas configurações do celular.');
      await nativo('testarAviso'); if (folha.open) fechar(); avisar('Teste marcado. Feche o app agora e espere alguns segundos.');
    } catch (e) { console.error(e); avisar(e.message); }
  },
  // Várias marcas impedem apps fechados de trabalhar, e só a pessoa pode liberar.
  async guiaAvisos() {
    const marca = await nativo('marca').catch(() => ''), xiaomi = /xiaomi|redmi|poco/i.test(marca);
    const passos = ['Toque em <strong>Abrir configurações do celular</strong>, logo abaixo.',
      ...(xiaomi ? ['Ligue <strong>Início automático</strong>. Sem isso, o celular pode impedir o aviso.'] : []),
      `Em <strong>${xiaomi ? 'Economia de bateria' : 'Bateria'}</strong>, escolha <strong>Sem restrições</strong>.`,
      'Volte aqui e toque em <strong>Testar aviso</strong>. Depois feche o app e espere alguns segundos.'];
    mostrar(`<div class="cab"><div><span></span><h2>Receber os avisos</h2><button type="button" data-acao="cancelar">Pronto</button></div></div>
      <div class="conteudo"><p class="guia">Os avisos estão ligados. Para chegarem mesmo com o app fechado, falta liberar o Chave 10 no celular:</p>
      <ol class="guia">${passos.map(p => `<li>${p}</li>`).join('')}</ol>
      <ul class="grupo"><li><button class="lin acao" data-acao="ajustesDoApp">Abrir configurações do celular</button></li><li><button class="lin acao" data-acao="testarAviso">Testar aviso</button></li></ul>
      <p class="nota">Teste uma vez só. Se você repetir em seguida, o Android pode segurar o aviso por até 1 hora.</p>
      <p class="nota">Os nomes podem mudar conforme o celular. O aviso diário chega entre 9h e 10h, só quando há algo para fazer.</p></div>`);
  },
  ajustesDoApp: () => nativo('ajustesDoApp').catch(e => { console.error(e); avisar(e.message); })
};
const secaoAvisos = () => !ANDROID ? '' : `<h2>Avisos no celular</h2><ul class="grupo"><li><button class="lin" data-acao="avisos" role="switch" aria-checked="${avisosAtivos()}">
  <span class="corpo">Avisar sobre manutenções</span><span class="chave"></span></button></li>${avisosAtivos() ? `<li><button class="lin acao" data-acao="guiaAvisos">O aviso não chega? Veja o que liberar</button></li>
  <li><button class="lin acao" data-acao="testarAviso">Testar aviso</button></li>` : ''}</ul>
  <p class="nota">Avisa 7 dias antes da data, 15 dias antes de chegar ao limite de km no seu ritmo, quando vence e quando faz 30 dias que a quilometragem não é atualizada.</p>`;
