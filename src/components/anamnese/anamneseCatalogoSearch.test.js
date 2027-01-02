import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config/apiEnv', () => ({
  resolveApiUrl: (path) => path,
}));

vi.mock('../../services/api', () => ({
  catalogoClinicoApi: {
    reacoesAdversas: vi.fn(),
    alimentos: vi.fn(),
    outrasAlergias: vi.fn(),
    principiosAtivos: vi.fn(),
    medicamentos: vi.fn(),
    antecedentesPessoais: vi.fn(),
  },
}));

import { limparMemoriaDoCatalogo, searchCatalogoHub, searchCatalogoPublico } from './anamneseCatalogoSearch.js';
import { catalogoClinicoApi } from '../../services/api';

describe('searchCatalogoPublico', () => {
  beforeEach(() => {
    limparMemoriaDoCatalogo();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('reacao com HTTP 500 rejeita a promise', async () => {
    fetch.mockResolvedValue({ ok: false, status: 500 });
    const fn = searchCatalogoPublico('catalogo_reacao');
    await expect(fn('')).rejects.toThrow(/Catálogo indisponível/);
  });

  it('principio ativo com HTTP 404 retorna lista vazia (fetchJson)', async () => {
    fetch.mockResolvedValue({ ok: false, status: 404 });
    const fn = searchCatalogoPublico('catalogo_principio_ativo');
    await expect(fn('am')).resolves.toEqual([]);
  });

  it('reacao com HTTP 200 retorna lista', async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: async () => [{ id: '1', nome: 'Coceira' }],
    });
    const fn = searchCatalogoPublico('catalogo_reacao');
    await expect(fn('')).resolves.toEqual([{ id: '1', nome: 'Coceira' }]);
  });
});

describe('searchCatalogoPublico: memória da página', () => {
  const resposta = (ok, lista = []) => ({ ok, status: ok ? 200 : 500, json: async () => lista });

  beforeEach(() => {
    limparMemoriaDoCatalogo();
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a mesma busca não vai à rede duas vezes', async () => {
    fetch.mockResolvedValue(resposta(true, [{ id: '1' }]));
    await searchCatalogoPublico('catalogo_medicamento')('dip');
    await expect(searchCatalogoPublico('catalogo_medicamento')('dip')).resolves.toEqual([{ id: '1' }]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('falha não fica guardada: a próxima tentativa vai à rede', async () => {
    fetch.mockResolvedValueOnce(resposta(false)).mockResolvedValueOnce(resposta(true, [{ id: '9' }]));
    const reacao = searchCatalogoPublico('catalogo_reacao');
    await expect(reacao('')).rejects.toThrow();
    await expect(reacao('')).resolves.toEqual([{ id: '9' }]);
  });

  it('repassa o cancelamento para a rede', async () => {
    fetch.mockResolvedValue(resposta(true));
    const { signal } = new AbortController();
    await searchCatalogoPublico('catalogo_medicamento')('abc', { signal });
    expect(fetch.mock.calls[0][1].signal).toBe(signal);
  });
});

describe('searchCatalogoHub catalogo_reacao', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('propaga rejeição sem engolir em []', async () => {
    catalogoClinicoApi.reacoesAdversas.mockRejectedValue(new Error('network'));
    const fn = searchCatalogoHub('catalogo_reacao');
    await expect(fn('')).rejects.toThrow('network');
  });
});
