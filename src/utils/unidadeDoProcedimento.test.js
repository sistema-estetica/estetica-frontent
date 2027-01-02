import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { lembrarUnidade, registrarUnidadesDoCatalogo, unidadeDoProcedimento, useUnidadesDoProcedimento } from './unidadeDoProcedimento.js';

describe('unidade da dose do procedimento', () => {
  beforeEach(() => localStorage.clear());

  it('sem escolha nem catálogo é "un" (nunca "u")', () => {
    expect(unidadeDoProcedimento('a', 'u')).toBe('un');
    expect(unidadeDoProcedimento('a', undefined)).toBe('un');
  });

  it('a escolha vale para o procedimento, sobrevive a recarregar e não vaza para outro', () => {
    lembrarUnidade('toxina', 'UI');
    expect(unidadeDoProcedimento('toxina', 'un')).toBe('UI');
    expect(unidadeDoProcedimento('preenchimento', 'un')).toBe('un');
    expect(JSON.parse(localStorage.getItem('procedi_unidade_por_procedimento'))).toEqual({ toxina: 'UI' });
  });

  it('usa a unidade do catálogo quando ele a tem', () => {
    registrarUnidadesDoCatalogo([{ id: 'acido', unidadeMedida: 'ml' }, { id: 'x', unidadeMedida: 'un' }]);
    expect(unidadeDoProcedimento('acido')).toBe('ml');
    expect(unidadeDoProcedimento('x')).toBe('un');
  });

  it('avisa as telas abertas quando a unidade muda', () => {
    const { result, rerender } = renderHook(() => useUnidadesDoProcedimento()('toxina', 'un'));
    expect(result.current).toBe('un');
    act(() => lembrarUnidade('toxina', 'UI'));
    rerender();
    expect(result.current).toBe('UI');
  });
});
