// Regra de posição do popover do ponto: sempre inteiro dentro da janela.
import { describe, it, expect } from 'vitest';
import { posicionarPopover } from './posicionarPopover.js';

const POPOVER = { largura: 295, altura: 332 };
const JANELA = { largura: 1366, altura: 768 };
const cabe = (p, janela = JANELA) =>
  p.left >= 8 && p.top >= 8 && p.left + POPOVER.largura <= janela.largura - 8 && p.top + POPOVER.altura <= janela.altura - 8;

describe('posicionarPopover', () => {
  it('ponto no alto da tela: abre abaixo, centrado no ponto', () => {
    const p = posicionarPopover({ ancora: { x: 600, y: 100 }, ...POPOVER, janela: JANELA });
    expect(p).toEqual({ left: 600 - 295 / 2, top: 116, lado: 'abaixo' });
  });

  it('ponto na parte de baixo: abre acima, com os botões visíveis', () => {
    const p = posicionarPopover({ ancora: { x: 600, y: 700 }, ...POPOVER, janela: JANELA });
    expect(p.lado).toBe('acima');
    expect(p.top).toBe(700 - 16 - 332);
    expect(cabe(p)).toBe(true);
  });

  it('ponto colado nas bordas laterais: não passa da janela', () => {
    const esquerda = posicionarPopover({ ancora: { x: 5, y: 100 }, ...POPOVER, janela: JANELA });
    const direita = posicionarPopover({ ancora: { x: 1360, y: 100 }, ...POPOVER, janela: JANELA });
    expect(esquerda.left).toBe(8);
    expect(direita.left).toBe(1366 - 295 - 8);
  });

  it('sem espaço abaixo nem acima (ponto no meio de tela baixa): fica inteiro na janela', () => {
    const janela = { largura: 844, altura: 390 };
    const p = posicionarPopover({ ancora: { x: 400, y: 200 }, ...POPOVER, janela });
    expect(p.lado).toBe('ajustado');
    expect(cabe(p, janela)).toBe(true);
  });

  it('popover mais alto que a janela: encosta no topo (a rolagem interna cuida do resto)', () => {
    const p = posicionarPopover({ ancora: { x: 150, y: 150 }, ...POPOVER, janela: { largura: 300, altura: 300 } });
    expect(p.top).toBe(8);
    expect(p.left).toBe(8);
  });
});
