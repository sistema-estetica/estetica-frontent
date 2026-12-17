/**
 * Determina se um item da sessão de retorno é explicitamente avulso (Sem Plano)
 * e NÃO deve sofrer fallback para resolvePlanejamentoItemId(catalogoId).
 */
export function ehRetornoItemAvulso(proc, { fallbackOrigemId = null, fallbackAgendaId = null } = {}) {
  if (!proc) return false;
  if (proc.isAvulso === true || proc.tipoOrigem === 'historico') return true;
  if (proc.tipoOrigem === 'plano' || proc.planejamentoItemId || proc.planoId) return false;
  const temAgenda = Boolean(proc.agendaId || fallbackAgendaId);
  return !temAgenda && Boolean(proc.procedimentoFeitoOrigemId || fallbackOrigemId);
}

/**
 * Resolve o planejamentoItemId de um item de retorno, retornando `null` quando o item for avulso.
 */
export function resolverPlanejamentoItemIdRetorno({
  proc = null,
  catalogoId = null,
  journeyPlanejamentoItemId = null,
  fallbackOrigemId = null,
  fallbackAgendaId = null,
  resolvePlanejamentoItemId = null,
} = {}) {
  if (ehRetornoItemAvulso(proc, { fallbackOrigemId, fallbackAgendaId })) {
    return null;
  }
  const raw =
    proc?.planejamentoItemId ||
    (catalogoId && typeof resolvePlanejamentoItemId === 'function'
      ? resolvePlanejamentoItemId(catalogoId)
      : null) ||
    journeyPlanejamentoItemId ||
    null;
  return raw ? String(raw).replace(/_retorno$/, '').trim() : null;
}
