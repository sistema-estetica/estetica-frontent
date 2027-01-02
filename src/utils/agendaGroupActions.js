
export { resolveActionTargetFromDayAppointments } from './agendaDayInsights.js';

/**
 * Contrato de ações em grupo (frontend, sem grupo_agenda_id no backend):
 * - Linha clicada na grade → resolveActionTargetFromDayAppointments(dayRows, row)
 * - PATCH em lote → resolveActionAppointments(target) + applyActionToAppointmentGroup
 * - Modais cancelar/reagendar → scheduleRowFromTarget(target)
 * - Reagendar: pool do dia → excludeInactiveForReagendarGroup antes de resolveActionTargetFromDayAppointments
 */

const INACTIVE_REAGENDAR_STATUSES = new Set(['cancelado', 'realizado', 'reagendado']);

/**
 * Remove linhas inativas do pool usado só para montar grupo de reagendar.
 * Paridade com legado: statusCodigo ^(reagend|cancel|realiz|nao_compareceu).
 * Dashboard rows usam `status` derivado por deriveAgendaSlotStatus (no-show = cancelado).
 */
export function excludeInactiveForReagendarGroup(rows) {
  return (rows || []).filter(
    (row) => row && !INACTIVE_REAGENDAR_STATUSES.has(row.status),
  );
}

/**
 * Aplica uma ação sequencialmente a todas as agendas de um grupo.
 * Best-effort: para no primeiro erro se stopOnError=true (default).
 */
export async function applyActionToAppointmentGroup(items, actionFn, { stopOnError = true } = {}) {
  const succeeded = [];
  const failed = [];

  for (const item of items || []) {
    try {
      const result = await actionFn(item);
      if (result === false) throw new Error('action returned false');
      succeeded.push(item);
    } catch (error) {
      failed.push({ item, error });
      if (stopOnError) break;
    }
  }

  return {
    succeeded,
    failed,
    partial: succeeded.length > 0 && failed.length > 0,
    allOk: failed.length === 0 && succeeded.length > 0,
  };
}

/** Lote + um único refresh do dashboard quando houve pelo menos um sucesso. */
export async function applyGroupActionAndRefresh(items, actionFn, refreshFn, opts = {}) {
  const result = await applyActionToAppointmentGroup(items, actionFn, opts);
  if (result.succeeded.length > 0 && typeof refreshFn === 'function') {
    await refreshFn();
  }
  return result;
}

export function formatGroupActionResultMessage({ succeeded, failed }, { verb = 'processadas' } = {}) {
  const total = (succeeded?.length || 0) + (failed?.length || 0);
  if (failed?.length === 0) return null;
  const ok = succeeded?.length || 0;
  const failNames = failed
    .map(({ item }) => item?.procedimentoNome || item?.pacienteNome || 'Agenda')
    .join(', ');
  return `${ok} de ${total} ${verb}. Falha em: ${failNames}.`;
}

/** Resolve lista de appointments a partir de target single ou group. */
export function resolveActionAppointments(target) {
  if (target?.kind === 'group' && Array.isArray(target.appointments)) return target.appointments;
  if (target?.kind === 'single') {
    const unico = target.appointment;
    return unico ? [unico] : [];
  }
  if (Array.isArray(target?.appointments)) return target.appointments;
  return target ? [target] : [];
}

/** Payload para modais de cancelar/reagendar com suporte a grupo. */
export function scheduleRowFromTarget(target) {
  if (target?.agenda && (target.agenda.agendaId || target.agenda.id)) {
    return {
      agenda: target.agenda,
      groupAppointments: target.groupAppointments,
    };
  }
  const items = resolveActionAppointments(target);
  const first = items[0];
  if (!first) return null;
  return {
    agenda: first,
    groupAppointments: items.length > 1 ? items : undefined,
  };
}
