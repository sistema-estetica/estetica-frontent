import React, { useEffect, useState } from 'react';
import { AlertTriangle, X, XCircle } from 'lucide-react';
import { planejamentosApi } from '../../services/api.js';
import { fetchMotivosCancelamentoCached } from '../../utils/agendaCancelamentoMotivo.js';
import { textoAgendamentosQueFicam } from '../../utils/planoAgendamentosFuturos.js';

const CAMPO =
  'w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] text-ink-900 outline-none focus:border-[#00a88e]';

/** O que o servidor diz que dá para cancelar junto. Sem permissão ou se a busca falhar: `futuros` nulo. */
function useAgendamentosFuturos(planoId, habilitado) {
  const [estado, setEstado] = useState({ futuros: null, conferindo: habilitado });
  useEffect(() => {
    if (!habilitado) return undefined;
    let vivo = true;
    planejamentosApi.agendamentosFuturos(planoId).then(
      (futuros) => vivo && setEstado({ futuros: futuros ?? null, conferindo: false }),
      () => vivo && setEstado({ futuros: null, conferindo: false }),
    );
    return () => {
      vivo = false;
    };
  }, [planoId, habilitado]);
  return estado;
}

function PlanoEncerrarConfirmModalInner({
  planoId,
  podeCancelarAgendamentos,
  onCancel,
  onConfirm,
  agendamentosFuturosCount = 0,
}) {
  const { futuros, conferindo } = useAgendamentosFuturos(
    planoId,
    Boolean(podeCancelarAgendamentos && planoId),
  );
  const [cancelarJunto, setCancelarJunto] = useState(false);
  const [motivos, setMotivos] = useState([]);
  const [falhaMotivos, setFalhaMotivos] = useState(false);
  const [motivoId, setMotivoId] = useState('');
  const [texto, setTexto] = useState('');

  const cancelaveis = futuros?.cancelaveis ?? 0;
  const queFicam = textoAgendamentosQueFicam(futuros);
  const motivo = motivos.find((m) => String(m.motivoCancelamentoId) === motivoId);
  const exigeTexto = String(motivo?.codigo ?? '').toLowerCase() === 'outro';
  const faltaMotivo = cancelarJunto && (!motivo || (exigeTexto && !texto.trim()));

  const marcar = (marcado) => {
    setCancelarJunto(marcado);
    if (!marcado || motivos.length > 0) return;
    setFalhaMotivos(false);
    fetchMotivosCancelamentoCached().then(setMotivos, () => setFalhaMotivos(true));
  };

  const confirmar = () => {
    if (!cancelarJunto) {
      onConfirm?.();
      return;
    }
    onConfirm?.({
      motivoCancelamentoId: motivoId,
      ...(exigeTexto ? { motivoCancelamentoTexto: texto.trim() } : {}),
    });
  };

  const count =
    Number.isFinite(agendamentosFuturosCount) && agendamentosFuturosCount > 0
      ? Math.floor(agendamentosFuturosCount)
      : 0;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[230] flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-md motion-reduce:backdrop-blur-none sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plano-encerrar-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div className="w-full max-w-md animate-in fade-in slide-in-from-bottom-4 rounded-xl border border-ink-200 bg-white shadow-agenda-lg motion-reduce:animate-none sm:slide-in-from-bottom-0">
        <div className="flex items-start gap-3 border-b border-ink-150 p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-status-danger-bg text-status-danger">
            <AlertTriangle className="h-5 w-5" strokeWidth={2.2} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="plano-encerrar-title"
              className="font-display text-[17px] font-extrabold leading-snug text-ink-900"
            >
              Cancelar plano?
            </h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-ink-500">
              O plano deixará de estar ativo e o tratamento será interrompido. Esta ação não pode
              ser desfeita.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="shrink-0 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-600"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <div className="px-5 pt-4">
          {conferindo ? (
            <p className="text-[12.5px] leading-relaxed text-ink-500">Conferindo agendamentos…</p>
          ) : cancelaveis > 0 ? (
            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-[13px] font-semibold leading-snug text-ink-900">
                <input
                  type="checkbox"
                  checked={cancelarJunto}
                  onChange={(e) => marcar(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-status-danger"
                />
                <span>
                  {cancelaveis === 1
                    ? 'Cancelar também o agendamento futuro vinculado'
                    : `Cancelar também os ${cancelaveis} agendamentos futuros vinculados`}
                </span>
              </label>
              {cancelarJunto && (
                <select
                  aria-label="Motivo do cancelamento"
                  value={motivoId}
                  onChange={(e) => setMotivoId(e.target.value)}
                  className={CAMPO}
                >
                  <option value="">Motivo do cancelamento</option>
                  {motivos.map((m) => (
                    <option key={m.motivoCancelamentoId} value={m.motivoCancelamentoId}>
                      {m.nome || m.codigo}
                    </option>
                  ))}
                </select>
              )}
              {cancelarJunto && exigeTexto && (
                <input
                  type="text"
                  aria-label="Descreva o motivo"
                  placeholder="Descreva o motivo"
                  maxLength={500}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  className={CAMPO}
                />
              )}
              {cancelarJunto && falhaMotivos && (
                <p role="alert" className="text-[12.5px] text-status-danger-ink">
                  Não foi possível carregar os motivos. Desmarque e marque de novo.
                </p>
              )}
              {queFicam && (
                <p className="text-[12.5px] leading-relaxed text-ink-500">{queFicam}</p>
              )}
            </div>
          ) : queFicam ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900">
              {queFicam}
            </div>
          ) : count > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900">
              {count === 1
                ? '1 agendamento futuro vinculado não será cancelado automaticamente. Se necessário, cancele-o na Agenda.'
                : `${count} agendamentos futuros vinculados não serão cancelados automaticamente. Se necessário, cancele-os na Agenda.`}
            </div>
          ) : (
            <p className="text-[12.5px] leading-relaxed text-ink-500">
              Agendamentos existentes na Agenda não são cancelados automaticamente.
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-col-reverse gap-2 border-t border-ink-150 p-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl border border-ink-200 bg-white px-4 text-[13px] font-semibold text-ink-600 hover:bg-ink-50"
          >
            Manter plano
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={faltaMotivo}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-status-danger/30 bg-white px-4 text-[13px] font-semibold text-status-danger-ink transition-colors hover:bg-status-danger-bg disabled:cursor-not-allowed disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" aria-hidden />
            <span>Cancelar plano</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlanoEncerrarConfirmModal({
  open,
  planoId,
  podeCancelarAgendamentos = false,
  onCancel,
  onConfirm,
  agendamentosFuturosCount = 0,
}) {
  if (!open) return null;

  return (
    <PlanoEncerrarConfirmModalInner
      key={planoId}
      planoId={planoId}
      podeCancelarAgendamentos={podeCancelarAgendamentos}
      onCancel={onCancel}
      onConfirm={onConfirm}
      agendamentosFuturosCount={agendamentosFuturosCount}
    />
  );
}
