import { describe, expect, it } from 'vitest';
import { caixaDoTexto, caixaEsteli, celulas, legendaDosPontos, quebrarTexto, transformacaoDaFoto, formatoPorId, iniciaisDaClinica, nomeDoArquivo, retanguloCover } from './marcaDagua.js';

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

  it('sem giro, a foto entra igual ao enquadramento de sempre (cover)', () => {
    const cel = { x: 0, y: 0, w: 100, h: 200 };
    const t = transformacaoDaFoto(100, 100, cel, {});
    const r = retanguloCover(100, 100, cel, {});
    expect(t.dw).toBeCloseTo(r.dw);
    expect(t.cx - t.dw / 2).toBeCloseTo(r.dx);
    expect(t.mapear(0, 0).x).toBeCloseTo(r.dx);
  });

  it('girada 90°, a foto ainda cobre a célula e os pontos giram junto', () => {
    const cel = { x: 0, y: 0, w: 100, h: 200 };
    const t = transformacaoDaFoto(200, 100, cel, { giro: 90 });
    expect(t.escala).toBeCloseTo(1); // 200×100 em pé vira 100×200: cobre sem sobra
    const p = t.mapear(100, 50); // borda direita no meio da foto
    expect(p.x).toBeCloseTo(50);
    expect(p.y).toBeCloseTo(200);
  });

  it('endireitar aumenta um pouco a escala para não sobrar canto vazio', () => {
    const cel = { x: 0, y: 0, w: 100, h: 100 };
    expect(transformacaoDaFoto(100, 100, cel, { inclina: 10 }).escala).toBeGreaterThan(1.1);
  });

  it('texto quebra em até 2 linhas, a última com reticências', () => {
    const medir = (t) => t.length * 10;
    expect(quebrarTexto(medir, 'Toxina 15 dias', 200)).toEqual(['Toxina 15 dias']);
    const l = quebrarTexto(medir, 'um dois tres quatro cinco seis sete oito nove dez', 100, 2);
    expect(l).toHaveLength(2);
    expect(l[1].endsWith('…')).toBe(true);
    expect(medir(l[1])).toBeLessThanOrEqual(100);
  });

  it('iniciais e nome do arquivo', () => {
    expect(iniciaisDaClinica('Clínica da Pele')).toBe('CP');
    expect(iniciaisDaClinica('')).toBe('C');
    expect(nomeDoArquivo('Ána Souza', 2, '4:5')).toBe('ana-antes-depois-4x5.png');
    expect(nomeDoArquivo('', 1, '1:1')).toBe('paciente-foto-1x1.png');
  });

  it('texto fica onde a pessoa pôs (centro em fração) e nunca sai da imagem', () => {
    const c = caixaDoTexto(400, 1, 1080, 1350, { x: 0.5, y: 0.5 });
    expect(c.x + c.w / 2).toBeCloseTo(540);
    expect(c.y + c.h / 2).toBeCloseTo(675);
    const canto = caixaDoTexto(400, 2, 1080, 1350, { x: 1, y: 1 });
    expect(canto.x + canto.w).toBeLessThanOrEqual(1080 - 24);
    expect(canto.y + canto.h).toBeLessThanOrEqual(1350 - 24);
    const outro = caixaDoTexto(400, 1, 1080, 1350, { x: 0, y: 0 });
    expect(outro.x).toBeGreaterThanOrEqual(24);
    expect(outro.y).toBeGreaterThanOrEqual(24);
  });
});
