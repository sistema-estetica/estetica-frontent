import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, MessageCircle, X } from 'lucide-react';
import { orientacoesEnvioApi } from '../../services/api.js';
import { copiarTexto } from '../../utils/copiarTexto.js';
import { AVISO_WHATSAPP_BLOQUEADO, abrirWhatsApp } from '../../utils/whatsapp.js';

/**
 * Modal exibido logo após o encerramento da consulta (ou geração no Retorno) quando o backend
 * devolve `orientacaoEnvio != null`, permitindo enviar via WhatsApp ou copiar a mensagem em 1 clique.
 */
export function OrientacoesEnvioPosModal({
  open,
  envio,
  pacienteNome = '',
  onClose,
  onIrParaProntuario,
  onMarcarEnviado,
  toast,
}) {
  const [copiadoId, setCopiadoId] = useState(null);
  const marcandoInFlightRef = useRef(new Set());
  const envioKey = envio?.orientacaoEnvioId || envio?.tokenLink || 'atual';
  const copiado = open && copiadoId === envioKey;

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !envio) return null;

  const blocos = Array.isArray(envio?.snapshot?.blocos) ? envio.snapshot.blocos : [];
  const totalTopicos = blocos.reduce(
    (acc, b) => acc + (Array.isArray(b?.itens) ? b.itens.length : 0),
    0,
  );
  const mensagem = String(envio?.mensagemWhatsApp || '').trim();
  const urlWhatsApp = String(envio?.urlWhatsApp || '').trim();

  const registrarDisparoBestEffort = () => {
    const id = envio?.orientacaoEnvioId;
    if (!id) return;
    if (String(envio?.status || '').toUpperCase() !== 'PENDENTE') return;
    if (envio?.disparadoWhatsappEm || envio?.visualizadoEm || envio?.confirmadoEm) return;
    if (marcandoInFlightRef.current.has(id)) return;
    marcandoInFlightRef.current.add(id);

    const promessa =
      typeof onMarcarEnviado === 'function'
        ? Promise.resolve(onMarcarEnviado(envio))
        : typeof orientacoesEnvioApi?.marcarEnviado === 'function'
          ? orientacoesEnvioApi.marcarEnviado(id)
          : Promise.resolve(null);

    promessa
      .catch(() => null)
      .finally(() => {
        marcandoInFlightRef.current.delete(id);
      });
  };

  const handleEnviarWhatsApp = () => {
    if (!urlWhatsApp) return;
    if (!abrirWhatsApp(urlWhatsApp)) {
      toast?.error?.(AVISO_WHATSAPP_BLOQUEADO);
      return;
    }
    registrarDisparoBestEffort();
  };

  const handleCopiar = async () => {
    if (!mensagem) return;
    if (!(await copiarTexto(mensagem))) {
      toast?.error?.('Não foi possível copiar automaticamente.');
      return;
    }
    setCopiadoId(envioKey);
    toast?.success?.('Mensagem copiada para a área de transferência.');
    registrarDisparoBestEffort();
    setTimeout(() => setCopiadoId((prev) => (prev === envioKey ? null : prev)), 2500);
  };

  const handleIrProntuario = () => {
    if (typeof onIrParaProntuario === 'function') {
      onIrParaProntuario();
    } else {
      onClose?.();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="orientacoes-envio-pos-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" strokeWidth={2.2} aria-hidden />
            </span>
            <div>
              <h4
                id="orientacoes-envio-pos-title"
                className="text-[16px] font-bold text-[#0f172a]"
              >
                Orientações pós prontas para envio
              </h4>
              <p className="mt-0.5 text-[13px] text-[#64748b]">
                {pacienteNome ? `${pacienteNome} · ` : ''}
                {blocos.length} {blocos.length === 1 ? 'procedimento' : 'procedimentos'} ·{' '}
                {totalTopicos} {totalTopicos === 1 ? 'tópico' : 'tópicos'} · link válido por 30 dias
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Fechar modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </div>

        {blocos.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {blocos.map((b, idx) => (
              <span
                key={`${b.procedimentoNome || idx}-${idx}`}
                className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[12px] font-semibold text-teal-800"
              >
                {b.procedimentoNome} ({Array.isArray(b.itens) ? b.itens.length : 0})
              </span>
            ))}
          </div>
        ) : null}

        {mensagem ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">
              <span>Prévia da mensagem (WhatsApp)</span>
              {envio?.destino ? <span>Destino: {envio.destino}</span> : null}
            </div>
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
              {mensagem}
            </p>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleEnviarWhatsApp}
            disabled={!urlWhatsApp}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1fb858] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MessageCircle className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            Enviar no WhatsApp agora
            <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden />
          </button>

          <button
            type="button"
            onClick={handleCopiar}
            disabled={!mensagem}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copiado ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" strokeWidth={2.4} aria-hidden />
                Mensagem copiada!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" strokeWidth={2.2} aria-hidden />
                Copiar mensagem
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleIrProntuario}
            className="inline-flex h-10 w-full items-center justify-center rounded-xl text-[13.5px] font-semibold text-[#64748b] transition-colors hover:bg-slate-100 hover:text-[#0f172a]"
          >
            Ir para o Prontuário
          </button>
        </div>
      </div>
    </div>
  );
}
