'use strict';
// Login com Google e cópia dos dados em um arquivo no Drive do usuário.
// O escopo drive.file só dá acesso aos arquivos criados por este app.
const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
const ARQUIVO = 'chave10.json';
const CHAVE_DRIVE = 'manutencao-carro-drive-v1';
const API = 'https://www.googleapis.com/';

// md5 é o conteúdo do Drive na última sincronização; pendente indica mudança local ainda não enviada.
// dono é a última conta que guardou estes dados; continua lembrado depois de sair.
let nuvem = { email: null, dono: null, md5: null, pendente: false, em: null };
try { nuvem = { ...nuvem, ...JSON.parse(localStorage.getItem(CHAVE_DRIVE)) }; } catch (e) { console.error(e); }
let token = null, validade = 0, estado = '', ocupado = false, repetir = false;
const temToken = () => token && Date.now() < validade;
function guardarNuvem(m) {
  nuvem = { ...nuvem, ...m };
  try { localStorage.setItem(CHAVE_DRIVE, JSON.stringify(nuvem)); } catch (e) { console.error(e); }
}

// Carregado antes do toque, senão o navegador bloqueia a janela de login.
if (GOOGLE_CLIENT_ID && !ANDROID) {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true; document.head.append(s);
}
// No Android, o login é o nativo: o Google recusa login dentro de WebView.
async function obterTokenNativo(opcoes) {
  token = await nativo('token', { email: nuvem.email || '', ...opcoes });
  validade = Date.now() + 50 * 60 * 1000;
}
// No Android, renova o acesso da mesma conta sem mostrar nada. No navegador, é preciso um toque.
async function renovarToken() {
  if (!ANDROID) return false;
  try { await obterTokenNativo({ silencioso: true }); return true; } catch (e) { console.warn(e.message); return false; }
}
function obterToken(trocar) {
  if (ANDROID) return obterTokenNativo({ trocar: !!trocar });
  return new Promise((ok, falha) => {
    if (!GOOGLE_CLIENT_ID) return falha(new Error('O login ainda não foi configurado (config.js).'));
    if (!window.google?.accounts?.oauth2) return falha(new Error('Não foi possível falar com o Google. Verifique a internet.'));
    google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: ESCOPO, prompt: trocar ? 'select_account' : '', login_hint: trocar ? undefined : nuvem.email || undefined,
      callback: r => {
        if (r.error) return falha(new Error('O Google não autorizou o login.'));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) return falha(new Error('Permita o acesso ao Drive para salvar os dados.'));
        token = r.access_token; validade = Date.now() + (r.expires_in - 60) * 1000; ok();
      },
      error_callback: e => falha(new Error(e.type === 'popup_closed' ? 'Login cancelado.' : 'Não foi possível abrir o login do Google.'))
    }).requestAccessToken();
  });
}

// Só dá para revogar com um token válido. Devolve se o Google confirmou.
function revogar(t, email) {
  if (ANDROID) return nativo('revogar', { email }).catch(e => { console.error(e); return false; });
  return new Promise(ok => {
    if (!t || !window.google?.accounts?.oauth2) return ok(false);
    setTimeout(() => ok(false), 8000);
    google.accounts.oauth2.revoke(t, r => ok(!!r?.successful));
  });
}
function confirmarManual() {
  if (confirma.open) return;
  confirma.innerHTML = `<h2>Falta remover o acesso no Google</h2><p class="suave">Você saiu do app, mas não foi possível cancelar a autorização por aqui. Remova o app em myaccount.google.com/connections.</p><button data-acao="desistir" autofocus>Entendi</button>`;
  confirma.showModal();
}

