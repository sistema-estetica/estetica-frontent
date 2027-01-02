import { describe, expect, it } from 'vitest';
import { rotulosDasMarcacoes, textoDaContagem } from './contagemDoMapa.js';

const ponto = (ordemPonto) => ({ tipoGeometria: 'ponto', ordemPonto });
const traco = { tipoGeometria: 'traco', vertices: [{}, {}], ordemPonto: 2 };

describe('contagem das marcações do mapa', () => {
  it('traço não conta como ponto', () => {
    expect(textoDaContagem([ponto(1), traco])).toBe('1 ponto e 1 traço');
    expect(textoDaContagem([ponto(1), ponto(2)])).toBe('2 pontos');
    expect(textoDaContagem([{ vertices: [{}, {}] }])).toBe('1 traço');
    expect(textoDaContagem(undefined)).toBe('');
  });

  it('traço tem nome e numeração próprios', () => {
    expect(rotulosDasMarcacoes([ponto(1), traco, ponto(3)])).toEqual(['Ponto #1', 'Traço #1', 'Ponto #2']);
    expect(rotulosDasMarcacoes([ponto(4), ponto()])).toEqual(['Ponto #4', 'Ponto #2']);
  });
});
