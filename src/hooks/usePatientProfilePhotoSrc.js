import { useEffect, useState } from 'react';
import { shouldAttachApiAuthToFetchUrl } from '../config/apiEnv.js';
import { pacientesApi } from '../services/api.js';
import { getCacheOrgId, onCacheOrgChanged } from '../services/orgCacheBus.js';

const PHOTO_CACHE_MAX_ENTRIES = 60;
const PHOTO_CACHE_TTL_MS = 10 * 60 * 1000;

/** @type {Map<string, { key: string, pacienteId: string, objectUrl: string, createdAt: number, refs: number, stale: boolean, revoked: boolean }>} */
const photoCache = new Map();
/** @type {Map<string, { pacienteId: string, stale: boolean, promise: Promise<object | null> }>} */
const inFlight = new Map();
/** Listeners leves para reagir a invalidações explícitas sem depender de React Context. */
const invalidationListeners = new Set();

function revokeIfOrphaned(entry) {
  if (!entry || entry.revoked) return;
  if (entry.stale && entry.refs <= 0) {
    entry.revoked = true;
    URL.revokeObjectURL(entry.objectUrl);
  }
}

function markStaleAndRemove(key, entry) {
  if (!entry) return;
  if (photoCache.get(key) === entry) {
    photoCache.delete(key);
  }
  entry.stale = true;
  revokeIfOrphaned(entry);
}

function acquireEntry(entry) {
  entry.refs += 1;
  if (!entry.stale && photoCache.get(entry.key) === entry) {
    photoCache.delete(entry.key);
    photoCache.set(entry.key, entry);
  }
}

function releaseEntry(entry) {
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  revokeIfOrphaned(entry);
}

function evictIfNeeded() {
  while (photoCache.size > PHOTO_CACHE_MAX_ENTRIES) {
    const oldestKey = photoCache.keys().next().value;
    const oldestEntry = photoCache.get(oldestKey);
    markStaleAndRemove(oldestKey, oldestEntry);
  }
}

function getValidCacheEntry(key) {
  const entry = photoCache.get(key);
  if (!entry) return null;
  if (entry.stale || Date.now() - entry.createdAt >= PHOTO_CACHE_TTL_MS) {
    markStaleAndRemove(key, entry);
    return null;
  }
  return entry;
}

function notifyInvalidation(targetId) {
  for (const cb of invalidationListeners) {
    try {
      cb(targetId);
    } catch {
      // listener defeituoso não impede os demais
    }
  }
}

function clearAllPhotoCache() {
  for (const [key, entry] of Array.from(photoCache.entries())) {
    markStaleAndRemove(key, entry);
  }
  for (const [key, req] of Array.from(inFlight.entries())) {
    req.stale = true;
    inFlight.delete(key);
  }
}

onCacheOrgChanged(() => {
  clearAllPhotoCache();
});

/**
 * Invalida entradas do cache LRU de avatares de um paciente (ou de todos, se omitido).
 * Nunca revoga ObjectURLs ainda em uso (`refs > 0`): marca `stale = true` e revoga ao chegar em `0`.
 */
export function invalidatePatientPhotoCache(pacienteId) {
  if (pacienteId == null || String(pacienteId).trim() === '') {
    clearAllPhotoCache();
    notifyInvalidation(null);
    return;
  }
  const targetId = String(pacienteId);
  for (const [key, entry] of Array.from(photoCache.entries())) {
    if (entry.pacienteId === targetId) {
      markStaleAndRemove(key, entry);
    }
  }
  for (const [key, req] of Array.from(inFlight.entries())) {
    if (req.pacienteId === targetId) {
      req.stale = true;
      inFlight.delete(key);
    }
  }
  notifyInvalidation(targetId);
}

/**
 * Resolve a URL exibível da foto de perfil.
 * - Path ou URL na própria API: fetch + blob com cache LRU seguro (isolado por orgId e refCount).
 * - URL presigned em outro host (R2): <img src> direto — sem headers que invalidem a assinatura.
 * - fetchPhotoById: busca GET /foto-perfil só com id (opt-in).
 */
