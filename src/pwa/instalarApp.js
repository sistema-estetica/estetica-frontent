// Instalar o app (PWA) na tela de início. O estado mora fora do React porque o aviso do navegador
// ("dá para instalar") pode chegar antes da primeira tela.
export const HOST_ANTIGO = 'sistemadeestetica.netlify.app'
const CHAVE_NUNCA = 'esteli_instalar_nunca'
const CHAVE_SESSAO = 'esteli_instalar_fechado'

let evento = null
let instalado = false
let folhaIos = false
const nuncaMem = new Set()
const fechadoMem = new Set()
const ouvintes = new Set()
const avisar = () => ouvintes.forEach((cb) => cb())

export function aoMudarInstalacao(cb) { ouvintes.add(cb); return () => { ouvintes.delete(cb) } }

function abertoPeloIcone() {
  try {
    return window.matchMedia?.('(display-mode: standalone)')?.matches === true || navigator.standalone === true
  } catch { return false }
}

// iPad novo se apresenta como Mac; o toque denuncia.
function ehIos() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** 'nativo': o navegador abre a janela de instalar. 'ios': caminho manual (Compartilhar). null: não oferecer. */
export function modoInstalacao(host = window.location.hostname) {
  if (instalado || host === HOST_ANTIGO || abertoPeloIcone()) return null
  if (evento) return 'nativo'
  return ehIos() ? 'ios' : null
}

export function folhaIosAberta() { return folhaIos }
export function fecharFolhaIos() { if (folhaIos) { folhaIos = false; avisar() } }

/** Abre o caminho de instalar deste aparelho. Chamar direto do clique (o navegador exige o gesto). */
export async function instalarApp() {
  const modo = modoInstalacao()
  if (modo === 'ios') { folhaIos = true; avisar(); return 'ios' }
  if (modo !== 'nativo') return 'indisponivel'
  const e = evento
  evento = null // o aviso do navegador só serve para uma janela
  avisar()
  try {
    e.prompt()
    const escolha = await e.userChoice
    if (escolha?.outcome !== 'accepted') return 'recusado'
    instalado = true
    avisar()
    return 'instalado'
  } catch { return 'indisponivel' }
}

const chave = (base, usuarioId) => `${base}:${usuarioId || 'anon'}`
const ler = (deposito, k) => { try { return deposito().getItem(k) === '1' } catch { return false } }
const gravar = (deposito, k) => { try { deposito().setItem(k, '1') } catch { /* sem armazenamento: vale a memória */ } }

/** O convite não aparece: a pessoa marcou "Não aparecer novamente", ou já fechou neste login. */
export function conviteDispensado(usuarioId) {
  const id = usuarioId || 'anon'
  return nuncaMem.has(id) || fechadoMem.has(id)
    || ler(() => localStorage, chave(CHAVE_NUNCA, id)) || ler(() => sessionStorage, chave(CHAVE_SESSAO, id))
}

/** Fecha o convite. Sem `nuncaMais` ele volta no próximo login; com `nuncaMais`, não volta para esta pessoa neste aparelho. */
export function fecharConvite(usuarioId, { nuncaMais = false } = {}) {
  const id = usuarioId || 'anon'
  fechadoMem.add(id)
  gravar(() => sessionStorage, chave(CHAVE_SESSAO, id))
  if (nuncaMais) {
    nuncaMem.add(id)
    gravar(() => localStorage, chave(CHAVE_NUNCA, id))
  }
  avisar()
}

/** Saiu do sistema: o "fechei por agora" acaba; o "nunca mais" fica. */
export function esquecerConviteFechado() {
  fechadoMem.clear()
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i)
      if (k?.startsWith(`${CHAVE_SESSAO}:`)) sessionStorage.removeItem(k)
    }
  } catch { /* sem armazenamento */ }
  avisar()
}

/** Só para os testes: volta o estado ao de uma página recém-aberta. */
export function reiniciarInstalacao() {
  evento = null
  instalado = false
  folhaIos = false
  nuncaMem.clear()
  fechadoMem.clear()
  avisar()
}

export function iniciarEscutaInstalacao() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // sem a barrinha do navegador: quem convida é o sistema
    evento = e
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    evento = null
    instalado = true
    avisar()
  })
}
