import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatarInstante } from '../../utils/datasClinica.js';
import { baixarOrientacoesPdf } from '../../utils/pdf/orientacoesPdf.js';
import { resolverStatusOrientacao } from '../../utils/orientacoesVinculo.js';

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

const VISUAL_POR_TOM = {
  emerald: {
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    cardBorderClass: 'border-emerald-200/90 hover:border-emerald-300',
    topBarClass: 'border-b border-emerald-100 bg-emerald-50/50',
  },
  amber: {
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    cardBorderClass: 'border-amber-200/80 hover:border-amber-300',
    topBarClass: 'border-b border-amber-100 bg-amber-50/50',
  },
  blue: {
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    cardBorderClass: 'border-blue-200/80 hover:border-blue-300',
    topBarClass: 'border-b border-blue-100 bg-blue-50/40',
  },
  teal: {
    badgeClass: 'border-teal-200 bg-teal-50 text-teal-800',
    cardBorderClass: 'border-teal-200/80 hover:border-teal-300',
    topBarClass: 'border-b border-teal-100 bg-teal-50/40',
  },
  rose: {
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
    cardBorderClass: 'border-rose-200/80 hover:border-rose-300',
    topBarClass: 'border-b border-rose-100 bg-rose-50/40',
  },
  slate: {
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
    cardBorderClass: 'border-slate-200 hover:border-slate-300',
    topBarClass: 'border-b border-slate-100 bg-slate-50/70',
  },
};

function StatusIcone({ codigo, className }) {
  switch (codigo) {
    case 'CONFIRMADA':
      return <CheckCircle2 className={className} strokeWidth={2.2} aria-hidden />;
    case 'EXPIRADA':
    case 'BLOQUEADA_CPF':
    case 'SEM_CPF':
      return <AlertTriangle className={className} strokeWidth={2.2} aria-hidden />;
    case 'VISUALIZADA':
      return <Eye className={className} strokeWidth={2.2} aria-hidden />;
    case 'ENVIADA':
      return <Send className={className} strokeWidth={2.2} aria-hidden />;
    case 'PENDENTE':
      return <Sparkles className={className} strokeWidth={2.2} aria-hidden />;
    default:
      return <Clock className={className} strokeWidth={2.2} aria-hidden />;
  }
}

/**
 * Badge compacto não-interativo (`<span>`) para cabeçalhos de Prontuário,
 * Visitas do Plano e Atendimentos Avulsos (zero `<button>` aninhado).
 */
