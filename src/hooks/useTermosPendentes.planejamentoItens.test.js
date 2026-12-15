import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useTermosPendentes } from './useTermosPendentes.js';

vi.mock('../services/api', () => ({
  termosApi: {
    resolver: vi.fn(),
  },
}));

import { termosApi } from '../services/api';

const montar = (planejamentoItemIds) =>
  renderHook((props) => useTermosPendentes('pac-1', { catalogoIds: ['cat-a', 'cat-b'], ...props }), {
    initialProps: { planejamentoItemIds },
  });

describe('useTermosPendentes — planejamentoItemIds', () => {
  beforeEach(() => {
    termosApi.resolver.mockReset();
    termosApi.resolver.mockResolvedValue({ faltantes: [] });
  });

  it('leva os ids ao resolver; array novo igual não refaz; conteúdo novo refaz', async () => {
    const { result, rerender } = montar(['', 'item-b']);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(termosApi.resolver).toHaveBeenLastCalledWith({
      pacienteId: 'pac-1',
      catalogoIds: ['cat-a', 'cat-b'],
      planejamentoItemIds: ['', 'item-b'],
    });

    rerender({ planejamentoItemIds: ['', 'item-b'] });
    rerender({ planejamentoItemIds: ['item-a', 'item-b'] });
    await waitFor(() =>
      expect(termosApi.resolver).toHaveBeenLastCalledWith(
        expect.objectContaining({ planejamentoItemIds: ['item-a', 'item-b'] }),
      ),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // 1a carga + conteúdo novo; o array novo de mesmo conteúdo não pediu de novo.
    expect(termosApi.resolver).toHaveBeenCalledTimes(2);
  });

  it('avulso ([]): o pedido sai sem a chave planejamentoItemIds', async () => {
    const { result } = montar([]);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(termosApi.resolver.mock.calls).toEqual([[{ pacienteId: 'pac-1', catalogoIds: ['cat-a', 'cat-b'] }]]);
  });

  it('catalogosAvulsosMistos dispara 2ª chamada sem planejamentoItemIds e mescla faltantes', async () => {
    termosApi.resolver
      .mockResolvedValueOnce({
        faltantes: [],
        termosExigidos: [{ termoId: 't-1', titulo: 'Termo A', vigente: true, assinaturaId: 'ass-1', status: 'VIGENTE' }],
      })
      .mockResolvedValueOnce({
        faltantes: [{ termoId: 't-1', titulo: 'Termo A' }],
        termosExigidos: [{ termoId: 't-1', titulo: 'Termo A', vigente: false, assinaturaId: null, status: 'AUSENTE' }],
      });
    const { result } = renderHook(() =>
      useTermosPendentes('pac-1', {
        catalogoIds: ['cat-a'],
        planejamentoItemIds: ['item-a'],
        catalogosAvulsosMistos: ['cat-a'],
        atendimentoId: 'atend-1',
      }),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(termosApi.resolver).toHaveBeenCalledTimes(2);
    expect(termosApi.resolver).toHaveBeenNthCalledWith(1, {
      pacienteId: 'pac-1',
      catalogoIds: ['cat-a'],
      planejamentoItemIds: ['item-a'],
      atendimentoId: 'atend-1',
    });
    expect(termosApi.resolver).toHaveBeenNthCalledWith(2, {
      pacienteId: 'pac-1',
      catalogoIds: ['cat-a'],
      atendimentoId: 'atend-1',
    });
    expect(result.current.count).toBe(1);
    expect(result.current.pendentes).toEqual([{ id: 't-1', titulo: 'Termo A' }]);
    expect(result.current.resolucao.termosExigidos[0]).toMatchObject({
      termoId: 't-1',
      vigente: false,
      assinaturaId: null,
      status: 'AUSENTE',
    });
  });
});
