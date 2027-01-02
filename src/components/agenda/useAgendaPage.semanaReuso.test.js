import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgendaPage } from './useAgendaPage';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { mapAgendaDtoToDashboardRow } from '../../utils/agendaDashboardMapping';

const state = vi.hoisted(() => ({
  org: {
    orgId: 'org-A',
    roleUserId: 'prof-1',
    roleNome: 'Dra. Ana',
    apareceNaAgenda: true,
    fusoHorario: 'America/Sao_Paulo',
  },
  buscarFaixa: vi.fn(),
  byRange: vi.fn(),
  atualizarStatus: vi.fn(),
  dispRev: { bumpRevision: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  papel: {
    isNivel1: false,
    canSeeAgendaMulti: true,
    canSeeAgendaPropria: true,
    canEncaixarForaDisp: false,
    canDeleteAgenda: false,
    canAparecerNaAgenda: true,
  },
  procOpts: { options: [] },
  foraDisp: { modal: null, abrirConfirmacao: vi.fn() },
}));

vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => state.org }));
vi.mock('../../contexts/useDisponibilidadeRevision.js', () => ({
  useDisponibilidadeRevision: () => state.dispRev,
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => state.toast,
}));
vi.mock('../../hooks/usePapel', () => ({
  usePapel: () => state.papel,
}));
vi.mock('../../hooks/useProcedimentosOptions', () => ({
  useProcedimentosOptions: () => state.procOpts,
}));
vi.mock('./ConfirmacaoForaDispModal', () => ({
  useConfirmacaoForaDisp: () => state.foraDisp,
}));
vi.mock('../../services/api', () => {
  const empty = new Proxy({}, { get: () => vi.fn().mockResolvedValue([]) });
  return {
    agendasApi: {
      byRange: (...args) => state.byRange(...args),
      atualizarStatus: (...args) => state.atualizarStatus(...args),
      byProfissional: vi.fn().mockResolvedValue([]),
      ocupacoes: vi.fn().mockResolvedValue([]),
    },
    anamneseApi: empty,
    catalogosApi: empty,
    confirmacaoApi: empty,
    disponibilidadeApi: empty,
    equipeApi: { list: vi.fn().mockResolvedValue([]) },
    feriadosApi: { listar: vi.fn().mockResolvedValue([]) },
    getApiErrorToastMessage: () => 'Erro',
    isAbortError: (err) => err?.name === 'AbortError',
    organizacoesHorariosApi: empty,
    pacientesApi: empty,
    planejamentosApi: empty,
    procedimentosApi: empty,
  };
});
vi.mock('../../utils/agendaDashboardMapping', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    fetchDashboardAppointmentsForRange: (...args) => state.buscarFaixa(...args),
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

function row(id, data, status = 'pendente') {
  return mapAgendaDtoToDashboardRow({
    id,
    dataAgendamento: data,
    horaInicio: '09:00:00',
    horaFim: '09:30:00',
    statusCodigo: status,
    profissionalRoleUserId: 'prof-1',
    pacienteNome: `Paciente ${id}`,
  });
}

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe('useAgendaPage — reuso Mês→Semana, otimista/rollback, troca de org, paralelismo e memoização', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Quarta-feira 2026-10-14 10:00 Brasília: semana inteira (2026-10-11 a 2026-10-17) está dentro de Outubro/2026
    vi.setSystemTime(new Date('2026-10-14T13:00:00Z'));
    state.org = {
      orgId: 'org-A',
      roleUserId: 'prof-1',
      roleNome: 'Dra. Ana',
      apareceNaAgenda: true,
      fusoHorario: 'America/Sao_Paulo',
    };
    state.buscarFaixa.mockReset().mockResolvedValue([]);
    state.byRange.mockReset().mockResolvedValue([]);
    state.atualizarStatus.mockReset().mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reusa dados do mês na visão Semana sem disparar by-range extra e filtra pelo intervalo da semana', async () => {
    state.buscarFaixa.mockResolvedValue([
      row('fora-antes', '2026-10-05'),
      row('na-semana', '2026-10-14'),
      row('fora-depois', '2026-10-25'),
    ]);

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });
    await flush();

    expect(result.current.appointments).toHaveLength(3);
    expect(state.buscarFaixa).toHaveBeenCalledTimes(1);
    state.buscarFaixa.mockClear();

    // Troca para visão Semana (2026-10-11 .. 2026-10-17, 100% dentro de Outubro)
    act(() => {
      result.current.setViewMode('semana');
    });
    await flush();

    expect(state.buscarFaixa).not.toHaveBeenCalled();
    expect(result.current.weekGridAppointments.map((r) => r.id)).toEqual(['na-semana']);
  });

  it('semana que atravessa o mês: a falha aparece, e some quando a busca volta', async () => {
    vi.setSystemTime(new Date('2026-09-30T13:00:00Z'));
    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), { wrapper: canal.Wrapper });
    await flush();
    state.buscarFaixa.mockRejectedValue(new Error('x'));
    act(() => { result.current.setViewMode('semana'); });
    await flush();
    expect(result.current.error).toMatch(/Não foi possível carregar os agendamentos da semana/);

    state.buscarFaixa.mockResolvedValue([row('ok', '2026-10-01')]);
    canal.emitirAviso('AGENDA.CRIADO', 'x');
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    await flush();
    expect(result.current.error).toBe('');
    expect(result.current.weekGridAppointments).toHaveLength(1);
  });

  it('herda update otimista e rollback de handleAtualizarStatus automaticamente quando semana é coberta pelo mês', async () => {
    state.buscarFaixa.mockResolvedValue([row('ag-1', '2026-10-14', 'pendente')]);
    const reqStatus = adiada();
    state.atualizarStatus.mockReturnValue(reqStatus.promise);

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });
    await flush();

    act(() => {
      result.current.setViewMode('semana');
    });
    await flush();

    expect(result.current.weekGridAppointments[0].status).toBe('pendente');

    let statusPromise;
    act(() => {
      statusPromise = result.current.handleAtualizarStatus('ag-1', 'confirmado');
    });

    // Otimista refletido imediatamente em appointments e weekGridAppointments
    expect(result.current.appointments[0].status).toBe('confirmado');
    expect(result.current.weekGridAppointments[0].status).toBe('confirmado');

    // Falha na API → rollback automático em ambos
    await act(async () => {
      reqStatus.reject(new Error('falha'));
      await statusPromise;
    });

    expect(result.current.appointments[0].status).toBe('pendente');
    expect(result.current.weekGridAppointments[0].status).toBe('pendente');
  });

  it('na virada de mês busca semana via by-range com AbortController e descarta resposta fora de ordem', async () => {
    state.buscarFaixa.mockResolvedValue([row('out-14', '2026-10-14')]);

    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });
    await flush();

    act(() => {
      result.current.setViewMode('semana');
    });
    await flush();
    state.buscarFaixa.mockClear();

    const sinais = [];
    const reqCruzandoMes = adiada();
    const reqProximaSemana = adiada();
    state.buscarFaixa.mockImplementation((start, _end, opts) => {
      sinais.push(opts?.signal);
      if (start === '2026-11-01') return reqCruzandoMes.promise;
      if (start === '2026-11-08') return reqProximaSemana.promise;
      return Promise.resolve([]);
    });

    // Avança 3 semanas: 11/10 → 18/10 → 25/10 (dentro de out) → 01/11 (fora de out!)
    act(() => {
      result.current.goWeekNext();
      result.current.goWeekNext();
      result.current.goWeekNext();
    });
    await flush();

    expect(state.buscarFaixa).toHaveBeenCalledWith(
      '2026-11-01',
      '2026-11-07',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(sinais[0].aborted).toBe(false);

    // Avança mais 1 semana antes da anterior responder → aborta a 1ª requisição
    act(() => {
      result.current.goWeekNext();
    });
    await flush();

    expect(sinais[0].aborted).toBe(true);
    expect(state.buscarFaixa).toHaveBeenCalledWith(
      '2026-11-08',
      '2026-11-14',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    // Resolve a segunda primeiro e a primeira atrasada → resposta atrasada é descartada
    await act(async () => {
      reqProximaSemana.resolve([row('nov-10', '2026-11-10')]);
      await Promise.resolve();
    });
    expect(result.current.weekGridAppointments.map((r) => r.id)).toEqual(['nov-10']);

    await act(async () => {
      reqCruzandoMes.resolve([row('nov-02-stale', '2026-11-02')]);
      await Promise.resolve();
    });
    expect(result.current.weekGridAppointments.map((r) => r.id)).toEqual(['nov-10']);
  });

  it('troca de orgId não reaproveita appointments da clínica anterior na visão Semana', async () => {
    state.buscarFaixa.mockResolvedValue([row('orgA-1', '2026-10-14')]);

    const canal = criarAvisosFalsos();
    const { result, rerender } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });
    await flush();

    act(() => {
      result.current.setViewMode('semana');
    });
    await flush();
    expect(result.current.weekGridAppointments.map((r) => r.id)).toEqual(['orgA-1']);

    const reqOrgB = adiada();
    state.buscarFaixa.mockImplementation(() => reqOrgB.promise);
    state.org = { ...state.org, orgId: 'org-B' };
    rerender();

    // Enquanto org-B carrega, dados de org-A não vazam para weekGridAppointments
    expect(result.current.weekGridAppointments).toEqual([]);

    await act(async () => {
      reqOrgB.resolve([row('orgB-1', '2026-10-14')]);
      await Promise.resolve();
    });
    await flush();

    expect(result.current.weekGridAppointments.map((r) => r.id)).toEqual(['orgB-1']);
  });

  it('refreshDashboard paraleliza mês, semana descoberta e contagem de hoje sem waterfall serial', async () => {
    state.buscarFaixa.mockResolvedValue([row('nov-1', '2026-11-10')]);
    const canal = criarAvisosFalsos();
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), {
      wrapper: canal.Wrapper,
    });
    await flush();

    // Vai para Novembro (mês fora de hoje e fora da semana atual em Outubro) e abre visão Semana
    act(() => {
      result.current.goNextMonth();
    });
    await flush();
    act(() => {
      result.current.setViewMode('semana');
    });
    await flush();

    state.buscarFaixa.mockClear();
    state.byRange.mockClear();

    const mesP = adiada();
    const semP = adiada();
    const hojeP = adiada();
    state.buscarFaixa
      .mockImplementationOnce(() => mesP.promise)
      .mockImplementationOnce(() => semP.promise);
    state.byRange.mockImplementationOnce(() => hojeP.promise);

    let refreshP;
    act(() => {
      refreshP = result.current.refreshDashboard({ silencioso: true });
    });

    // Todas as 3 chamadas devem ser iniciadas imediatamente em paralelo (antes de qualquer uma resolver)
    expect(state.buscarFaixa).toHaveBeenCalledTimes(2);
    expect(state.byRange).toHaveBeenCalledTimes(1);

    await act(async () => {
      mesP.resolve([row('nov-2', '2026-11-10')]);
      semP.resolve([row('out-14', '2026-10-14')]);
      hojeP.resolve([{ id: 'h-1' }]);
      await refreshP;
    });
  });

  it('memoiza o objeto retornado e não expõe nowMinutes (zero tick com modal fechado)', async () => {
    const canal = criarAvisosFalsos();
    let renders = 0;
    const { result, rerender } = renderHook(() => {
      renders += 1;
      return useAgendaPage({ authEnabled: false });
    }, { wrapper: canal.Wrapper });

    expect('nowMinutes' in result.current).toBe(false);
    const ref1 = result.current;

    rerender();
    expect(result.current).toBe(ref1);

    const rendersAntes = renders;
    act(() => {
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(renders).toBe(rendersAntes);
  });
});
