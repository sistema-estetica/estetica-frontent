import { useSyncExternalStore } from 'react'
import { Download } from 'lucide-react'
import { aoMudarInstalacao, instalarApp, modoInstalacao } from './instalarApp'

const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-accent-deep'
const CLASSES = {
  lateral: `mb-1 flex min-h-[44px] w-full items-center gap-3 rounded-xl px-4 py-3 text-[14px] font-bold text-app-accent-deep transition-all hover:bg-app-nav-hover active:bg-app-nav-active ${FOCO}`,
  gaveta: `mb-1 flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 text-sm font-semibold text-app-accent-deep hover:bg-app-nav-hover ${FOCO}`,
  trilho: `mx-auto mb-1 flex h-10 w-10 toque:h-11 toque:w-11 items-center justify-center rounded-xl text-app-accent-deep transition-all hover:bg-app-nav-hover active:bg-app-nav-active ${FOCO}`,
}

/** Caminho permanente para instalar, acima do "Sair do Sistema". Some quando o app já está instalado ou o aparelho não instala. */
export default function ItemInstalarApp({ variante = 'lateral', aoTocar }) {
  const modo = useSyncExternalStore(aoMudarInstalacao, modoInstalacao)
  if (!modo) return null
  const trilho = variante === 'trilho'
  const tocar = () => {
    instalarApp() // primeiro: a janela do navegador precisa nascer do próprio clique
    aoTocar?.()
  }
  return (
    <button
      type="button"
      onClick={tocar}
      title={trilho ? 'Instalar o app' : undefined}
      aria-label={trilho ? 'Instalar o app' : undefined}
      className={CLASSES[variante] || CLASSES.lateral}
    >
      <Download className="h-5 w-5 shrink-0" strokeWidth={2.5} />
      {trilho ? null : <span>Instalar o app</span>}
    </button>
  )
}
