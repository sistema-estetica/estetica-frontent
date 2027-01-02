import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgendaPage } from './useAgendaPage';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { invalidateTiposProcedimentoCache } from '../../utils/agendaTipoProcedimento.js';

const mockState = vi.hoisted(() => ({
  org: {
    orgId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    roleUserId: 'prof-role-1',
    roleNome: 'Dr. Teste',
    apareceNaAgenda: true,
    fusoHorario: 'America/Sao_Paulo',
  },
  papel: {
    isNivel1: false,
    canSeeAgendaMulti: true,
    canSeeAgendaPropria: true,
    canEncaixarForaDisp: false,
    canDeleteAgenda: false,
    canAparecerNaAgenda: true,
  },
  agendasCreate: vi.fn(),
  abrirConfirmacao: vi.fn(),
}));

vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => mockState.org }));
vi.mock('../../contexts/useDisponibilidadeRevision.js', () => ({
  useDisponibilidadeRevision: () => ({ bumpRevision: vi.fn() }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('../../hooks/usePapel', () => ({
  usePapel: () => mockState.papel,
}));
vi.mock('../../hooks/useProcedimentosOptions', () => ({
  useProcedimentosOptions: () => ({
    options: [
      { id: 'cat-toxina', nome: 'Toxina Botulínica', duracaoMin: 30, tipoCodigo: 'procedimento' },
    ],
  }),
}));
vi.mock('./ConfirmacaoForaDispModal', () => ({
  useConfirmacaoForaDisp: () => ({
    modal: null,
    abrirConfirmacao: (...args) => mockState.abrirConfirmacao(...args),
  }),
}));

vi.mock('../../services/api', () => {
  const genericApi = new Proxy({}, { get: () => vi.fn().mockResolvedValue([]) });
  return {
    agendasApi: {
      create: (...args) => mockState.agendasCreate(...args),
      byRange: vi.fn().mockResolvedValue([]),
      byProfissional: vi.fn().mockResolvedValue([]),
      ocupacoes: vi.fn().mockResolvedValue([]),
    },
    dimensoesApi: {
      tiposProcedimento: vi.fn().mockResolvedValue([
        { tipoProcedimentoId: 'tipo-consulta', codigo: 'CONSULTA', nome: 'Consulta' },
        { tipoProcedimentoId: 'tipo-retorno', codigo: 'retorno', nome: 'Retorno' },
      ]),
    },
    planejamentosApi: {
      listarPorPaciente: vi.fn().mockResolvedValue([]),
      criar: vi.fn().mockResolvedValue({ id: 'plano-1' }),
    },
    pacientesApi: genericApi,
    catalogosApi: genericApi,
    anamneseApi: genericApi,
    confirmacaoApi: genericApi,
    disponibilidadeApi: genericApi,
    equipeApi: { list: vi.fn().mockResolvedValue([]) },
    feriadosApi: { listar: vi.fn().mockResolvedValue([]) },
    organizacoesHorariosApi: genericApi,
    procedimentosApi: genericApi,
    getApiErrorToastMessage: () => 'Erro',
    isAbortError: () => false,
  };
});

vi.mock('../../utils/agendaDashboardMapping', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    fetchDashboardAppointmentsForRange: vi.fn().mockResolvedValue([]),
  };
});

function criarErro409(message, body = {}) {
  return Object.assign(new Error(message), { status: 409, body });
}

describe('useAgendaPage — Conflito HTTP 409 exibido no banner interno do modal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-25T09:00:00-03:00'));
    vi.clearAllMocks();
    invalidateTiposProcedimentoCache();
    mockState.papel = {
      isNivel1: false,
      canSeeAgendaMulti: true,
      canSeeAgendaPropria: true,
      canEncaixarForaDisp: false,
      canDeleteAgenda: false,
      canAparecerNaAgenda: true,
    };
    mockState.abrirConfirmacao.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('HTTP 409 em Consulta popula formErrors._global, mantém error vazio e limpa ao alterar horário', async () => {
    mockState.agendasCreate.mockRejectedValue(
      criarErro409('Já existe agendamento de 10:00 às 10:30 para este profissional.'),
    );

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });

    act(() => {
      result.current.openCreateModal('2029-10-25');
    });

    await act(async () => {
      result.current.selectPaciente('pac-1', { id: 'pac-1', nome: 'Maria Silva' });
    });

    act(() => {
      result.current.setTipoAtendimento('consulta');
      result.current.updateForm('horaInicio', '10:00');
      result.current.updateForm('horaFimSlot', '10:30');
    });

    let ok = true;
    await act(async () => {
      ok = await result.current.saveAppointment();
    });

    expect(ok).toBe(false);
    expect(result.current.formErrors._global).toBe(
      'Já existe agendamento ou bloqueio neste horário para este profissional. Escolha outro intervalo.',
    );
    expect(result.current.error).toBe('');

    // Alterar horário via selectDispSlot limpa _global automaticamente
    act(() => {
      result.current.selectDispSlot('2029-10-25', '11:00');
    });
    expect(result.current.formErrors._global).toBeUndefined();
  });

  it('HTTP 409 em Retorno popula formErrors._global, mantém error vazio e limpa via clearGlobalFormError', async () => {
    mockState.agendasCreate.mockRejectedValue(
      criarErro409('Conflito de agenda: horário sobreposto.'),
    );

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });

    const clearRefInicial = result.current.clearGlobalFormError;

    act(() => {
      result.current.openCreateModal('2029-10-25');
    });

    await act(async () => {
      result.current.selectPaciente('pac-2', { id: 'pac-2', nome: 'João Souza' });
    });

    act(() => {
      result.current.setTipoAtendimento('retorno');
      result.current.selecionarRetornoOrigemHistorico({
        id: 'proc-feito-1',
        nome: 'Toxina Botulínica',
        data: '2026-10-01',
      });
      result.current.updateForm('horaInicio', '14:00');
      result.current.updateForm('horaFimSlot', '14:30');
    });

    let ok = true;
    await act(async () => {
      ok = await result.current.saveAppointment();
    });

    expect(ok).toBe(false);
    expect(result.current.formErrors._global).toBe(
      'Já existe agendamento ou bloqueio neste horário para este profissional. Escolha outro intervalo.',
    );
    expect(result.current.error).toBe('');
    expect(result.current.clearGlobalFormError).toBe(clearRefInicial);

    act(() => {
      result.current.clearGlobalFormError();
    });
    expect(result.current.formErrors._global).toBeUndefined();
  });

  it('HTTP 409 FORA_DA_DISPONIBILIDADE sem permissão de encaixe popula formErrors._global, mantém error vazio e limpa ao trocar horário ou profissional', async () => {
    mockState.papel.canEncaixarForaDisp = false;
    mockState.agendasCreate.mockRejectedValue(
      criarErro409('FORA_DA_DISPONIBILIDADE: Profissional não atende neste horário', {
        detail: 'FORA_DA_DISPONIBILIDADE: Profissional não atende neste horário',
      }),
    );

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });

    act(() => {
      result.current.openCreateModal('2029-10-25');
    });

    await act(async () => {
      result.current.selectPaciente('pac-3', { id: 'pac-3', nome: 'Ana Lima' });
    });

    act(() => {
      result.current.setTipoAtendimento('procedimento');
      result.current.updateForm('catalogoProcedimentoSaudeIds', ['cat-toxina']);
      result.current.updateForm('horaInicio', '20:00');
      result.current.updateForm('horaFimSlot', '20:30');
    });

    let ok = true;
    await act(async () => {
      ok = await result.current.saveAppointment();
    });

    expect(ok).toBe(false);
    expect(result.current.formErrors._global).toBe(
      'Este horário está fora da disponibilidade do profissional e você não tem permissão para encaixar. Escolha um horário dentro da disponibilidade.',
    );
    expect(result.current.error).toBe('');

    // Alterar horário via updateForm limpa _global
    act(() => {
      result.current.updateForm('horaInicio', '09:00');
    });
    expect(result.current.formErrors._global).toBeUndefined();

    // Dispara novamente e verifica limpeza ao trocar profissional
    act(() => {
      result.current.updateForm('horaFimSlot', '09:30');
    });
    await act(async () => {
      await result.current.saveAppointment();
    });
    expect(result.current.formErrors._global).toBeTruthy();

    act(() => {
      result.current.setRoleUserIdAgenda('prof-role-2');
    });
    expect(result.current.formErrors._global).toBeUndefined();
  });

  it('HTTP 409 FORA_DA_DISPONIBILIDADE com permissão (após confirmação que ainda retorna 409) popula formErrors._global e mantém error vazio', async () => {
    mockState.papel.canEncaixarForaDisp = true;
    mockState.abrirConfirmacao.mockResolvedValue(true);
    mockState.agendasCreate.mockRejectedValue(
      criarErro409('FORA_DA_DISPONIBILIDADE: bloqueado pelo servidor', {
        detail: 'FORA_DA_DISPONIBILIDADE: bloqueado pelo servidor',
      }),
    );

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });

    act(() => {
      result.current.openCreateModal('2029-10-25');
    });

    await act(async () => {
      result.current.selectPaciente('pac-4', { id: 'pac-4', nome: 'Carlos Dias' });
    });

    act(() => {
      result.current.setTipoAtendimento('consulta');
      result.current.updateForm('horaInicio', '21:00');
      result.current.updateForm('horaFimSlot', '21:30');
    });

    let ok = true;
    await act(async () => {
      ok = await result.current.saveAppointment();
    });

    expect(ok).toBe(false);
    expect(mockState.abrirConfirmacao).toHaveBeenCalledTimes(1);
    expect(result.current.formErrors._global).toBe(
      'Profissional não atende neste horário. Escolha um horário dentro da disponibilidade cadastrada.',
    );
    expect(result.current.error).toBe('');
  });
});
