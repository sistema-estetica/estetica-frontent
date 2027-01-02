import { describe, expect, it } from 'vitest';
import { moverPergunta, podeMoverPergunta } from './moverPergunta.js';

const q = (clientKey, pai = null) => ({ clientKey, perguntaPaiClientKey: pai });
const ordem = (l) => l.map((x) => x.clientKey).join(' ');
const lista = [q('a'), q('a1', 'a'), q('a2', 'a'), q('b'), q('b1', 'b')];

describe('mover pergunta da ficha', () => {
  it('descer a pergunta leva as condicionais junto', () => {
    expect(ordem(moverPergunta(lista, 'a', 1))).toBe('b b1 a a1 a2');
  });
  it('subir a pergunta também', () => {
    expect(ordem(moverPergunta(lista, 'b', -1))).toBe('b b1 a a1 a2');
  });
  it('condicional só troca de lugar com outra da mesma pergunta', () => {
    expect(ordem(moverPergunta(lista, 'a1', 1))).toBe('a a2 a1 b b1');
    expect(podeMoverPergunta(lista, 'a1', -1)).toBe(false);
    expect(moverPergunta(lista, 'a2', 1)).toBe(lista);
  });
  it('pergunta única com condicional não tem para onde ir', () => {
    expect(podeMoverPergunta([q('a'), q('a1', 'a')], 'a', 1)).toBe(false);
  });
  it('ficha já desarrumada é consertada ao mover', () => {
    expect(ordem(moverPergunta([q('a1', 'a'), q('a'), q('b')], 'b', -1))).toBe('b a a1');
  });
});
