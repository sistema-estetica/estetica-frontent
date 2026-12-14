import { describe, expect, it } from 'vitest';
import { caixaEsteli, celulas, legendaDosPontos, formatoPorId, iniciaisDaClinica, nomeDoArquivo, retanguloCover } from './marcaDagua.js';

describe('marcaDagua', () => {
  it('formatos e células', () => {
    expect(formatoPorId('9:16')).toMatchObject({ w: 1080, h: 1920 });
    expect(formatoPorId('x').id).toBe('4:5');
    expect(celulas('1:1', 1)).toEqual([{ x: 0, y: 0, w: 1080, h: 1080 }]);
    const [a, b] = celulas('4:5', 2);
    expect(a.w + 8 + b.w).toBe(1080);
    expect(b.x).toBe(a.w + 8);
    const [c, d] = celulas('9:16', 2);
    expect(c.w).toBe(1080);
    expect(d.y).toBe(c.h + 8);
  });

  it('cover: preenche a célula e aplica zoom e deslocamento', () => {
    const cel = { x: 0, y: 0, w: 100, h: 100 };
    expect(retanguloCover(200, 100, cel)).toEqual({ dx: -50, dy: 0, dw: 200, dh: 100 });
    const z = retanguloCover(100, 100, cel, { z: 2, x: 0.25, y: 0 });
    expect(z).toEqual({ dx: -25, dy: -50, dw: 200, dh: 200 });
  });

  it('Esteli no canto inferior direito, dentro da imagem, em qualquer formato', () => {
    [[1080, 1080], [1080, 1350], [1080, 1920]].forEach(([W, H]) => {
      const m = caixaEsteli(W, H, 200);
      expect(m.x + m.largura).toBeLessThan(W);
      expect(m.y + m.altura).toBeLessThan(H);
      expect(m.x).toBeGreaterThan(W / 2);
      expect(m.y).toBeGreaterThan(H / 2);
    });
  });

  it('lado a lado: Esteli no centro, embaixo, para o ANTES e o DEPOIS ficarem na mesma altura', () => {
    const m = caixaEsteli(1080, 1350, 200, { centro: true });
    expect(m.x + m.largura / 2).toBeCloseTo(540);
    expect(m.y + m.altura).toBeLessThan(1350);
    expect(m.y).toBeGreaterThan(1350 / 2);
  });

  it('legenda dos pontos: um item por procedimento, na ordem, com a cor do ponto', () => {
    expect(legendaDosPontos([
      { nomeProcedimento: 'Toxina', cor: '#111' },
      { nomeProcedimento: 'Preenchedor', cor: '#222' },
      { nomeProcedimento: 'Toxina', cor: '#111' },
      { nomeProcedimento: '' },
    ])).toEqual([{ nome: 'Toxina', cor: '#111' }, { nome: 'Preenchedor', cor: '#222' }]);
  });

  it('iniciais e nome do arquivo', () => {
    expect(iniciaisDaClinica('Clínica da Pele')).toBe('CP');
    expect(iniciaisDaClinica('')).toBe('C');
    expect(nomeDoArquivo('Ána Souza', 2, '4:5')).toBe('ana-antes-depois-4x5.png');
    expect(nomeDoArquivo('', 1, '1:1')).toBe('paciente-foto-1x1.png');
  });
});
