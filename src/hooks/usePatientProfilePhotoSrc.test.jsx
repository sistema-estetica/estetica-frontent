import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  invalidatePatientPhotoCache,
  usePatientProfilePhotoSrc,
} from './usePatientProfilePhotoSrc.js';
import { notifyCacheOrgChanged } from '../services/orgCacheBus.js';

const mockGetFotoPerfilBlob = vi.hoisted(() => vi.fn());

vi.mock('../services/api.js', () => ({
  pacientesApi: {
    getFotoPerfilBlob: (...args) => mockGetFotoPerfilBlob(...args),
  },
}));

vi.mock('../config/apiEnv.js', () => ({
  shouldAttachApiAuthToFetchUrl: (url) => !String(url).includes('r2.cloudflarestorage.com'),
}));

describe('usePatientProfilePhotoSrc · cache LRU seguro (refCount + orgCacheBus + inFlight)', () => {
  let urlSeq = 0;
  let createObjectURLSpy;
  let revokeObjectURLSpy;

  beforeEach(() => {
    urlSeq = 0;
    mockGetFotoPerfilBlob.mockReset();
    notifyCacheOrgChanged('org-a');
    invalidatePatientPhotoCache();
    createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:mock-${++urlSeq}`);
    revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    invalidatePatientPhotoCache();
    notifyCacheOrgChanged('');
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    vi.useRealTimers();
  });

  it('retorna URL presigned R2 e previews voláteis diretamente sem fetch nem cache blob', () => {
    const r2Url = 'https://bucket.r2.cloudflarestorage.com/foto.webp?X-Amz-Signature=abc';
    const { result: r1 } = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p1', fotoPerfilUrl: r2Url }),
    );
    expect(r1.current).toEqual({ src: r2Url, loading: false });

    const { result: r2 } = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p1', fotoPerfilUrl: 'blob:local-preview' }),
    );
    expect(r2.current).toEqual({ src: 'blob:local-preview', loading: false });

    expect(mockGetFotoPerfilBlob).not.toHaveBeenCalled();
    expect(createObjectURLSpy).not.toHaveBeenCalled();
  });

  it('reusa ObjectURL em cache no remount sem novo fetch e sem revogar ao desmontar', async () => {
    mockGetFotoPerfilBlob.mockResolvedValue(new Blob(['img']));

    const first = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p1', fotoPerfilUrl: '/api/pacientes/p1/foto' }),
    );
    await waitFor(() => expect(first.result.current.src).toBe('blob:mock-1'));
    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(1);

    first.unmount();
    expect(revokeObjectURLSpy).not.toHaveBeenCalled();

    const second = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p1', fotoPerfilUrl: '/api/pacientes/p1/foto' }),
    );
    await waitFor(() => expect(second.result.current.src).toBe('blob:mock-1'));
    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(1);
    second.unmount();
  });

  it('deduplica requisições concorrentes via inFlight', async () => {
    let resolveBlob;
    mockGetFotoPerfilBlob.mockImplementation(
      () => new Promise((res) => { resolveBlob = res; }),
    );

    const a = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p2', fotoPerfilUrl: '/api/pacientes/p2/foto' }),
    );
    const b = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p2', fotoPerfilUrl: '/api/pacientes/p2/foto' }),
    );

    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveBlob(new Blob(['shared']));
    });

    await waitFor(() => expect(a.result.current.src).toBe('blob:mock-1'));
    await waitFor(() => expect(b.result.current.src).toBe('blob:mock-1'));
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);

    a.unmount();
    b.unmount();
  });

  it('nunca revoga ObjectURL enquanto refs > 0; revoga apenas quando último consumidor libera', async () => {
    mockGetFotoPerfilBlob.mockResolvedValue(new Blob(['x']));

    // 2 consumidores montados na mesma entrada (refs = 2)
    const heldA = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p-held', fotoPerfilUrl: '/api/p-held' }),
    );
    await waitFor(() => expect(heldA.result.current.src).toBe('blob:mock-1'));

    const heldB = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p-held', fotoPerfilUrl: '/api/p-held' }),
    );
    await waitFor(() => expect(heldB.result.current.src).toBe('blob:mock-1'));

    // Preenche 60 outras entradas para forçar evicção LRU de 'p-held' enquanto refs === 2
    const filler = renderHook(
      ({ idx }) =>
        usePatientProfilePhotoSrc({ id: `p-fill-${idx}`, fotoPerfilUrl: `/api/fill/${idx}` }),
      { initialProps: { idx: 0 } },
    );
    for (let i = 0; i < 60; i += 1) {
      filler.rerender({ idx: i });
      await act(async () => {
        await Promise.resolve();
      });
    }
    filler.unmount();

    // 'p-held' foi evictado (stale=true), mas ainda tem refs=2 -> NÃO pode ter sido revogado!
    expect(revokeObjectURLSpy).not.toHaveBeenCalledWith('blob:mock-1');

    // Primeiro consumidor desmonta (refs cai de 2 -> 1) -> ainda NÃO revoga!
    heldA.unmount();
    expect(revokeObjectURLSpy).not.toHaveBeenCalledWith('blob:mock-1');

    // Último consumidor desmonta (refs cai de 1 -> 0) -> agora SIM revoga!
    heldB.unmount();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-1');
  });

  it('isola cache por orgId via orgCacheBus sem precisar de <OrgProvider> e limpa na troca de org', async () => {
    mockGetFotoPerfilBlob
      .mockResolvedValueOnce(new Blob(['org-a-img']))
      .mockResolvedValueOnce(new Blob(['org-b-img']));

    const h = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p10', fotoPerfilUrl: '/api/p10/foto' }),
    );
    await waitFor(() => expect(h.result.current.src).toBe('blob:mock-1'));
    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(1);

    await act(async () => {
      notifyCacheOrgChanged('org-b');
    });

    await waitFor(() => expect(h.result.current.src).toBe('blob:mock-2'));
    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(2);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-1');
    h.unmount();
  });

  it('invalidatePatientPhotoCache(id) invalida somente o paciente alvo e dispara rebusca', async () => {
    mockGetFotoPerfilBlob
      .mockResolvedValueOnce(new Blob(['p1-v1']))
      .mockResolvedValueOnce(new Blob(['p2-v1']))
      .mockResolvedValueOnce(new Blob(['p1-v2']));

    const h1 = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p1', fotoPerfilUrl: '/api/p1' }),
    );
    const h2 = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p2', fotoPerfilUrl: '/api/p2' }),
    );
    await waitFor(() => expect(h1.result.current.src).toBe('blob:mock-1'));
    await waitFor(() => expect(h2.result.current.src).toBe('blob:mock-2'));

    await act(async () => {
      invalidatePatientPhotoCache('p1');
    });

    await waitFor(() => expect(h1.result.current.src).toBe('blob:mock-3'));
    expect(h2.result.current.src).toBe('blob:mock-2');
    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(3);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-1');
    expect(revokeObjectURLSpy).not.toHaveBeenCalledWith('blob:mock-2');

    h1.unmount();
    h2.unmount();
  });

  it('expira entrada após TTL de 10 minutos', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T10:00:00Z'));
    mockGetFotoPerfilBlob
      .mockResolvedValueOnce(new Blob(['old']))
      .mockResolvedValueOnce(new Blob(['fresh']));

    const first = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p-ttl', fotoPerfilUrl: '/api/p-ttl' }),
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(first.result.current.src).toBe('blob:mock-1');
    first.unmount();

    vi.advanceTimersByTime(10 * 60 * 1000 + 1);

    const second = renderHook(() =>
      usePatientProfilePhotoSrc({ id: 'p-ttl', fotoPerfilUrl: '/api/p-ttl' }),
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(second.result.current.src).toBe('blob:mock-2');
    expect(mockGetFotoPerfilBlob).toHaveBeenCalledTimes(2);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-1');
    second.unmount();
  });
});