async function api(caminho, opcoes = {}) {
  let r;
  try { r = await fetch(API + caminho, { ...opcoes, headers: { ...opcoes.headers, Authorization: 'Bearer ' + token } }); }
  catch { throw new Error('Sem conexão com o Drive.'); }
  if (r.status === 401) {
    // O Android guarda o token por um tempo; sem isto, devolveria o mesmo token recusado.
    if (ANDROID) await nativo('limparToken', { token }).catch(console.error);
    token = null; throw new Error('O login expirou.'); }
  if (!r.ok) {
    const motivo = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason;
    if (motivo === 'storageQuotaExceeded') throw new Error('Sua conta Google está sem espaço. Libere espaço para salvar no Drive.');
    throw new Error(`O Drive respondeu com erro ${r.status}.`);
  }
  return r.status === 204 ? null : r.json();
}
const buscar = async () => (await api('drive/v3/files?' + new URLSearchParams({
  q: `name='${ARQUIVO}' and trashed=false`, orderBy: 'modifiedTime desc', pageSize: 1, fields: 'files(id,md5Checksum)' }))).files[0];
async function enviar(id) {
  const texto = JSON.stringify(banco, null, 2), lim = 'limite' + novoId();
  const corpo = [JSON.stringify(id ? {} : { name: ARQUIVO, mimeType: 'application/json' }), texto]
    .map(p => `--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${p}\r\n`).join('') + `--${lim}--`;
  const f = await api(`upload/drive/v3/files${id ? '/' + id : ''}?uploadType=multipart&fields=id,md5Checksum`,
    { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${lim}` }, body: corpo });
  // Se algo mudou durante o envio, continua pendente.
  const mudou = JSON.stringify(banco, null, 2) !== texto;
  guardarNuvem({ dono: nuvem.email, md5: f.md5Checksum, pendente: mudou, em: Date.now() });
  if (mudou) repetir = true;
}
async function lerArquivo(f) {
  try { return validar(await api(`drive/v3/files/${f.id}?alt=media`)); }
  catch (e) { throw e.message === 'Formato inválido' || e instanceof SyntaxError ? new Error('O arquivo no Drive está ilegível.') : e; }
}
async function baixar(f) {
  const novo = await lerArquivo(f);
  if (!gravar(novo, dados.id, true)) throw new Error('Não foi possível salvar neste aparelho.');
  guardarNuvem({ dono: nuvem.email, md5: f.md5Checksum, pendente: false, em: Date.now() });
}

// escolha: 'drive' ou 'local', só depois de o usuário resolver um conflito.
async function sincronizar(escolha) {
  if (!nuvem.email) return desenhar();
  if (ocupado) { repetir = true; return; }
  ocupado = true; repetir = false;
  if (!temToken() && !await renovarToken()) { ocupado = false; return desenhar(); }
  estado = 'Sincronizando'; desenhar();
  try {
    const f = await buscar();
    if (!f) {
      if (dados.carro && nuvem.dono && nuvem.dono !== nuvem.email && escolha !== 'local') { estado = 'Nada foi enviado para esta conta'; perguntarDono(); }
      else if (dados.carro) await enviar();
    }
    else if (escolha === 'local') await enviar(f.id);
    else if (escolha === 'drive' || (!dados.carro && !nuvem.pendente)) await baixar(f);
    else if (f.md5Checksum === nuvem.md5) { if (nuvem.pendente) await enviar(f.id); else guardarNuvem({ em: Date.now() }); }
    else if (nuvem.md5 && !nuvem.pendente) await baixar(f);
    else {
      const remoto = await lerArquivo(f);
      if (JSON.stringify(remoto) === JSON.stringify(banco)) guardarNuvem({ dono: nuvem.email, md5: f.md5Checksum, pendente: false, em: Date.now() });
      else { estado = 'Há duas versões dos dados'; perguntarVersao(remoto); }
    }
    if (estado === 'Sincronizando') estado = '';
  } catch (e) { console.error(e); estado = e.message; }
  ocupado = false; desenhar();
  if (repetir) sincronizar();
}
function perguntarVersao(remoto) {
  if (confirma.open) return;
  const n = b => resumo(b) + (b.carros.length ? ` (${b.carros.map(c => `${esc(c.carro.nome)}, ${fkm(c.carro.km)}`).join('; ')})` : '');
  confirma.innerHTML = `<h2>Quais dados você quer manter?</h2><p class="suave">No Drive: ${n(remoto)}. Neste aparelho: ${n(banco)}. A versão não escolhida será substituída.</p>
    <button data-acao="usarDrive">Manter os do Drive</button><button data-acao="usarLocal">Manter os deste aparelho</button><button data-acao="desistir" autofocus>Decidir depois</button>`;
  confirma.showModal();
}
// Os dados deste aparelho são de outra conta: nunca enviar sem perguntar.
function perguntarDono() {
  if (confirma.open) return;
  confirma.innerHTML = `<h2>Enviar os dados para outra conta?</h2><p class="suave">Os dados deste aparelho são de ${esc(nuvem.dono)}. Você entrou com ${esc(nuvem.email)}.</p>
    <button data-acao="usarLocal">Enviar para esta conta</button><button class="per" data-acao="comecarDoZero">Apagar daqui e começar do zero</button><button data-acao="desistir" autofocus>Não enviar</button>`;
  confirma.showModal();
}
async function conectar(trocar) {
  // Bloqueia sincronizações até saber de quem é o novo token.
  if (ocupado) return avisar('Aguarde a sincronização terminar.');
  ocupado = true;
  try {
    await obterToken(trocar);
    const { user } = await api('drive/v3/about?fields=user(emailAddress)');
    // Outra conta: esquece o que se sabia do arquivo da conta anterior.
    if (user.emailAddress !== nuvem.email) guardarNuvem({ email: user.emailAddress, md5: null, pendente: false, em: null });
  } catch (e) { console.error(e); token = null; ocupado = false; avisar(e.message); return; }
  ocupado = false;
  await sincronizar();
}

// Apaga primeiro no Drive: se falhar, nada é apagado do aparelho e dá para tentar de novo.
async function apagarTudo() {
  if (ocupado) return avisar('Aguarde a sincronização terminar.');
  ocupado = true; clearTimeout(espera);
  let t = null;
  const comConta = !!nuvem.email, email = nuvem.email;
  try {
    if (comConta) {
      if (!temToken()) await obterToken(false);
      const { user } = await api('drive/v3/about?fields=user(emailAddress)');
      if (user.emailAddress !== nuvem.email) { token = null; throw new Error(`Entre com a conta ${nuvem.email}.`); }
      const q = new URLSearchParams({ q: `name='${ARQUIVO}'`, pageSize: 100, fields: 'files(id)' });
      for (const f of (await api('drive/v3/files?' + q)).files) await api('drive/v3/files/' + f.id, { method: 'DELETE' });
      t = token;
    }
    localStorage.removeItem(CHAVE); localStorage.removeItem(CHAVE_ATIVO); localStorage.removeItem(CHAVE_DRIVE); desligarAvisos();
  } catch (e) { console.error(e); ocupado = false; avisar('Nada foi apagado deste aparelho. ' + e.message); return desenhar(); }
  banco = BANCO_VAZIO; dados = VAZIO; irAoTopo();
  nuvem = { email: null, dono: null, md5: null, pendente: false, em: null };
  token = null; estado = ''; ocupado = repetir = false; aba = 'inicio'; desenhar();
  if (!comConta || await revogar(t, email)) avisar('Todos os seus dados foram apagados.');
  else confirmarManual();
}

const acoesDrive = {
  entrar: () => conectar(true),
  sincronizar: () => temToken() ? sincronizar() : conectar(false),
  usarDrive() { confirma.close(); sincronizar('drive'); },
  usarLocal() { confirma.close(); sincronizar('local'); },
  comecarDoZero() {
    confirma.close();
    confirmar('Apagar os dados deste aparelho?', `Eles não serão enviados para ${esc(nuvem.email)}. O que não estiver no Drive de ${esc(nuvem.dono)} será perdido.`, 'Apagar', () => {
      if (gravar(BANCO_VAZIO, null, true)) { estado = ''; guardarNuvem({ dono: null, md5: null, pendente: false, em: null }); desenhar(); }
    });
  },
  apagarTudo() {
    if (ocupado) return avisar('Aguarde a sincronização terminar.');
    const drive = nuvem.email ? ` e o arquivo ${ARQUIVO} do Drive de ${esc(nuvem.email)}`
      : nuvem.dono ? `. O arquivo no Drive de ${esc(nuvem.dono)} não será apagado: para isso, entre na conta antes` : '';
    confirmar('Apagar todos os seus dados?', `Isso apaga todos os carros, históricos e planos deste aparelho${drive}. Não é possível desfazer.`, 'Apagar tudo', apagarTudo);
  },
  sair() {
    if (ocupado) return avisar('Aguarde a sincronização terminar.');
    confirmar('Sair da conta?', (nuvem.pendente ? 'Há alterações que ainda não foram para o Drive. ' : '') + (dados.carro ? 'Para ver seus carros, será preciso entrar de novo. Os dados continuam neste aparelho e o arquivo continua no Drive. ' : 'Nada é apagado do Drive. ') + 'O app perde a autorização em todos os aparelhos.', 'Sair', async () => {
      if (ocupado) return avisar('Aguarde a sincronização terminar.');
      const t = temToken() ? token : null, email = nuvem.email;
      token = null; estado = ''; clearTimeout(espera);
      guardarNuvem({ email: null, md5: null, pendente: false, em: null }); desenhar();
      if (await revogar(t, email)) avisar('Você saiu e o acesso foi removido.');
      else confirmarManual();
    });
  }
};

const LOGO_G = '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const botaoGoogle = `<button class="google" data-acao="entrar">${LOGO_G}Fazer login com o Google</button>`;
// O login é obrigatório. Depois dele, o app abre mesmo sem internet ou com a autorização vencida.
const precisaLogin = () => !nuvem.email;
const telaLogin = () => `<div class="login"><p class="marca-app"><img src="icone.svg" alt="" width="64" height="64">Chave 10</p><h1>Suas manutenções no seu Google Drive</h1>
  <p>Entre com sua conta Google para usar o app. Os dados ficam no seu Drive, e você os recupera se trocar de celular.</p>${botaoGoogle}
  ${banco.carros.length ? `<div class="quieto"><p class="nota">Há ${resumo(banco)} neste aparelho${nuvem.dono ? `, da conta ${esc(nuvem.dono)}` : ''}. Entre para ver.</p><button class="depois" data-acao="apagarTudo">Apagar os dados deste aparelho</button></div>` : ''}
  <p class="nota">O app só acessa o arquivo que ele mesmo cria, chamado ${ARQUIVO}. <a href="site/privacidade.html" target="_blank" rel="noopener">Política de privacidade</a></p></div>`;
const situacaoNuvem = () => estado || (!temToken() ? (nuvem.pendente ? 'Alterações não enviadas' : 'Desconectado') : nuvem.pendente ? 'Alterações não enviadas'
  : nuvem.em ? 'Salvo em ' + new Date(nuvem.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Conectado');
const secaoDrive = () => `<h2>Google Drive</h2>
    <ul class="grupo"><li class="lin"><div class="corpo"><div>${esc(nuvem.email)}</div><div class="suave">${esc(situacaoNuvem())}</div></div></li>
    <li><button class="lin acao" data-acao="sincronizar" ${ocupado ? 'disabled' : ''}>Sincronizar agora</button></li>
    <li><button class="lin acao" data-acao="entrar" ${ocupado ? 'disabled' : ''}>Trocar de conta</button></li><li><button class="lin per" data-acao="sair">Sair da conta</button></li></ul>`;
const avisoNuvem = () => nuvem.email && !ocupado && (estado || (nuvem.pendente && !temToken()))
  ? `<button class="lin alerta" data-acao="sincronizar"><div class="corpo"><div>${esc(situacaoNuvem())}</div><div class="suave">Seus dados estão salvos neste aparelho.</div></div><span class="acao">Sincronizar</span></button>` : '';

let espera;
function aoSalvar() {
  if (!nuvem.email) return;
  guardarNuvem({ pendente: true });
  clearTimeout(espera); espera = setTimeout(() => sincronizar(), 1500);
}
addEventListener('online', () => sincronizar());
