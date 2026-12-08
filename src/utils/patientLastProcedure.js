import {
  diaDoValorData,
  formatCartaoDiaPtBr,
  latestProcedureOccurredInstantIso,
  patientUltimaVisitaDayFromDto,
  procedureOccurredInstantIso,
} from './patientProfileDerivedDates.js';
import { instanteMs } from './datasClinica.js';

function msOuZero(iso) {
  const ms = instanteMs(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/** Última visita sem procedimento no dia (consulta, avaliação, anamnese…). */
export const ROTULO_CONSULTA = 'Consulta';

function ehCancelado(proc) {
  return String(proc?.statusNome || proc?.status || '').toLowerCase().includes('cancel');
}

/**
 * Nome do procedimento da ÚLTIMA VISITA: só um procedimento (não cancelado) do mesmo dia da visita,
 * no calendário da clínica. A data vem do servidor (consulta com conteúdo OU procedimento) e pode ser de
 * uma consulta sem procedimento; nesse caso não há nome — nunca o de outra visita.
 * @returns {string | null}
 */
export function nomeDoProcedimentoDaVisita(procedures, visitaIso, fuso) {
  const diaVisita = diaDoValorData(visitaIso, fuso);
  if (!diaVisita) return null;
  let melhor = null;
  let melhorMs = -Infinity;
  for (const proc of Array.isArray(procedures) ? procedures : []) {
    if (ehCancelado(proc)) continue;
    const iso = procedureOccurredInstantIso(proc);
    if (!iso || diaDoValorData(iso, fuso) !== diaVisita) continue;
    const ms = msOuZero(iso);
    if (ms > melhorMs) {
      melhorMs = ms;
      melhor = proc;
    }
  }
  const n = melhor?.procedimentoNome || melhor?.nome || melhor?.nomeProcedimento;
  return n ? String(n) : null;
}

/** Instante da última visita: o mais recente entre ultimaVinda do DTO e os procedimentos. */
function instanteDaUltimaVisita(p) {
  const isoProcs = latestProcedureOccurredInstantIso(p?.procedures || []);
  const ultima = p?.ultimaVinda != null && String(p.ultimaVinda).trim() !== '' ? p.ultimaVinda : null;
  if (isoProcs && msOuZero(isoProcs) >= msOuZero(ultima)) return isoProcs;
  return ultima;
}

/**
 * Nome para "Última visita: data · nome" — sempre da mesma visita da data (lastProcedureDateForCard).
 * Visita sem procedimento no dia → "Consulta"; sem visita → '—'.
 */
export function lastProcedureLabel(p, fuso) {
  const visita = instanteDaUltimaVisita(p);
  if (!visita) return '—';
  return nomeDoProcedimentoDaVisita(p?.procedures, visita, fuso) || ROTULO_CONSULTA;
}

/**
 * Data no rodapé: reflete a data mais recente entre ultimaVinda do DTO e lista de procedimentos.
 * @param {object} p paciente mapeado
 * @param {string} fuso IANA da clínica
 */
export function lastProcedureDateForCard(p, fuso) {
  const isoFromProcs = latestProcedureOccurredInstantIso(p?.procedures || []);
  const dtProcs = msOuZero(isoFromProcs);
  const dtUltima = msOuZero(p?.ultimaVinda);

  if (dtProcs > 0 && dtProcs >= dtUltima) {
    return formatCartaoDiaPtBr(isoFromProcs, fuso);
  }
  const primary = patientUltimaVisitaDayFromDto(p, fuso);
  if (primary !== '-') return primary;
  return isoFromProcs ? formatCartaoDiaPtBr(isoFromProcs, fuso) : '—';
}
