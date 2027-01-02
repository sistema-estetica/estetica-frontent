import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanosTab } from './PlanosTab.jsx';

const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() };
let darBaixa;

vi.mock('../../services/api.js', () => ({
  planejamentosApi: { listarPorPaciente: vi.fn(), detalhe: vi.fn(), darBaixaItem: vi.fn() },
  procedimentosApi: { byPaciente: vi.fn().mockResolvedValue([]) },
  pacientesGaleriaApi: { list: vi.fn().mockResolvedValue([]) },
  pacientesApi: { get: vi.fn().mockResolvedValue({}) },
  termosApi: { resolver: vi.fn() },
  getApiErrorDetail: (e) => e?.body?.message || '',
}));
vi.mock('../../hooks/useProcedimentosOptions.js', () => ({
  useProcedimentosOptions: () => ({ options: [], loading: false }),
}));
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => toast }));
// Nenhum botão da linha do tempo chama a baixa hoje: o teste usa o manipulador que a aba entrega a ela.
vi.mock('./PlanoVisitasTimeline.jsx', () => ({
  PlanoVisitasTimeline: ({ onDarBaixa }) => {
    darBaixa = onDarBaixa;
    return <div />;
  },
}));

const { planejamentosApi, termosApi } = await import('../../services/api.js');

const PLANO = '00000000-0000-4000-8000-000000000001';
const ITEM = '00000000-0000-4000-8000-000000000011';
const CATALOGO = '00000000-0000-4000-8000-000000000021';
const plano = {
  id: PLANO,
  statusCodigo: 'ativo',
  criadoEm: '2026-12-10T12:00:00Z',
  itens: [{ id: ITEM, catalogoProcedimentoSaudeId: CATALOGO, catalogoNome: 'Botox', statusItem: 'pendente' }],
};

async function baixar() {
  render(<PlanosTab variant="profile" pacienteId="p1" paciente={{ id: 'p1', status: 'ativo' }} />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
  await act(async () => {
    await darBaixa(PLANO, ITEM);
  });
}

describe('PlanosTab · baixa do item e termo de consentimento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    planejamentosApi.listarPorPaciente.mockResolvedValue([plano]);
    planejamentosApi.detalhe.mockResolvedValue(plano);
    planejamentosApi.darBaixaItem.mockResolvedValue({});
    termosApi.resolver.mockResolvedValue({ faltantes: [] });
  });
  afterEach(cleanup);

  it('conferência do termo falha: avisa e não conclui', async () => {
    termosApi.resolver.mockRejectedValue(new Error('Failed to fetch'));
    await baixar();

    expect(planejamentosApi.darBaixaItem).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Não foi possível conferir o termo'));
  });

  it('servidor recusa por falta de termo: abre o aviso de termo pendente', async () => {
    planejamentosApi.darBaixaItem.mockRejectedValue(
      Object.assign(new Error('409'), {
        status: 409,
        body: {
          error: 'TERMOS_OBRIGATORIOS_PENDENTES',
          nomeProcedimento: 'Botox',
          termosFaltantes: [{ termoId: 't1', titulo: 'Termo de toxina' }],
        },
      }),
    );
    await baixar();

    expect(screen.getByText('Termo de Consentimento Obrigatório Pendente')).toBeTruthy();
    expect(screen.getByText('Termo de toxina')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('termo em dia: conclui', async () => {
    await baixar();

    expect(planejamentosApi.darBaixaItem).toHaveBeenCalledWith(PLANO, ITEM);
    expect(toast.success).toHaveBeenCalledWith('Procedimento concluído com sucesso!');
  });
});
