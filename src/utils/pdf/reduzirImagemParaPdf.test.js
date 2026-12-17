import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITE_ASSINATURA_PDF, reduzirImagemParaPdf } from './pdfLeiaute';

const PNG = { dataUrl: `data:image/png;base64,${'iVBOR'.padEnd(64, 'A')}`, formato: 'PNG' };
const JPEG = { dataUrl: `data:image/jpeg;base64,${'/9j/'.padEnd(64, 'A')}`, formato: 'JPEG' };
const JPEG_REDUZIDO = `data:image/jpeg;base64,${'/9j/'.padEnd(48, 'B')}`;

function comNavegadorFalso({ largura, altura }) {
  const fechar = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: largura, height: altura, close: fechar }));
  const ctx = { fillRect: vi.fn(), drawImage: vi.fn() };
  const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: vi.fn(() => JPEG_REDUZIDO) };
  const medidas = [];
  const criarOriginal = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag) => {
    if (tag !== 'canvas') return criarOriginal(tag);
    return new Proxy(canvas, {
      set(alvo, chave, valor) {
        alvo[chave] = valor;
        if (chave === 'height' && valor > 0) medidas.push([alvo.width, valor]);
        return true;
      },
    });
  });
  return { ctx, canvas, medidas, fechar };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reduzirImagemParaPdf', () => {
  it('sem imagem devolve nulo; sem suporte no ambiente devolve a original', async () => {
    expect(await reduzirImagemParaPdf(null)).toBeNull();
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await reduzirImagemParaPdf(PNG)).toBe(PNG);
  });

  it('assinatura de tablet (2400x1200 PNG) vira JPEG com no máximo 1200 px, sobre fundo branco', async () => {
    const { ctx, canvas, medidas, fechar } = comNavegadorFalso({ largura: 2400, altura: 1200 });

    const saida = await reduzirImagemParaPdf(PNG, LIMITE_ASSINATURA_PDF);

    expect(medidas[0]).toEqual([1200, 600]);
    expect(ctx.fillStyle).toBe('#ffffff');
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 1200, 600);
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1200, 600);
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.9);
    expect(saida).toEqual({ dataUrl: JPEG_REDUZIDO, formato: 'JPEG' });
    expect(fechar).toHaveBeenCalled();
  });

  it('PNG pequeno não é ampliado, mas sai em JPEG (o PNG entra sem compressão no PDF)', async () => {
    const { medidas } = comNavegadorFalso({ largura: 600, altura: 300 });

    const saida = await reduzirImagemParaPdf(PNG, LIMITE_ASSINATURA_PDF);

    expect(medidas[0]).toEqual([600, 300]);
    expect(saida.formato).toBe('JPEG');
  });

  it('JPEG que já cabe no limite fica como está', async () => {
    const { canvas } = comNavegadorFalso({ largura: 640, altura: 480 });

    expect(await reduzirImagemParaPdf(JPEG, { maxLado: 800, qualidade: 0.82 })).toBe(JPEG);
    expect(canvas.toDataURL).not.toHaveBeenCalled();
  });

  it('falha ao decodificar devolve a original', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('imagem inválida')));
    expect(await reduzirImagemParaPdf(PNG)).toBe(PNG);
  });
});
