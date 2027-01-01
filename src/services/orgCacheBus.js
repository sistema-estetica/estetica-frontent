/**
 * Barramento mínimo para escopo de organização dos caches SWR em memória.
 * Mantido separado de `services/api.js` para não quebrar mocks parciais de `api.js` nos testes.
 */

let activeOrgId = '';
const listeners = new Set();

export function getCacheOrgId() {
  return activeOrgId;
}

export function notifyCacheOrgChanged(orgId) {
  activeOrgId = orgId == null ? '' : String(orgId);
  for (const cb of listeners) {
    try {
      cb(activeOrgId);
    } catch {
      // listener defeituoso não impede os demais
    }
  }
}

export function onCacheOrgChanged(cb) {
  if (typeof cb !== 'function') return () => {};
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
