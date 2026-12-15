import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatarInstante } from '../../utils/datasClinica.js';
import { baixarOrientacoesPdf } from '../../utils/pdf/orientacoesPdf.js';

function formatarCurto(iso, fuso) {
  if (!iso) return '';
  return (
    formatarInstante(iso, fuso, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) || ''
  );
}

function resolverStatusVisual(envio, { semCpf = false } = {}) {
  if (!envio) {
    return semCpf
      ? {
          label: 'Sem CPF · Não enviada',
          badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
          Icon: AlertTriangle,
        }
      : {
          label: 'Não enviada',
          badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
          Icon: Clock,
        };
  }

  const status = String(envio.status || '').toUpperCase();
  const expiradoPorData =
    status === 'PENDENTE' && envio.expiraEm && new Date(envio.expiraEm).getTime() < Date.now();

  if (status === 'CONCLUIDO') {
    return {
      label: 'Confirmada',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      Icon: CheckCircle2,
    };
  }
  if (status === 'EXPIRADO' || expiradoPorData) {
    return {
      label: 'Expirada',
      badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
      Icon: AlertTriangle,
    };
  }
  if (status === 'CANCELADO') {
    return {
      label: envio.tentativasCpf >= 5 ? 'Bloqueada (CPF)' : 'Substituída',
      badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
      Icon: Clock,
    };
  }
  if (envio.visualizadoEm) {
    return {
      label: 'Visualizada',
      badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
      Icon: Eye,
    };
  }
  return {
    label: envio.ativo === false ? 'Inativa' : 'Link gerado · Falta enviar',
    badgeClass: 'border-teal-200 bg-teal-50 text-teal-800',
    Icon: Sparkles,
  };
}

/**
 * Card unificado de Orientações Pós-Procedimento.
 * Reutilizado tanto no Prontuário quanto na aba Documentos.
 * Suporta:
 * - Envio estruturado (`tb_orientacao_envio`), inclusive retornos puros (`procedimentoFeitoIds: []`)
 * - Registro legado pré-V186 (`!envio`, com `blocosLegado` e botão para gerar/enviar link)
 */
