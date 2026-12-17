import React from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { NoViewport } from '../shared/NoViewport.jsx';

export const COPY_ENCERRAR_SEM_TERMO =
  'Há um procedimento selecionado que ainda não tem termo assinado. Se encerrar agora, ele não será registrado como realizado no prontuário.';

export function ConsultaEncerrarConfirmModal({
  open,
  message,
  onCancel,
  onConfirm,
  finishingMode,
  procedimentoSemTermo = false,
  orientacoesResumo = null,
  onRevisarOrientacoes = null,
  pacienteSemCpf = false,
}) {
  if (!open) return null;
  const isBusy = finishingMode != null;
  const blocosResumo = Array.isArray(orientacoesResumo?.blocos) ? orientacoesResumo.blocos : [];
  const totalTopicos =
    typeof orientacoesResumo?.totalTopicos === 'number'
      ? orientacoesResumo.totalTopicos
      : blocosResumo.reduce((acc, b) => acc + (Array.isArray(b?.itens) ? b.itens.length : 0), 0);
  const mostrarFaixaOrientacoes = blocosResumo.length > 0 || typeof onRevisarOrientacoes === 'function';

  return (
    <NoViewport>
    <div
      className="fixed inset-0 z-[320] flex overflow-y-auto bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encerrar-consulta-title"
    >
      <div className="m-auto w-full max-w-md rounded-xl border border-[#e2e8f0] bg-white p-6 shadow-2xl">
        <h4 id="encerrar-consulta-title" className="text-[16px] font-bold text-[#0f172a]">
          Encerrar ou Sair da consulta?
        </h4>
        <p className="mt-2 text-[14px] text-[#475569]">{message}</p>
        {procedimentoSemTermo ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900">
            {COPY_ENCERRAR_SEM_TERMO}
          </p>
        ) : null}
        {mostrarFaixaOrientacoes ? (
          <div className="mt-3 rounded-lg border border-teal-200/80 bg-teal-50/70 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#00a88e]" strokeWidth={2.2} aria-hidden />
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-teal-950">
                    Orientações pós prontas
                  </p>
                  <p className="truncate text-[12px] text-teal-800">
                    {blocosResumo.length > 0
                      ? blocosResumo
                          .map((b) => `${b.procedimentoNome} (${Array.isArray(b.itens) ? b.itens.length : 0})`)
                          .join(' · ')
                      : `${totalTopicos} tópico(s)`}
                  </p>
                </div>
              </div>
              {typeof onRevisarOrientacoes === 'function' ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onRevisarOrientacoes()}
                  className="shrink-0 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[12px] font-semibold text-teal-800 transition-colors hover:bg-teal-50 disabled:opacity-50"
                >
                  Revisar
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        {pacienteSemCpf ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
            <span>
              Paciente sem CPF cadastrado: o atendimento será finalizado normalmente, mas o link público com confirmação por CPF não será gerado.
            </span>
          </div>
        ) : null}
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onConfirm('finalizar')}
            className="h-11 w-full rounded-lg bg-[#00a88e] px-4 text-[14px] font-semibold text-white hover:bg-[#00967f] disabled:opacity-50 flex items-center justify-center"
          >
            {finishingMode === 'finalizar' ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Finalizando...
              </span>
            ) : (
              'Finalizar Atendimento'
            )}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onConfirm('sair')}
            className="h-11 w-full rounded-lg bg-[#f1f5f9] px-4 text-[14px] font-semibold text-[#475569] hover:bg-[#e2e8f0] disabled:opacity-50 flex items-center justify-center"
          >
            {finishingMode === 'sair' ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#475569] border-t-transparent" />
                Salvando rascunho...
              </span>
            ) : (
              'Apenas Sair (Manter em andamento)'
            )}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="h-11 w-full rounded-lg border border-[#e2e8f0] bg-white px-4 text-[14px] font-semibold text-[#64748b] hover:bg-[#f8fafc] disabled:opacity-50"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
    </NoViewport>
  );
}
