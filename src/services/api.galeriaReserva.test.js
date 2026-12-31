import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Galeria na consulta: a URL pré-assinada do R2 falha no navegador quando o bucket não libera CORS
 * para a origem da tela (TypeError "Failed to fetch"). Com `reserva`, a foto vem pelo servidor (/arquivo).
 */

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { access_token: 'tok', refresh_token: 'r' } }, error: null })),
      refreshSession: vi.fn(),
    },
  },
}));

import { pacientesGaleriaApi, setOrgId } from './api';

const ORG = '11111111-2222-3333-4444-555555555555';
const PRESIGNED = 'https://conta.r2.cloudflarestorage.com/bucket/org/pac/f1.jpg?X-Amz-Signature=abc';
const RESERVA = '/api/v1/pacientes/pac-1/galeria/f1/arquivo';

const blobOk = (texto) => ({
  ok: true,
  status: 200,
  headers: new Headers({ 'content-type': 'image/jpeg' }),
  blob: async () => new Blob([texto], { type: 'image/jpeg' }),
});

describe('pacientesGaleriaApi.fetchArquivoBlob com reserva', () => {
  let fetchMock;
  beforeEach(() => {
    setOrgId(ORG);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('R2 bloqueado por CORS → busca a foto pelo servidor, com org', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).includes('X-Amz-Signature')) throw new TypeError('Failed to fetch');
      return blobOk('servidor');
    });
    const blob = await pacientesGaleriaApi.fetchArquivoBlob(PRESIGNED, { reserva: RESERVA });
    expect(await blob.text()).toBe('servidor');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [urlReserva, initReserva] = fetchMock.mock.calls[1];
    expect(String(urlReserva)).toContain(RESERVA);
    expect(initReserva.headers['X-Org-Id']).toBe(ORG);
  });

  it('R2 responde → não chama o servidor', async () => {
    fetchMock.mockResolvedValue(blobOk('r2'));
    const blob = await pacientesGaleriaApi.fetchArquivoBlob(PRESIGNED, { reserva: RESERVA });
    expect(await blob.text()).toBe('r2');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].credentials).toBe('omit');
  });

  it('pede a foto ao R2 sem reaproveitar a cópia guardada pelo navegador', async () => {
    // A miniatura (<img> comum) deixa guardada uma resposta sem a liberação de CORS;
    // reaproveitá-la faz o navegador recusar o download e escrever erro de CORS no console.
    fetchMock.mockResolvedValue(blobOk('r2'));
    await pacientesGaleriaApi.fetchArquivoBlob(PRESIGNED, { reserva: RESERVA });
    expect(fetchMock.mock.calls[0][1].cache).toBe('no-store');
  });

  it('link expirado (403) → reserva', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 403, headers: new Headers() })
      .mockResolvedValueOnce(blobOk('servidor'));
    const blob = await pacientesGaleriaApi.fetchArquivoBlob(PRESIGNED, { reserva: RESERVA });
    expect(await blob.text()).toBe('servidor');
  });

  it('sem reserva mantém o erro original', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(pacientesGaleriaApi.fetchArquivoBlob(PRESIGNED)).rejects.toThrow('Failed to fetch');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
