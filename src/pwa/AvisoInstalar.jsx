import { useId, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Check, Share, SquarePlus, X } from 'lucide-react'
import { ViewportDialog } from '../components/shared/ViewportDialog.jsx'
import {
  aoMudarInstalacao, conviteDispensado, fecharConvite, fecharFolhaIos, folhaIosAberta, instalarApp, modoInstalacao,
} from './instalarApp'
import { aoMudarFaixaAtualizacao, lerFaixaAtualizacao } from './seloAtualizacao'
import { aoMudarTrava, estaTravado } from './travaAtualizacao'

// Mesma cara do aviso de atualização (AvisoAtualizacao.jsx).
const BTN_CLARO =
  'whitespace-nowrap rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-[#0f766e] toque:min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f766e]'
const BTN_VAZADO =
  'whitespace-nowrap rounded-lg border border-white bg-transparent px-3 py-1.5 text-sm font-medium text-white toque:min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f766e]'

const ehToque = () => { try { return window.matchMedia?.('(pointer: coarse)')?.matches === true } catch { return false } }

function Convite({ modo, usuarioId }) {
  const [nuncaMais, setNuncaMais] = useState(false)
  const texto = modo === 'nativo' && !ehToque() ? 'Instale o Esteli neste computador' : 'Coloque o Esteli na tela de início'
  const instalar = () => {
    instalarApp() // primeiro: a janela do navegador precisa nascer do próprio clique
    fecharConvite(usuarioId, { nuncaMais })
  }
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 top-[calc(3.5rem+env(safe-area-inset-top,0px))] lg:top-[4.5rem] sm:left-auto sm:right-4 sm:max-w-md rounded-xl bg-[#0f766e] text-white shadow-lg"
      style={{ zIndex: 25, fontFamily: 'Inter, sans-serif' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3">
        <span className="text-sm font-medium">{texto}</span>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={instalar} className={BTN_CLARO}>
            Instalar
          </button>
          <button type="button" onClick={() => fecharConvite(usuarioId, { nuncaMais })} className={BTN_VAZADO}>
            Agora não
          </button>
        </div>
      </div>
      <label className="flex min-h-[40px] cursor-pointer items-center gap-2 px-4 pb-1 text-[13px] text-white/90 toque:min-h-[44px]">
        <input
          type="checkbox"
          checked={nuncaMais}
          onChange={(e) => setNuncaMais(e.target.checked)}
          className="h-4 w-4 shrink-0 rounded border-white accent-white"
        />
        Não aparecer novamente
      </label>
    </div>,
    document.body,
  )
}

function Passo({ n, icone, children }) {
  const Icone = icone
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-app-nav-active text-sm font-bold text-app-accent-deep">{n}</span>
      <span className="min-w-0 flex-1 text-[15px] leading-snug text-[#0f172a]">{children}</span>
      <Icone className="h-6 w-6 shrink-0 text-[#0f766e]" strokeWidth={2} aria-hidden />
    </li>
  )
}

/** iPhone e iPad: o navegador não deixa o sistema abrir a instalação, então mostramos os três toques. */
function FolhaIos({ aberta }) {
  const titulo = useId()
  return (
    <ViewportDialog open={aberta} onDismiss={fecharFolhaIos} titleId={titulo} className="self-end sm:self-center">
      <div className="px-5 pb-5 pt-4" style={{ fontFamily: 'Inter, sans-serif' }}>
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 id={titulo} className="text-[17px] font-bold text-[#0f172a]">Colocar o Esteli na tela de início</h2>
          <button
            type="button"
            onClick={fecharFolhaIos}
            aria-label="Fechar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#64748b] focus:outline-none focus-visible:ring-2 focus-visible:ring-app-accent-deep"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <p className="mb-1 text-sm text-[#475569]">No iPhone são três toques, aqui no próprio navegador:</p>
        <ol className="divide-y divide-[#eef2f2]">
          <Passo n={1} icone={Share}>
            Toque em <strong>Compartilhar</strong>, na barra do navegador. Se não aparecer, toque antes nos três pontinhos.
          </Passo>
          <Passo n={2} icone={SquarePlus}>
            Escolha <strong>Adicionar à Tela de Início</strong>.
          </Passo>
          <Passo n={3} icone={Check}>
            Toque em <strong>Adicionar</strong>. Pronto.
          </Passo>
        </ol>
        <button
          type="button"
          data-dialog-initial-focus
          onClick={fecharFolhaIos}
          className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#00a88e] text-[15px] font-semibold text-white transition-colors hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-vivid-teal-500/40"
        >
          Entendi
        </button>
      </div>
    </ViewportDialog>
  )
}

/**
 * Convite para instalar o app + folha de instruções do iPhone. Mora na área logada.
 * `semConvite`: telas de atendimento, onde nada pode interromper (o item do menu continua valendo).
 * O convite também espera o aviso de atualização sair e qualquer trabalho não salvo terminar.
 */
export default function AvisoInstalar({ usuarioId, semConvite = false }) {
  const modo = useSyncExternalStore(aoMudarInstalacao, modoInstalacao)
  const folha = useSyncExternalStore(aoMudarInstalacao, folhaIosAberta)
  const dispensado = useSyncExternalStore(aoMudarInstalacao, () => conviteDispensado(usuarioId))
  const travado = useSyncExternalStore(aoMudarTrava, estaTravado)
  const atualizando = useSyncExternalStore(aoMudarFaixaAtualizacao, lerFaixaAtualizacao)
  const convite = Boolean(modo) && !dispensado && !semConvite && !travado && !atualizando && !folha
  return (
    <>
      {convite ? <Convite modo={modo} usuarioId={usuarioId} /> : null}
      <FolhaIos aberta={folha} />
    </>
  )
}