export function OrientacaoStatusBadge({ envio = null, semCpf = false, compacto = true }) {
  const info = resolverStatusOrientacao(envio, { semCpf });
  const visual = VISUAL_POR_TOM[info.tom] || VISUAL_POR_TOM.slate;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${visual.badgeClass}`}
    >
      <StatusIcone codigo={info.codigo} className="h-3 w-3 shrink-0" />
      <span>{compacto ? info.badgeCurto : info.label}</span>
    </span>
  );
}

/**
 * Card unificado de Orientações Pós-Procedimento.
 * Reutilizado no Prontuário, Planos & Evolução, Sem Plano e aba Documentos.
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
  onMarcarEnviado,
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

  const statusInfo = resolverStatusOrientacao(envio, { semCpf });
  const visual = VISUAL_POR_TOM[statusInfo.tom] || VISUAL_POR_TOM.slate;

  const dataRef = envio ? formatarCurto(envio.enviadoEm, fuso) : dataLegado;
  const mensagem = String(envio?.mensagemWhatsApp || '').trim();
  const urlWhatsApp = String(envio?.urlWhatsApp || '').trim();
  const ehRetornoPuro =
    Boolean(envio) &&
    Array.isArray(envio.procedimentoFeitoIds) &&
    envio.procedimentoFeitoIds.length === 0;

  const dispararMarcacaoSeElegivel = () => {
    if (!envio || typeof onMarcarEnviado !== 'function') return;
    if (statusInfo.codigo !== 'PENDENTE') return;
    onMarcarEnviado(envio);
  };

  const handleCopiar = async (e) => {
    e?.stopPropagation?.();
    if (!mensagem) return;
    try {
      await navigator.clipboard?.writeText?.(mensagem);
      setCopiado(true);
      toast?.success?.('Mensagem copiada.');
      dispararMarcacaoSeElegivel();
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast?.error?.('Não foi possível copiar a mensagem.');
    }
  };

  const handleWhatsApp = async (e) => {
    e?.stopPropagation?.();
    // Quando o link pendente já é válido, abre sincronamente no gesto do usuário (evita popup blocker)
    // e registra disparo em background sem cascata de /reenviar.
    if (statusInfo.podeAbrirDiretoWhatsApp && urlWhatsApp) {
      window.open(urlWhatsApp, '_blank', 'noopener,noreferrer');
      dispararMarcacaoSeElegivel();
      return;
    }

    if (typeof onReenviar === 'function') {
      const atualizado = await onReenviar(envio);
      const url = atualizado?.urlWhatsApp || urlWhatsApp;
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      if (
        atualizado &&
        typeof onMarcarEnviado === 'function' &&
        String(atualizado.status || '').toUpperCase() === 'PENDENTE' &&
        !atualizado.disparadoWhatsappEm &&
        !atualizado.visualizadoEm
      ) {
        onMarcarEnviado(atualizado);
      }
      return;
    }

    if (urlWhatsApp) {
      window.open(urlWhatsApp, '_blank', 'noopener,noreferrer');
      dispararMarcacaoSeElegivel();
    }
  };

  const handlePdf = (e) => {
    e?.stopPropagation?.();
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

  const waBtnClass = statusInfo.faltaEnviar
    ? 'bg-[#16a34a] text-white hover:bg-[#15803d]'
    : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100';

  const waLabel = statusInfo.faltaEnviar ? 'Enviar no WhatsApp' : 'Reenviar no WhatsApp';

  return (
    <article
      className={`overflow-hidden rounded-xl border bg-white shadow-2xs transition-colors ${visual.cardBorderClass}`}
    >
      {/* Faixa superior tonalizada por status */}
      <div className={`flex flex-wrap items-start justify-between gap-2 px-4 py-3 ${visual.topBarClass}`}>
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
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold ${visual.badgeClass}`}
        >
          <StatusIcone codigo={statusInfo.codigo} className="h-3.5 w-3.5" />
          {statusInfo.label}
        </span>
      </div>

      <div className="p-4">
        {/* Metadados de prova / acompanhamento ao vivo */}
        {envio?.confirmadoEm ? (
          <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-3 py-1.5 text-[12px] text-emerald-900">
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
          <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-blue-200/70 bg-blue-50/70 px-3 py-1.5 text-[12px] text-blue-900">
            <Eye className="h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden />
            <span>
              Visualizada em <strong>{formatarCurto(envio.visualizadoEm, fuso)}</strong>
            </span>
            {envio.visualizadoIp ? <span>· IP {envio.visualizadoIp}</span> : null}
          </p>
        ) : envio?.disparadoWhatsappEm ? (
          <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 text-[12px] text-amber-900">
            <Send className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden />
            <span>
              Enviada via WhatsApp em <strong>{formatarCurto(envio.disparadoWhatsappEm, fuso)}</strong> ·
              Aguardando paciente validar o CPF
            </span>
          </p>
        ) : null}

        {/* Prévia dos tópicos por procedimento (grid 2 colunas quando há 2+ blocos) */}
        {blocos.length > 0 ? (
          <div
            className={
              blocos.length >= 2
                ? 'grid grid-cols-1 gap-2 sm:grid-cols-2'
                : 'space-y-2'
            }
          >
            {blocos.map((bloco, bIdx) => {
              const itens = Array.isArray(bloco?.itens) ? bloco.itens : [];
              const restantes = Math.max(0, itens.length - 2);
              return (
                <div
                  key={`${bloco.procedimentoNome || bIdx}-${bIdx}`}
                  className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2"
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

        {/* Ações (hierarquia clara + e.stopPropagation em todos os botões) */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          {envio ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  disabled={reenviando || (!urlWhatsApp && typeof onReenviar !== 'function')}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${waBtnClass}`}
                >
                  {reenviando ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageCircle className="h-3.5 w-3.5" />
                  )}
                  {waLabel}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    onVerProva?.(envio);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 text-[12px] font-semibold text-teal-800 hover:bg-teal-100/70"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#00a88e]" />
                  Ver tudo e prova jurídica
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePdf}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-[#475569] hover:bg-slate-50 hover:text-[#0f172a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar PDF
                </button>

                {typeof onRetificar === 'function' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRetificar(envio);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Retificar orientações
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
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
                  onClick={(e) => {
                    e.stopPropagation();
                    onGerarLinkLegado();
                  }}
                  disabled={semCpf || gerandoLegado || blocos.length === 0}
                  title={semCpf ? 'Cadastre o CPF do paciente para gerar o link público.' : undefined}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#00a88e] px-3 text-[12px] font-semibold text-white hover:bg-[#00967f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {gerandoLegado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Gerar e enviar link
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Seção recolhível compacta para uso nas Visitas de Planos & Evolução e nos cards Sem Plano.
 * - Inicia recolhida por padrão (controlada pelo pai ou estado local);
 * - Quando o envio está em "Falta enviar", exibe botão rápido `Enviar WhatsApp` em 1 clique direto na barra recolhida.
 */
export function OrientacaoSecaoRecolhivel({
  envio,
  titulo = 'Orientações pós-procedimento',
  expanded = false,
  onToggle,
  pacienteNome = '',
  semCpf = false,
  fuso,
  onVerProva,
  onReenviar,
  onRetificar,
  onMarcarEnviado,
  reenviando = false,
  toast,
}) {
  if (!envio) return null;
  const statusInfo = resolverStatusOrientacao(envio, { semCpf });
  const urlWhatsApp = String(envio?.urlWhatsApp || '').trim();

  const handleWhatsAppRapido = (e) => {
    e.stopPropagation();
    if (statusInfo.podeAbrirDiretoWhatsApp && urlWhatsApp) {
      window.open(urlWhatsApp, '_blank', 'noopener,noreferrer');
      if (typeof onMarcarEnviado === 'function' && statusInfo.codigo === 'PENDENTE') {
        onMarcarEnviado(envio);
      }
      return;
    }
    if (typeof onReenviar === 'function') {
      Promise.resolve(onReenviar(envio)).then((atualizado) => {
        const url = atualizado?.urlWhatsApp || urlWhatsApp;
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        if (
          atualizado &&
          typeof onMarcarEnviado === 'function' &&
          String(atualizado.status || '').toUpperCase() === 'PENDENTE' &&
          !atualizado.disparadoWhatsappEm &&
          !atualizado.visualizadoEm
        ) {
          onMarcarEnviado(atualizado);
        }
      });
    }
  };

  return (
    <div
      className="border-t border-slate-100 pt-2.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-[#00a88e]" strokeWidth={2.2} aria-hidden />
            <span>{titulo}</span>
          </span>
          <OrientacaoStatusBadge envio={envio} semCpf={semCpf} compacto={false} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusInfo.faltaEnviar && (urlWhatsApp || typeof onReenviar === 'function') ? (
            <button
              type="button"
              onClick={handleWhatsAppRapido}
              disabled={reenviando}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#16a34a] px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#15803d] disabled:opacity-50"
            >
              {reenviando ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <MessageCircle className="h-3 w-3" />
              )}
              Enviar WhatsApp
            </button>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle?.();
            }}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-slate-500 transition-colors hover:text-slate-800"
          >
            <span>{expanded ? 'Recolher orientações' : 'Ver orientações'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden
            />
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-2.5">
          <OrientacaoEnvioCard
            envio={envio}
            pacienteNome={pacienteNome}
            semCpf={semCpf}
            fuso={fuso}
            onVerProva={onVerProva}
            onReenviar={onReenviar}
            onRetificar={onRetificar}
            onMarcarEnviado={onMarcarEnviado}
            reenviando={reenviando}
            toast={toast}
          />
        </div>
      ) : null}
    </div>
  );
}
