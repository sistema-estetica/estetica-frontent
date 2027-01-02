import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Eye, ShieldCheck, X } from 'lucide-react';
import { formatarInstante } from '../../utils/datasClinica.js';
import { copiarTexto } from '../../utils/copiarTexto.js';

function formatarDataHora(iso, fuso) {
  if (!iso) return '—';
  return (
    formatarInstante(iso, fuso, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) || String(iso)
  );
}

/**
 * Modal de visualização completa das orientações enviadas + trilha de prova jurídica (IP, timestamps, SHA-256) + PDF.
 */
export function OrientacaoProvaModal({
  open,
  envio,
  pacienteNome = '',
  fuso,
  onClose,
  toast,
}) {
  const [hashCopiado, setHashCopiado] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !envio) return null;

  const snapshot = envio?.snapshot && typeof envio.snapshot === 'object' ? envio.snapshot : {};
  const blocos = Array.isArray(snapshot.blocos) ? snapshot.blocos : [];
  const status = String(envio?.status || '').toUpperCase();

  const handleCopiarHash = async () => {
    if (!envio?.snapshotHash) return;
    if (!(await copiarTexto(envio.snapshotHash))) {
      toast?.error?.('Não foi possível copiar o hash.');
      return;
    }
    setHashCopiado(true);
    toast?.success?.('Hash SHA-256 copiado.');
    setTimeout(() => setHashCopiado(false), 2000);
  };

  const handleBaixarPdf = async () => {
    try {
      const { baixarOrientacoesPdf } = await import('../../utils/pdf/orientacoesPdf.js');
      baixarOrientacoesPdf({ ...envio, pacienteNome, fuso });
    } catch {
      toast?.error?.('Erro ao gerar PDF das orientações.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[360] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="orientacao-prova-modal-title"
      onClick={() => onClose?.()}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#00a88e]">
              <ShieldCheck className="h-5 w-5" strokeWidth={2.2} aria-hidden />
            </span>
            <div>
              <h3
                id="orientacao-prova-modal-title"
                className="text-[16px] font-bold text-[#0f172a]"
              >
                Orientações Pós-Procedimento · Prova Jurídica
              </h3>
              <p className="text-[12.5px] text-[#64748b]">
                {pacienteNome ? `${pacienteNome} · ` : ''}
                {snapshot.profissionalNome
                  ? `${snapshot.profissionalNome}${snapshot.profissionalRegistro ? ` (${snapshot.profissionalRegistro})` : ''}`
                  : envio.criadoPorNome || 'Equipe clínica'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Fechar prova jurídica"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Blocos completos */}
          <div className="space-y-3">
            {blocos.map((bloco, bIdx) => (
              <section
                key={`${bloco.procedimentoNome || bIdx}-${bIdx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <h4 className="mb-2.5 text-[14px] font-bold text-[#0f172a]">
                  {bloco.procedimentoNome || 'Orientações'}
                </h4>
                <ol className="space-y-1.5 text-[13.5px] text-[#334155]">
                  {(Array.isArray(bloco.itens) ? bloco.itens : []).map((item, iIdx) => (
                    <li key={iIdx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">
                        {iIdx + 1}
                      </span>
                      <span className="leading-snug">{item}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>

          {/* Trilha de auditoria e selo SHA-256 */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h4 className="mb-3 text-[12px] font-bold uppercase tracking-wider text-slate-500">
              Registro eletrônico de integridade
            </h4>
            <dl className="grid gap-2.5 text-[13px] sm:grid-cols-2">
              <div>
                <dt className="text-[11.5px] font-semibold text-slate-500">Status</dt>
                <dd className="font-semibold text-[#0f172a]">{status || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-semibold text-slate-500">Link gerado em</dt>
                <dd className="text-[#334155]">{formatarDataHora(envio.enviadoEm, fuso)}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-semibold text-slate-500">Validade do link</dt>
                <dd className="text-[#334155]">{formatarDataHora(envio.expiraEm, fuso)}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-semibold text-slate-500">Destino (WhatsApp)</dt>
                <dd className="text-[#334155]">{envio.destino || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-semibold text-slate-500">Disparado no WhatsApp</dt>
                <dd className="text-[#334155]">
                  {envio.disparadoWhatsappEm
                    ? formatarDataHora(envio.disparadoWhatsappEm, fuso)
                    : 'Não registrado'}
                </dd>
              </div>
              <div className="flex items-start gap-1.5">
                <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden />
                <div>
                  <dt className="text-[11.5px] font-semibold text-slate-500">Visualizado após CPF</dt>
                  <dd className="text-[#334155]">
                    {envio.visualizadoEm
                      ? `${formatarDataHora(envio.visualizadoEm, fuso)}${envio.visualizadoIp ? ` · IP ${envio.visualizadoIp}` : ''}`
                      : 'Ainda não visualizado'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
                <div>
                  <dt className="text-[11.5px] font-semibold text-slate-500">Recebimento confirmado</dt>
                  <dd className="text-[#334155]">
                    {envio.confirmadoEm
                      ? `${formatarDataHora(envio.confirmadoEm, fuso)}${envio.confirmadoIp ? ` · IP ${envio.confirmadoIp}` : ''}`
                      : 'Aguardando confirmação'}
                  </dd>
                </div>
              </div>
            </dl>

            {envio.snapshotHash ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <div className="min-w-0">
                  <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    SHA-256 do Snapshot Imutável
                  </span>
                  <code className="block truncate text-[11.5px] text-slate-700">
                    {envio.snapshotHash}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={handleCopiarHash}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-100"
                >
                  {hashCopiado ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
          <button
            type="button"
            onClick={handleBaixarPdf}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[13px] font-semibold text-[#334155] hover:bg-slate-100"
          >
            <Download className="h-4 w-4" />
            Baixar PDF
          </button>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="inline-flex h-10 items-center rounded-xl bg-[#00a88e] px-5 text-[13px] font-semibold text-white hover:bg-[#00967f]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
