import { resolveApiUrl } from '../config/apiEnv.js';
import { authHeadersForFetch, getOrgId } from '../services/api.js';

const AUTH_ME_PATH = '/api/auth/me';
const TTL_MS = 5000;

/** @typedef {{ status: number, payload: object | null, ok: boolean }} AuthMeSnapshot */

// Um único espaço de cache, valendo para uma organização por vez (chave = org do momento).
const cache = {
  /** @type {string | null} */
  chave: null,
  /** @type {typeof fetch | null} */
  fetchFn: null,
  /** @type {Promise<AuthMeSnapshot> | null} */
  inFlight: null,
  /** @type {number} */
  expiresAt: 0,
  /** @type {AuthMeSnapshot | null} */
  snapshot: null,
};

export function invalidateAuthMeCache() {
  cache.chave = null;
  cache.fetchFn = null;
  cache.inFlight = null;
  cache.expiresAt = 0;
  cache.snapshot = null;
}

function temNomeCompleto(payload) {
  const nome =
    payload?.nomeCompleto ??
    payload?.nome_completo ??
    payload?.user?.nomeCompleto ??
    payload?.user?.nome_completo;
  return Boolean(nome && String(nome).trim());
}

async function buscar(url, headers) {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers,
  });
  const payload = res.ok ? await res.json().catch(() => ({})) : null;
  return { status: res.status, payload, ok: res.ok };
}

/**
 * Um único GET /api/auth/me por janela de TTL — BackendGate + useAuthState + AppRefactored + StrictMode
 * compartilham o mesmo resultado (menos chamadas repetidas no boot).
 *
 * Só grava no cache TTL quando `data.ok && temNomeCompleto(data.payload)` para nunca prender o usuário
 * em `postLoginGate = 'profile'` após `CompletarPerfil` (defesa A2).
 */
export async function fetchAuthMeSnapshot() {
  const chave = String(getOrgId());
  const fetchAtual = globalThis.fetch;
  const mesmoEscopo = cache.chave === chave && cache.fetchFn === fetchAtual;

  if (mesmoEscopo && cache.snapshot && Date.now() < cache.expiresAt) {
    return cache.snapshot;
  }
  if (mesmoEscopo && cache.inFlight) {
    return cache.inFlight;
  }

  const url = resolveApiUrl(AUTH_ME_PATH);
  cache.chave = chave;
  cache.fetchFn = fetchAtual;
  const voo = (async () => {
    const headers = await authHeadersForFetch({ needsOrg: false });
    const data = await buscar(url, headers);
    // só guarda se a org/fetch não mudou, o cache não foi invalidado e o perfil está completo
    if (cache.chave === chave && cache.fetchFn === fetchAtual && data.ok && temNomeCompleto(data.payload)) {
      cache.snapshot = data;
      cache.expiresAt = Date.now() + TTL_MS;
    }
    return data;
  })().finally(() => {
    if (cache.inFlight === voo) cache.inFlight = null;
  });
  cache.inFlight = voo;
  return voo;
}
