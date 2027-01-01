import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ViewportDialog } from '../shared/ViewportDialog.jsx';
import { ViewportDialogLayerContext } from '../shared/viewportDialogLayerContext.js';

/** Tempo decorrido seguro: omite se `iniciadoEm` for nulo/inválido (nunca "NaN min"). */
function formatarTempoDecorrido(iniciadoEm, agoraMs) {
  const inicio = Date.parse(iniciadoEm || '');
  if (!Number.isFinite(inicio)) return '';
  const min = Math.max(0, Math.floor((agoraMs - inicio) / 60000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

function ConfirmarTrocaPacienteBody({
  consultaAberta,
  totalOutrasAbertas,
  novoPacienteNome,
  onVoltarParaAberta,
  onConfirmarNova,
  onClose,
}) {
  const [agoraMs, setAgoraMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setAgoraMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const pacienteAberta = String(consultaAberta?.pacienteNome || '').trim() || 'paciente em andamento';
  const pacienteNovo = String(novoPacienteNome || '').trim() || 'este paciente';
  const tempo = formatarTempoDecorrido(consultaAberta?.iniciadoEm, agoraMs);
  const extrasCount =
    Number.isFinite(totalOutrasAbertas) && totalOutrasAbertas > 1
      ? totalOutrasAbertas - 1
      : 0;
  const extrasTexto =
    extrasCount > 0 ? `(+ ${extrasCount} ${extrasCount === 1 ? 'outra' : 'outras'})` : '';

  return (
    <div className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50">
          <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id="confirmar-troca-paciente-consulta-title"
            className="text-[16px] font-bold text-[#0f172a]"
          >
            Consulta em andamento
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
            Você já tem uma consulta aberta para{' '}
            <strong className="font-semibold text-[#0f172a]">{pacienteAberta}</strong>
            {tempo ? (
              <span className="tabular-nums text-[#64748b]"> (há {tempo})</span>
            ) : null}
            {extrasTexto ? (
              <span className="font-medium text-[#64748b]"> {extrasTexto}</span>
            ) : null}
            . Deseja voltar para esse atendimento ou iniciar também para{' '}
            <strong className="font-semibold text-[#0f172a]">{pacienteNovo}</strong>?
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          data-dialog-initial-focus
          onClick={() => onVoltarParaAberta?.()}
          className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#00a88e] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#00967f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00a88e]/20"
        >
          Voltar para {pacienteAberta}
        </button>
        <button
          type="button"
          onClick={() => onConfirmarNova?.()}
          className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-2.5 text-[14px] font-semibold text-[#0f172a] transition-colors hover:bg-[#f1f5f9] focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-400/20"
        >
          Iniciar também para {pacienteNovo}
        </button>
        <button
          type="button"
          onClick={() => onClose?.()}
          className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#64748b] transition-colors hover:bg-[#f8fafc] focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300/30"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/**
 * Confirmação ao iniciar atendimento de outro paciente quando já existe consulta em andamento.
 * Abre na camada z-index 235 (acima do AgendaDaySheet z-[215] e IniciarAtendimentoToleranciaModal z-[230]).
 *
 * @param {{
 *   open: boolean,
 *   consultaAberta: { id?: string, pacienteNome?: string, iniciadoEm?: string } | null,
 *   totalOutrasAbertas?: number,
 *   novoPacienteNome?: string,
 *   onVoltarParaAberta?: () => void,
 *   onConfirmarNova?: () => void,
 *   onClose?: () => void,
 * }} props
 */
export function ConfirmarTrocaPacienteConsultaModal({
  open,
  consultaAberta,
  totalOutrasAbertas = 1,
  novoPacienteNome = '',
  onVoltarParaAberta,
  onConfirmarNova,
  onClose,
}) {
  const isOpen = Boolean(open && consultaAberta);

  return (
    <ViewportDialogLayerContext.Provider value={235}>
      <ViewportDialog
        open={isOpen}
        onDismiss={onClose}
        titleId="confirmar-troca-paciente-consulta-title"
      >
        {isOpen ? (
          <ConfirmarTrocaPacienteBody
            key={consultaAberta?.id || 'aberta'}
            consultaAberta={consultaAberta}
            totalOutrasAbertas={totalOutrasAbertas}
            novoPacienteNome={novoPacienteNome}
            onVoltarParaAberta={onVoltarParaAberta}
            onConfirmarNova={onConfirmarNova}
            onClose={onClose}
          />
        ) : null}
      </ViewportDialog>
    </ViewportDialogLayerContext.Provider>
  );
}
