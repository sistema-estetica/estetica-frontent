import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { carregarLogo } from './marcaDagua.js';

/**
 * Logo da clínica na imagem exportada. O cabeçalho mostra o mesmo endereço num <img> comum, e o navegador
 * guarda essa resposta sem a liberação de CORS; pedir a imagem de novo "com CORS" reaproveita a cópia guardada,
 * falha (erro de CORS no console) e a exportação sai sem o logo. Por isso o logo é baixado à parte.
 */

const LOGO = 'https://conta.r2.cloudflarestorage.com/bucket/clinicas/1/logo.webp?X-Amz-Signature=abc';

class ImagemFalsa {
  set src(valor) {
    this.endereco = valor;
    queueMicrotask(() => (ImagemFalsa.falha ? this.onerror?.() : this.onload?.()));
  }
}

describe('carregarLogo', () => {
  let fetchMock;
  beforeEach(() => {
    ImagemFalsa.falha = false;
    fetchMock = vi.fn(async () => ({ ok: true, status: 200, blob: async () => new Blob(['x'], { type: 'image/webp' }) }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('Image', ImagemFalsa);
    URL.createObjectURL = vi.fn(() => 'blob:logo-baixado');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sem endereço não há logo', async () => {
    expect(await carregarLogo('')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('baixa o logo à parte, sem reaproveitar a cópia guardada pelo navegador', async () => {
    const img = await carregarLogo(LOGO);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(LOGO);
    expect(fetchMock.mock.calls[0][1].cache).toBe('no-store');
    expect(img.endereco).toBe('blob:logo-baixado');
    expect(img.crossOrigin).toBeUndefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo-baixado');
  });

  it('endereço vencido (403) ou rede fora: segue sem logo, sem estourar', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 });
    expect(await carregarLogo(LOGO)).toBeNull();

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await carregarLogo(LOGO)).toBeNull();
  });

  it('arquivo que não é imagem: segue sem logo', async () => {
    ImagemFalsa.falha = true;
    expect(await carregarLogo(LOGO)).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo-baixado');
  });

  it('logo já em data: ou blob: é usado direto, sem download', async () => {
    const img = await carregarLogo('data:image/png;base64,AAAA');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(img.endereco).toBe('data:image/png;base64,AAAA');
  });
});
