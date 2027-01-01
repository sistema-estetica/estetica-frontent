import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgendaPage } from './useAgendaPage';

const state = vi.hoisted(() => ({
  org: {
    orgId: 'org-A',
    roleUserId: 'prof-1',
    roleNome: 'Dra. Ana',
    apareceNaAgenda: true,
    fusoHorario: 'America/Sao_Paulo',
  },
  feriadosListar: vi.fn(),
}));

vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => state.org }));
vi.mock('../../contexts/useDisponibilidadeRevision.js', () => ({
  useDisponibilidadeRevision: () => ({ bumpRevision: vi.fn() }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('../../hooks/usePapel', () => ({
  usePapel: () => ({
    isNivel1: false,
    canSeeAgendaMulti: true,
    canSeeAgendaPropria: true,
    canEncaixarForaDisp: true,
    canDeleteAgenda: false,
    canAparecerNaAgenda: true,
  }),
}));
vi.mock('../../hooks/useProcedimentosOptions', () => ({
  useProcedimentosOptions: () => ({ options: [] }),
}));
vi.mock('./ConfirmacaoForaDispModal', () => ({
  useConfirmacaoForaDisp: () => ({ modal: null, abrirConfirmacao: vi.fn() }),
}));
vi.mock('../../services/api', () => {
  const empty = new Proxy({}, { get: () => vi.fn().mockResolvedValue([]) });
  return {
    agendasApi: empty,
    anamneseApi: empty,
    catalogosApi: empty,
    confirmacaoApi: empty,
    disponibilidadeApi: empty,
    equipeApi: { list: vi.fn().mockResolvedValue([]) },
    feriadosApi: { listar: (...args) => state.feriadosListar(...args) },
    organizacoesHorariosApi: empty,
    pacientesApi: empty,
    planejamentosApi: empty,
    procedimentosApi: empty,
    getApiErrorToastMessage: () => 'Erro',
    isAbortError: () => false,
  };
});

function adiada() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useAgendaPage — cache cumulativo e anti-race de feriados', () => {
  beforeEach(() => {
    state.org = {
      orgId: 'org-A',
      roleUserId: 'prof-1',
      roleNome: 'Dra. Ana',
      apareceNaAgenda: true,
      fusoHorario: 'America/Sao_Paulo',
    };
    state.feriadosListar.mockReset();
  });

  it('mantém resposta em voo de 2026-12 ao avançar rápido para 2027-01', async () => {
    const dez = adiada();
    const jan = adiada();
    state.feriadosListar.mockImplementation((inicio) => {
      if (inicio === '2026-12-01') return dez.promise;
      if (inicio === '2027-01-01') return jan.promise;
      return Promise.resolve([]);
    });

    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }));

    await act(async () => {
      result.current.openCreateModal('2026-12-25');
    });

    expect(state.feriadosListar).toHaveBeenCalledWith('2026-12-01', '2026-12-31');

    // Avança para janeiro antes de dezembro resolver
    await act(async () => {
      result.current.goDispNextMonth();
    });

    expect(state.feriadosListar).toHaveBeenCalledWith('2027-01-01', '2027-01-31');

    // Resolve dezembro atrasado e janeiro
    await act(async () => {
      dez.resolve([{ id: 'f-1', data: '2026-12-25', nome: 'Natal QA' }]);
      jan.resolve([{ id: 'f-2', data: '2027-01-01', nome: 'Ano Novo QA' }]);
      await Promise.resolve();
    });

    expect(result.current.feriadoSelecionado).toEqual({
      id: 'f-1',
      data: '2026-12-25',
      nome: 'Natal QA',
    });
    const anoNovo = result.current.dispCalendarioHeatmap?.cells?.find(
      (c) => c.iso === '2027-01-01',
    );
    expect(anoNovo?.feriado).toBe(true);
    expect(anoNovo?.feriadoNome).toBe('Ano Novo QA');
  });

  it('limpa cache e descarta resposta atrasada ao trocar de orgId', async () => {
    const dezOrgA = adiada();
    state.feriadosListar.mockImplementation(() => dezOrgA.promise);

    const { result, rerender } = renderHook(() => useAgendaPage({ authEnabled: true }));

    await act(async () => {
      result.current.openCreateModal('2026-12-25');
    });

    // Troca de clínica enquanto a resposta da org-A ainda está em voo
    state.org = { ...state.org, orgId: 'org-B' };
    const dezOrgB = adiada();
    state.feriadosListar.mockImplementation(() => dezOrgB.promise);
    rerender();

    await act(async () => {
      dezOrgA.resolve([{ id: 'f-a', data: '2026-12-25', nome: 'Feriado Org A' }]);
      await Promise.resolve();
    });

    expect(result.current.feriadoSelecionado).toBeNull();

    await act(async () => {
      dezOrgB.resolve([{ id: 'f-b', data: '2026-12-25', nome: 'Feriado Org B' }]);
      await Promise.resolve();
    });

    expect(result.current.feriadoSelecionado).toEqual({
      id: 'f-b',
      data: '2026-12-25',
      nome: 'Feriado Org B',
    });
  });

  it('feriado cadastrado ou removido em Configurações vale na próxima vez que a janela abre', async () => {
    const natal = { id: 'f-1', data: '2026-12-25', nome: 'Natal QA' };
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }));
    const abrirComBanco = async (lista) => {
      state.feriadosListar.mockResolvedValue(lista);
      await act(async () => {
        result.current.openCreateModal('2026-12-25');
      });
      const visto = result.current.feriadoSelecionado;
      await act(async () => {
        result.current.closeModal();
      });
      return visto;
    };

    expect(await abrirComBanco([])).toBeNull();
    expect(await abrirComBanco([natal])).toEqual(natal);
    expect(await abrirComBanco([])).toBeNull();
  });
});
