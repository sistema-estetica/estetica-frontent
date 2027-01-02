import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePlanoDraft } from './usePlanoDraft.js';

const CAT = 'a0000000-0000-4000-8000-000000000001';
const plano = { id: 'p1', itens: [{ id: 'b0000000-0000-4000-8000-000000000001', catalogoProcedimentoSaudeId: CAT }] };
const catalogo = [{ id: CAT, nomeProcedimento: 'Toxina botulínica', tipoCodigo: 'estetico_facial' }];

describe('rascunho do plano aberto antes do catálogo', () => {
  it('ganha o nome quando o catálogo chega, sem perder a edição nem virar alteração', () => {
    const { result } = renderHook(() => usePlanoDraft());
    act(() => result.current.hydrateFromPlano(plano, []));
    expect(result.current.getDraft('p1').itens[0].catalogoNome).toBe('Procedimento');
    act(() => result.current.nomearItens([]));
    act(() => result.current.setObservacao('p1', 'texto digitado'));
    act(() => result.current.nomearItens(catalogo));
    const d = result.current.getDraft('p1');
    expect(d.itens[0]).toMatchObject({ catalogoNome: 'Toxina botulínica', tipoCodigo: 'estetico_facial' });
    expect(d.baseline.itens[0].catalogoNome).toBe('Toxina botulínica');
    expect(d.observacao).toBe('texto digitado');
    act(() => result.current.setObservacao('p1', ''));
    expect(result.current.isDirty('p1')).toBe(false);
  });

  it('resposta do servidor que começou antes do catálogo também sai com o nome', () => {
    const { result } = renderHook(() => usePlanoDraft());
    act(() => result.current.nomearItens(catalogo));
    act(() => result.current.applyDetalhe('p1', plano, []));
    expect(result.current.getDraft('p1').itens[0].catalogoNome).toBe('Toxina botulínica');
  });
});
