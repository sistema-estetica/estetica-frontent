import { attemptTokenRefresh, authHeadersForFetch } from './api';

/**
 * `fetch` autenticado para quem precisa da resposta crua (fora do `api.js`), com a mesma regra de lá: num 401 renova o
 * acesso uma vez (renovação compartilhada) e repete. Sem renovação, devolve o próprio 401 para a tela tratar.
 * @param {string} url
 * @param {RequestInit & { needsOrg?: boolean }} [opcoes]
 */
export async function fetchComSessao(url, { needsOrg = true, headers, ...opcoes } = {}) {
  const autenticacao = await authHeadersForFetch({ needsOrg });
  const enviar = (auth) => fetch(url, { ...opcoes, headers: { ...headers, ...auth } });
  const res = await enviar(autenticacao);
  if (res.status !== 401) return res;
  const tokenUsado = String(autenticacao.Authorization || '').replace(/^Bearer\s+/i, '') || null;
  const renovacao = await attemptTokenRefresh(tokenUsado);
  if (renovacao.tipo !== 'ok') return res;
  return enviar({ ...autenticacao, Authorization: `Bearer ${renovacao.token}` });
}