export function usePatientProfilePhotoSrc(patient, { fetchPhotoById = false } = {}) {
  const rawFoto = typeof patient?.fotoPerfilUrl === 'string' ? patient.fotoPerfilUrl.trim() : '';
  const id = patient?.id;
  const isVolatilePreviewUrl = rawFoto.startsWith('data:') || rawFoto.startsWith('blob:');

  const isHttp = rawFoto.startsWith('http://') || rawFoto.startsWith('https://');
  const useDirectPresignedUrl = Boolean(isHttp && !shouldAttachApiAuthToFetchUrl(rawFoto));

  const needsApiFetch = Boolean(
    id &&
      !isVolatilePreviewUrl &&
      !useDirectPresignedUrl &&
      (rawFoto || fetchPhotoById),
  );

  const [orgId, setOrgId] = useState(() => getCacheOrgId());
  const [invalidationTick, setInvalidationTick] = useState(0);
  const [blobSrc, setBlobSrc] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => onCacheOrgChanged((nextOrgId) => {
    setOrgId(nextOrgId);
  }), []);

  useEffect(() => {
    if (!needsApiFetch || id == null) return undefined;
    const idStr = String(id);
    const onInv = (targetId) => {
      if (targetId == null || targetId === idStr) {
        setInvalidationTick((t) => t + 1);
      }
    };
    invalidationListeners.add(onInv);
    return () => {
      invalidationListeners.delete(onInv);
    };
  }, [needsApiFetch, id]);

  useEffect(() => {
    if (!needsApiFetch) {
      setBlobSrc(null);
      setLoading(false);
      return undefined;
    }

    const cacheKey = `${orgId}|${String(id)}|${rawFoto}`;
    let activeEntry = null;
    let cancelled = false;

    const cached = getValidCacheEntry(cacheKey);
    if (cached) {
      acquireEntry(cached);
      activeEntry = cached;
      setBlobSrc(cached.objectUrl);
      setLoading(false);
      return () => {
        releaseEntry(activeEntry);
      };
    }

    setBlobSrc(null);
    setLoading(true);

    let req = inFlight.get(cacheKey);
    if (!req) {
      const currentReq = {
        pacienteId: String(id),
        stale: false,
        promise: null,
      };
      currentReq.promise = pacientesApi
        .getFotoPerfilBlob(id, rawFoto)
        .then((blob) => {
          if (inFlight.get(cacheKey) === currentReq) inFlight.delete(cacheKey);
          if (currentReq.stale) return null;
          const objectUrl = URL.createObjectURL(blob);
          const entry = {
            key: cacheKey,
            pacienteId: String(id),
            objectUrl,
            createdAt: Date.now(),
            refs: 0,
            stale: false,
            revoked: false,
          };
          photoCache.set(cacheKey, entry);
          evictIfNeeded();
          return entry;
        })
        .catch((err) => {
          if (inFlight.get(cacheKey) === currentReq) inFlight.delete(cacheKey);
          throw err;
        });
      inFlight.set(cacheKey, currentReq);
      req = currentReq;
    }

    req.promise
      .then((entry) => {
        if (cancelled || !entry || entry.revoked) return;
        acquireEntry(entry);
        activeEntry = entry;
        setBlobSrc(entry.objectUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setBlobSrc(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      releaseEntry(activeEntry);
      activeEntry = null;
    };
  }, [needsApiFetch, id, rawFoto, orgId, invalidationTick]);

  const src = isVolatilePreviewUrl
    ? rawFoto
    : useDirectPresignedUrl
      ? rawFoto
      : needsApiFetch
        ? blobSrc
        : null;
  const loadingVisible = Boolean(needsApiFetch && loading && !blobSrc);

  return { src, loading: loadingVisible };
}
