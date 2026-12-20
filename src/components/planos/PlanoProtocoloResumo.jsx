import React, { useMemo } from 'react';
import { instanteMs } from '../../utils/datasClinica.js';
import { useAgoraDaClinica } from '../hooks/useAgoraDaClinica.js';

const STATUS_RETORNO_FORA_DA_CONTA = new Set(['cancelado', 'reagendado', 'falta']);

function statusSessao(sessao) {
  return String(sessao?.statusCodigo ?? sessao?.status ?? '').trim().toLowerCase();
}

function retornosQueContam(item) {
  const sessoes = Array.isArray(item?.sessoes) ? item.sessoes : [];
  return sessoes.filter(
    (r) =>
      String(r?.tipoProcedimentoCodigo ?? '').trim().toLowerCase() === 'retorno' &&
      !STATUS_RETORNO_FORA_DA_CONTA.has(statusSessao(r)),
  );
}

export function PlanoProtocoloResumo({ itens = [], plano, headerActions = null }) {
  const { concluidos, agendados, semData } = useMemo(() => {
    let conc = 0;
    let agen = 0;
    let sem = 0;
    itens.forEach((it) => {
      const s = String(it.statusItem || it.statusItemNome || '').toLowerCase();
      if (s === 'finalizado' || s === 'realizado') {
        conc += 1;
      } else if (it.dataPlanejada || it.sessaoAtiva?.dataAgendamento) {
        agen += 1;
      } else {
        sem += 1;
      }
      // Retornos do item contam como sessão (fora cancelado/reagendado/falta e item cancelado).
      if (s === 'cancelado') return;
      retornosQueContam(it).forEach((r) => {
        if (statusSessao(r) === 'realizado') conc += 1;
        else if (r.dataAgendamento) agen += 1;
        else sem += 1;
      });
    });
    return { concluidos: conc, agendados: agen, semData: sem };
  }, [itens]);

  const total = concluidos + agendados + semData;
  const pctConcluido = total > 0 ? (concluidos / total) * 100 : 0;
  const pctAgendado = total > 0 ? (agendados / total) * 100 : 0;
  const pctSemData = total > 0 ? (semData / total) * 100 : 0;

  const criadoEm = plano?.criadoEm;
  const { agoraMs } = useAgoraDaClinica(60000);
  const diasAberto = useMemo(() => {
    if (!criadoEm || agoraMs == null) return null;
    const criadoMs = instanteMs(criadoEm);
    if (Number.isNaN(criadoMs)) return null;
    const diff = Math.round((agoraMs - criadoMs) / 86400000);
    return Math.max(0, diff);
  }, [criadoEm, agoraMs]);

  const headerContent = (
    <>
      <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
        Plano de Tratamento
      </h1>
      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
        {plano?.statusCodigo === 'concluido'
          ? 'CONCLUÍDO'
          : plano?.statusCodigo === 'encerrado'
            ? 'ENCERRADO'
            : 'MONTANDO'}
      </span>
      <span className="text-xs text-slate-400 font-medium">
        {diasAberto != null
          ? `Aberto há ${diasAberto} ${diasAberto === 1 ? 'dia' : 'dias'} · `
          : 'Iniciado hoje · '}
        {itens.length} procedimento{itens.length !== 1 ? 's' : ''}
      </span>
    </>
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
      {headerActions ? (
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            {headerContent}
          </div>
          <div className="shrink-0">{headerActions}</div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 flex-wrap">
          {headerContent}
        </div>
      )}

      {/* TRILHA DO PLANO / BARRA MULTI-COLORIDA V6 */}
      <div className="pt-2 border-t border-slate-100 space-y-2">
        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
          <div
            style={{ width: `${pctConcluido}%` }}
            className="bg-teal-600 transition-all duration-300"
            title={`${concluidos} realizados`}
          />
          <div
            style={{ width: `${pctAgendado}%` }}
            className="bg-teal-300 transition-all duration-300"
            title={`${agendados} agendados`}
          />
          <div
            style={{ width: `${pctSemData}%` }}
            className="bg-slate-200 transition-all duration-300"
            title={`${semData} sem data`}
          />
        </div>

        {/* LEGENDA V6 COM PONTINHOS */}
        <div className="flex items-center gap-4 flex-wrap text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-teal-600 inline-block" />
            <b className="font-bold text-slate-800">{concluidos}</b> realizados
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-teal-300 inline-block" />
            <b className="font-bold text-slate-800">{agendados}</b> agendados
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
            <b className="font-bold text-slate-800">{semData}</b> sem data
          </span>
        </div>
      </div>
    </div>
  );
}
