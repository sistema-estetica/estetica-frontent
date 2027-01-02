import { beforeEach, expect, it, vi } from 'vitest';
import { fetchComSessao } from './fetchComSessao.js';
import { attemptTokenRefresh, authHeadersForFetch } from './api';

vi.mock('./api', () => ({ attemptTokenRefresh: vi.fn(), authHeadersForFetch: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  authHeadersForFetch.mockResolvedValue({ Authorization: 'Bearer velho', 'X-Org-Id': 'o1' });
  vi.stubGlobal('fetch', vi.fn());
});

it('401: renova uma vez e repete com o acesso novo, mantendo método, corpo e cabeçalhos', async () => {
  fetch.mockResolvedValueOnce({ status: 401 }).mockResolvedValueOnce({ status: 200 });
  attemptTokenRefresh.mockResolvedValue({ tipo: 'ok', token: 'novo' });
  const res = await fetchComSessao('/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  expect(res.status).toBe(200);
  expect(attemptTokenRefresh).toHaveBeenCalledExactlyOnceWith('velho');
  expect(fetch).toHaveBeenLastCalledWith('/x', {
    method: 'POST',
    body: '{}',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer novo', 'X-Org-Id': 'o1' },
  });
});

it.each(['rede', 'definitiva'])('renovação que falha (%s) devolve o 401, sem repetir', async (tipo) => {
  fetch.mockResolvedValue({ status: 401 });
  attemptTokenRefresh.mockResolvedValue({ tipo });
  expect((await fetchComSessao('/x')).status).toBe(401);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('resposta diferente de 401 não renova', async () => {
  fetch.mockResolvedValue({ status: 500 });
  await fetchComSessao('/x', { needsOrg: false });
  expect(authHeadersForFetch).toHaveBeenCalledWith({ needsOrg: false });
  expect(attemptTokenRefresh).not.toHaveBeenCalled();
});
