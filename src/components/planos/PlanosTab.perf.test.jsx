import React from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanosTab } from './PlanosTab.jsx';
import { clearPlanosPacienteCache } from './usePlanosPaciente.js';

const mockApi = vi.hoisted(() => ({
  pacienteGet: vi.fn(),
  galeriaList: vi.fn(),
  listarPlanos: vi.fn(),
  byPaciente: vi.fn(),
}));

vi.mock('../../services/api.js', () => ({
  getApiErrorDetail: (e) => e?.message || '',
  planejamentosApi: {
    listarPorPaciente: (...a) => mockApi.listarPlanos(...a),
    detalhe: vi.fn(async () => null),
    criar: vi.fn(),
    adicionarItem: vi.fn(),
    atualizarItem: vi.fn(),
    removerItem: vi.fn(),
    alterarStatus: vi.fn(),
    darBaixaItem: vi.fn(),
    salvar: vi.fn(),
  },
  pacientesGaleriaApi: {
    list: (...a) => mockApi.galeriaList(...a),
  },
  pacientesApi: {
    get: (...a) => mockApi.pacienteGet(...a),
  },
  procedimentosApi: {
    byPaciente: (...a) => mockApi.byPaciente(...a),
  },
  termosApi: {
    resolverParaProcedimentos: vi.fn(async () => ({})),
  },
  clinicaProcedimentoApi: {
    listar: vi.fn(async () => []),
  },
}));

vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ fuso: 'America/Sao_Paulo', hojeIso: '2026-10-10', minutos: 600, pronto: true }),
}));
vi.mock('../../hooks/useBancoProcedimentos.js', () => ({
  useBancoProcedimentos: () => ({ options: [], loading: false }),
}));
vi.mock('../../hooks/usePapel.js', () => ({
  usePapel: () => ({ canEditPrecosOrcados: true }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('../../contexts/useAviso.js', () => ({
  useAviso: () => {},
}));

describe('PlanosTab · eliminação de duplicatas e defesa C5', () => {
  beforeEach(() => {
    clearPlanosPacienteCache();
    mockApi.pacienteGet.mockReset().mockResolvedValue({ id: 'p1', nomeCompleto: 'Ana' });
    mockApi.galeriaList.mockReset().mockResolvedValue([]);
    mockApi.listarPlanos.mockReset().mockResolvedValue([]);
    mockApi.byPaciente.mockReset().mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    clearPlanosPacienteCache();
  });

  it('reutiliza paciente com mesmo id sem chamar pacientesApi.get e pula pacientesGaleriaApi.list quando galeriaFotosInicial é passado (mesmo [])', async () => {
    const onPlanosChange = vi.fn();
    render(
      <PlanosTab
        pacienteId="p1"
        paciente={{ id: 'p1', nome: 'Ana', status: 'ativo' }}
        procedimentosFeitos={[]}
        galeriaFotosInicial={[]}
        onGaleriaChange={vi.fn()}
        onPlanosChange={onPlanosChange}
      />,
    );

    await waitFor(() => expect(onPlanosChange).toHaveBeenCalledWith([]));
    expect(mockApi.listarPlanos).toHaveBeenCalledWith('p1');
    expect(mockApi.pacienteGet).not.toHaveBeenCalled();
    expect(mockApi.galeriaList).not.toHaveBeenCalled();
  });

  it('em variant="consulta" (galeriaFotosInicial === undefined) mantém fetch autônomo de galeria e paciente', async () => {
    render(
      <PlanosTab
        variant="consulta"
        pacienteId="p2"
        procedimentosFeitos={[]}
      />,
    );

    await waitFor(() => expect(mockApi.galeriaList).toHaveBeenCalledWith('p2'));
    expect(mockApi.pacienteGet).toHaveBeenCalledWith('p2');
  });
});
