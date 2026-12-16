// A "Consulta Básica" (ficha vazia do sistema) não é mais oferecida nas listas de fichas.
import { describe, expect, it } from 'vitest';
import { ehFichaConsultaBasica } from './anamneseFichaUtils.js';

describe('ehFichaConsultaBasica', () => {
  it.each([['Consulta Básica'], ['consulta basica'], ['  CONSULTA BÁSICA  ']])('reconhece "%s"', (nome) => {
    expect(ehFichaConsultaBasica({ id: 'x', nome })).toBe(true);
  });

  it.each([['Ficha básica'], ['Consulta'], ['Consulta Básica 2'], ['']])('não confunde "%s"', (nome) => {
    expect(ehFichaConsultaBasica({ id: 'x', nome })).toBe(false);
  });

  it('sem ficha ou sem nome: falso', () => {
    expect(ehFichaConsultaBasica(null)).toBe(false);
    expect(ehFichaConsultaBasica({})).toBe(false);
  });
});
