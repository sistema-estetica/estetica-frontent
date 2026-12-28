import React, { useEffect, useRef } from 'react';
import { Check, UserX } from 'lucide-react';
import { ViewportDialog } from '../shared/ViewportDialog.jsx';
import { ViewportDialogLayerContext } from '../shared/viewportDialogLayerContext.js';

/**
 * Logo depois de abrir, o toque é ignorado por este tempo: o segundo toque de um toque
 * duplo no botão da agenda não confirma nem fecha a pergunta.
 */
export const TRAVA_TOQUE_DUPLO_MS = 350;

/** Acima do resumo do dia e do detalhe da semana (215), na camada dos fluxos da agenda (230). */
const CAMADA = 230;

const ACOES = {
  realizado: {
    titulo: 'Marcar como realizado?',
    confirmar: 'Marcar realizado',
    Icon: Check,
    icone: 'border-blue-200 bg-blue-50 text-blue-700',
    botao: 'bg-[#00a88e] text-white hover:bg-[#008f78] focus-visible:ring-[#00a88e]/20',
  },
  nao_compareceu: {
    titulo: 'Marcar como não compareceu?',
    confirmar: 'Marcar não compareceu',
    Icon: UserX,
    icone: 'border-orange-200 bg-orange-50 text-orange-700',
    botao: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500/20',
  },
};

function hm(valor) {
  return String(valor || '').slice(0, 5);
}

/**
 * Pergunta antes de marcar "Realizado" ou "Não compareceu" na agenda.
 * Mostra o paciente e cada agendamento que vai mudar (um ou o grupo inteiro).
 * Abre por cima do resumo do dia e do detalhe da semana (z-[215]).
 *
 * @param {{
 *   open: boolean,
 *   acao: 'realizado' | 'nao_compareceu',
 *   items?: Array<{ agendaId?: string, pacienteNome?: string, procedimentoNome?: string, horaInicio?: string }>,
 *   gravando?: boolean,
 *   onConfirmar: () => void,
 *   onVoltar: () => void,
 * }} props
 */
export function AgendaConfirmarStatusModal({
  open,
  acao,
  items = [],
  gravando = false,
  onConfirmar,
  onVoltar,
}) {
  const config = ACOES[acao] || ACOES.realizado;
  const aberto = Boolean(open && items.length > 0);
  const abertoEmRef = useRef(0);

  useEffect(() => {
    if (aberto) abertoEmRef.current = Date.now();
  }, [aberto]);

  const toqueCedoDemais = () => Date.now() - abertoEmRef.current < TRAVA_TOQUE_DUPLO_MS;

  const voltar = () => {
    if (gravando) return;
    onVoltar?.();
  };

  // Esc fecha só a pergunta: é tratado antes das janelas de baixo (folha do dia, detalhe da semana).
  useEffect(() => {
    if (!aberto) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (!gravando) onVoltar?.();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [aberto, gravando, onVoltar]);

  const paciente = items[0]?.pacienteNome || 'Paciente';
  const total = items.length;
  const { Icon } = config;

  return (
    <ViewportDialogLayerContext.Provider value={CAMADA}>
      <ViewportDialog
        open={aberto}
        onDismiss={() => {
          if (toqueCedoDemais()) return;
          voltar();
        }}
        titleId="agenda-confirmar-status-title"
      >
        <div className="px-5 py-4">
          <div className="mb-4 flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${config.icone}`}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <h2 id="agenda-confirmar-status-title" className="text-[16px] font-bold text-[#0f172a]">
              {config.titulo}
            </h2>
          </div>
          <p className="text-[14px] leading-relaxed text-[#475569]">
            <span className="font-semibold text-[#0f172a]">{paciente}</span>
            {total > 1 ? ` · ${total} procedimentos` : null}
          </p>
          <ul className="mb-6 mt-2 space-y-1 text-[14px] leading-relaxed text-[#475569]">
            {items.map((item, i) => (
              <li key={item.agendaId || i} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-[#0f172a]">{hm(item.horaInicio)}</span>
                <span className="min-w-0 break-words">{item.procedimentoNome || 'Sem procedimento'}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              data-dialog-initial-focus
              onClick={voltar}
              disabled={gravando}
              className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-semibold text-[#475569] transition-colors hover:bg-[#f8fafc] focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-400/20 disabled:opacity-50"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={() => {
                if (gravando || toqueCedoDemais()) return;
                onConfirmar?.();
              }}
              disabled={gravando}
              className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-4 disabled:opacity-60 ${config.botao}`}
            >
              {gravando ? 'Gravando…' : config.confirmar}
            </button>
          </div>
        </div>
      </ViewportDialog>
    </ViewportDialogLayerContext.Provider>
  );
}
