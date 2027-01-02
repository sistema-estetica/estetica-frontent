import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import AppRoot from './components/AppRoot.jsx'
import { ToastProvider } from './contexts/ToastContext.jsx'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router'
import { flushSync } from 'react-dom'
import { criarRotas } from './rotas/roteador.jsx'
import { consumirChavesAntigas } from './rotas/legado.js'
import { ehFalhaDeArquivo } from './pwa/falhaDeArquivo.js'
import { estaTravado } from './pwa/travaAtualizacao.js'
import { aoMostrarPagina } from './pwa/recarregarAoVoltar.js'
import { ehRotaPublica } from './pwa/ehRotaPublica.js'
import AvisoAtualizacao from './pwa/AvisoAtualizacao.jsx'
import { iniciarEscutaInstalacao } from './pwa/instalarApp.js'

const CHAVE_RECARGA = 'chunk_reload_attempted'
const TITULO_FALLBACK = 'Falha ao carregar o app'
const TEXTO_FALLBACK =
  'Não foi possível abrir a página. Confira sua internet e recarregue. Se continuar, tente de novo em alguns minutos.'

function criar(tag, estilo, texto) {
  const el = document.createElement(tag)
  el.style.cssText = estilo
  if (texto) el.textContent = texto
  return el
}

// A tela de fallback é escrita direto no #root; sem #root só resta o console.
// Tudo entra como texto: mensagem de erro nunca vira HTML.
function renderFatalBootError(erro) {
  const raiz = document.getElementById('root')
  if (!raiz) {
    console.error('Falha ao inicializar o app:', erro)
    return
  }
  const detalhe = erro?.message || String(erro ?? '')
  const caixa = criar('div', 'padding:24px;font-family:sans-serif')
  caixa.append(
    criar('h1', 'font-size:18px;margin:0 0 8px', TITULO_FALLBACK),
    criar('p', 'margin:0 0 8px', TEXTO_FALLBACK),
    criar('pre', 'white-space:pre-wrap', detalhe)
  )
  raiz.replaceChildren(caixa)
}

// Erro solto com a tela de pé não apaga nada: o paciente pode estar no meio da ficha ou da assinatura.
// Só pinta o fallback se não há tela, inclusive quando o React desmonta tudo logo depois do erro.
function tratarErroSolto(erro) {
  const raiz = document.getElementById('root')
  if (!raiz?.hasChildNodes()) {
    renderFatalBootError(erro)
    return
  }
  console.error('Erro solto, tela mantida:', erro)
  setTimeout(() => {
    if (!raiz.hasChildNodes()) renderFatalBootError(erro)
  }, 0)
}

// Falha de chunk sem nada na tela: recarrega uma única vez por sessão; devolve true se recarregou.
// Com a tela de pé não recarrega: apagaria o que a pessoa está digitando.
function recarregarUmaVez(mensagem) {
  if (!ehFalhaDeArquivo(mensagem)) return false
  if (document.getElementById('root')?.hasChildNodes()) return false
  if (sessionStorage.getItem(CHAVE_RECARGA)) return false
  sessionStorage.setItem(CHAVE_RECARGA, 'true')
  window.location.reload()
  return true
}

const AVISOS_DE_ERRO_IGNORADOS = [
  'ResizeObserver loop completed with undelivered notifications',
  'ResizeObserver loop limit exceeded',
  'AbortError',
  'The object can not be found here',
  'NotFoundError',
]
const AVISOS_DE_REJEICAO_IGNORADOS = [
  'AbortError',
  'ResizeObserver',
  'The object can not be found here',
  'NotFoundError',
]

window.addEventListener('error', (event) => {
  const mensagem = event?.message || event?.error?.message || ''
  // Erros benignos de ResizeObserver, abortos e desmontagem no iOS
  if (AVISOS_DE_ERRO_IGNORADOS.some((aviso) => mensagem.includes(aviso))) return
  if (recarregarUmaVez(mensagem)) return
  tratarErroSolto(event?.error || event?.message)
})

window.addEventListener('unhandledrejection', (event) => {
  const motivo = event?.reason
  const mensagem = motivo?.message || String(motivo || '')
  const benigno =
    AVISOS_DE_REJEICAO_IGNORADOS.some((aviso) => mensagem.includes(aviso)) ||
    motivo?.name === 'AbortError' ||
    motivo?.name === 'NotFoundError'
  if (benigno) return
  if (recarregarUmaVez(mensagem)) return
  tratarErroSolto(motivo)
})

// O navegador avisa cedo que dá para instalar: a escuta liga antes da primeira tela.
iniciarEscutaInstalacao()

// Previne inconsistências do bfcache no iOS restaurando páginas em estado quebrado
window.addEventListener('pageshow', (event) =>
  aoMostrarPagina(event, {
    estaTravado,
    recarregar: () => window.location.reload(),
    publica: ehRotaPublica(window.location.pathname),
  })
)

try {
  const raiz = document.getElementById('root')
  if (!raiz) throw new Error('Elemento #root nao encontrado em index.html')

  // O app inicializou com sucesso: remove a flag de tentativa de reload de chunk
  sessionStorage.removeItem(CHAVE_RECARGA)

  const destino = consumirChavesAntigas(window.location.pathname)
  if (destino) window.history.replaceState(null, '', destino)
  const roteador = createBrowserRouter(criarRotas(<AppRoot />))

  createRoot(raiz).render(
    <StrictMode>
      <ToastProvider>
        <RouterProvider router={roteador} flushSync={flushSync} />
        <AvisoAtualizacao router={roteador} />
      </ToastProvider>
    </StrictMode>
  )
} catch (erro) {
  renderFatalBootError(erro)
}
