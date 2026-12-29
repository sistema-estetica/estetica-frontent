import { getCacheOrgId, onCacheOrgChanged } from '../../services/orgCacheBus.js';

export const STATUS_FALLBACK_RESUMO_PROC = new Set([400, 404, 405]);

const previewProcCache = new Map();
let resumoEndpointIndisponivel = false;

onCacheOrgChanged(() => {
  previewProcCache.clear();
});

export function chavePreviewProcCache(pid) {
  return `${getCacheOrgId()}|${String(pid ?? '')}`;
}

export function getPreviewProcedimentosCache(key) {
  return previewProcCache.get(key);
}

export function setPreviewProcedimentosCache(key, value) {
  previewProcCache.set(key, value);
}

export function isResumoProcedimentosIndisponivel() {
  return resumoEndpointIndisponivel;
}

export function marcarResumoProcedimentosIndisponivel() {
  resumoEndpointIndisponivel = true;
}

export function resetPreviewProcedimentosCache() {
  previewProcCache.clear();
  resumoEndpointIndisponivel = false;
}

export function ehResumoProcedimentosValido(resp) {
  return (
    Boolean(resp) &&
    typeof resp === 'object' &&
    !Array.isArray(resp) &&
    Array.isArray(resp.itens) &&
    typeof resp.totalRaizes === 'number' &&
    Number.isFinite(resp.totalRaizes)
  );
}