export function OrientacaoEnvioCard({
  envio = null,
  blocosLegado = null,
  dataLegado = '',
  pacienteNome = '',
  semCpf = false,
  fuso,
  onVerProva,
  onReenviar,
  onRetificar,
  onGerarLinkLegado,
  reenviando = false,
  gerandoLegado = false,
  toast,
}) {
  const [copiado, setCopiado] = useState(false);

  const snapshot = envio?.snapshot && typeof envio.snapshot === 'object' ? envio.snapshot : {};
  const blocos = envio
    ? Array.isArray(snapshot.blocos)
      ? snapshot.blocos
      : []
    : Array.isArray(blocosLegado)
      ? blocosLegado
      : [];

  const statusInfo = resolverStatusVisual(envio, { semCpf });
  const StatusIcon = statusInfo.Icon;

  const dataRef = envio ? formatarCurto(envio.enviadoEm, fuso) : dataLegado;
  const mensagem = String(envio?.mensagemWhatsApp || '').trim();
  const urlWhatsApp = String(envio?.urlWhatsApp || '').trim();
  const ehRetornoPuro =
    Boolean(envio) &&
    Array.isArray(envio.procedimentoFeitoIds) &&
    envio.procedimentoFeitoIds.length === 0;

  const handleCopiar = async () => {
    if (!mensagem) return;
    try {
      await navigator.clipboard?.writeText?.(mensagem);
      setCopiado(true);
      toast?.success?.('Mensagem copiada.');
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast?.error?.('Não foi possível copiar a mensagem.');
    }
  };

  const handleWhatsApp = async () => {
    if (typeof onReenviar === 'function') {
      const atualizado = await onReenviar(envio);
      const url = atualizado?.urlWhatsApp || urlWhatsApp;
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (urlWhatsApp) {
      window.open(urlWhatsApp, '_blank', 'noopener,noreferrer');
    }
  };

  const handlePdf = () => {
    try {
      baixarOrientacoesPdf(
        envio
          ? { ...envio, pacienteNome, fuso }
          : {
              pacienteNome,
              data: dataLegado,
              blocos,
              fuso,
            },
      );
    } catch {
      toast?.error?.('Erro ao gerar PDF.');
    }
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-slate-300">
      {/* Topo: título, data e badge de status */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#0f172a]">
              <Sparkles className="h-4 w-4 text-[#00a88e]" strokeWidth={2.2} aria-hidden />
              Orientações Pós-Procedimento
            </span>
            {ehRetornoPuro ? (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                Retorno
              </span>
            ) : null}
          </div>
          {dataRef ? (
            <p className="mt-0.5 text-[12px] text-[#64748b]">
              {envio ? `Gerada em ${dataRef}` : `Registrada em ${dataRef}`}
              {snapshot.profissionalNome ? ` · ${snapshot.profissionalNome}` : ''}
            </p>
          ) : null}
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold ${statusInfo.badgeClass}`}
        >
          <StatusIcon className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
          {statusInfo.label}
        </span>
      </div>

      {/* Metadados de prova ao vivo (IP / SHA-256) */}
      {envio?.confirmadoEm ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-emerald-50/70 px-3 py-1.5 text-[12px] text-emerald-900">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
          <span>
            Confirmada em <strong>{formatarCurto(envio.confirmadoEm, fuso)}</strong>
          </span>
          {envio.confirmadoIp ? <span>· IP {envio.confirmadoIp}</span> : null}
          {envio.snapshotHash ? (
            <span className="font-mono text-[11px] text-emerald-800">
              · SHA-256 {envio.snapshotHash.slice(0, 12)}…
            </span>
          ) : null}
        </p>
      ) : envio?.visualizadoEm ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-blue-50/70 px-3 py-1.5 text-[12px] text-blue-900">
          <Eye className="h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden />
          <span>
            Visualizada em <strong>{formatarCurto(envio.visualizadoEm, fuso)}</strong>
          </span>
          {envio.visualizadoIp ? <span>· IP {envio.visualizadoIp}</span> : null}
        </p>
      ) : null}

      {/* Prévia dos tópicos por procedimento (2 primeiros + "+ N tópico(s)") */}
      {blocos.length > 0 ? (
        <div className="mt-3 space-y-2">
          {blocos.map((bloco, bIdx) => {
            const itens = Array.isArray(bloco?.itens) ? bloco.itens : [];
            const restantes = Math.max(0, itens.length - 2);
            return (
              <div
                key={`${bloco.procedimentoNome || bIdx}-${bIdx}`}
                className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
              >
                <p className="text-[12.5px] font-bold text-[#0f172a]">
                  {bloco.procedimentoNome || 'Orientações'}
                </p>
                <ol className="mt-1 space-y-0.5 text-[12.5px] text-[#475569]">
                  {itens.slice(0, 2).map((texto, idx) => (
                    <li key={idx} className="truncate">
                      {idx + 1}. {texto}
                    </li>
                  ))}
                  {restantes > 0 ? (
                    <li className="text-[11.5px] font-semibold text-[#00a88e]">
                      + {restantes} {restantes === 1 ? 'tópico' : 'tópicos'}
                    </li>
                  ) : null}
                </ol>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Ações (zero <button> aninhado) */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {envio ? (
          <>
            <button
              type="button"
              onClick={() => onVerProva?.(envio)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#00a88e]" />
              Ver tudo e prova jurídica
            </button>

            <button
              type="button"
              onClick={handleWhatsApp}
              disabled={reenviando || (!urlWhatsApp && typeof onReenviar !== 'function')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#25d366] px-2.5 text-[12px] font-semibold text-white hover:bg-[#1fb858] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {reenviando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageCircle className="h-3.5 w-3.5" />
              )}
              {envio.status === 'PENDENTE' ? 'Enviar / Reenviar no WhatsApp' : 'Reenviar no WhatsApp'}
            </button>

            <button
              type="button"
              onClick={handleCopiar}
              disabled={!mensagem}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-50"
            >
              {copiado ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar mensagem
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar PDF
            </button>

            {typeof onRetificar === 'function' ? (
              <button
                type="button"
                onClick={() => onRetificar(envio)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Retificar orientações
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handlePdf}
              disabled={blocos.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar PDF
            </button>
            {typeof onGerarLinkLegado === 'function' ? (
              <button
                type="button"
                onClick={onGerarLinkLegado}
                disabled={semCpf || gerandoLegado || blocos.length === 0}
                title={semCpf ? 'Cadastre o CPF do paciente para gerar o link público.' : undefined}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#00a88e] px-3 text-[12px] font-semibold text-white hover:bg-[#00967f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {gerandoLegado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Gerar e enviar link
              </button>
            ) : null}
          </>
        )}
      </div>
    </article>
  );
}
