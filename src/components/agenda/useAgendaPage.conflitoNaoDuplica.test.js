// Regressão prevenida: agendar vários procedimentos com conflito em um deles não pode criar de novo os que já
// foram gravados, nem esconder que eles já estão na agenda.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgendaPage } from './useAgendaPage';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { fetchDashboardAppointmentsForRange } from '../../utils/agendaDashboardMapping';

const mockState = vi.hoisted(() => ({
  org: {
    orgId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    roleUserId: 'prof-role-1',
    roleNome: 'Dr. Teste',
    apareceNaAgenda: true,
    fusoHorario: 'America/Sao_Paulo',
  },
  agendasCreate: vi.fn(),
  planejamentosListar: vi.fn(),
  planejamentosCriar: vi.fn(),
  pacientesListar: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => mockState.org }));
vi.mock('../../contexts/useDisponibilidadeRevision.js', () => ({
  useDisponibilidadeRevision: () => ({ bumpRevision: vi.fn() }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: mockState.toastInfo }),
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
  useProcedimentosOptions: () => ({
    options: [
      { id: 'cat-toxina', nome: 'Toxina Botulínica', duracaoMin: 30, tipoCodigo: 'procedimento' },
      { id: 'cat-fio', nome: 'Fios', duracaoMin: 30, tipoCodigo: 'procedimento' },
      { id: 'cat-preenchimento', nome: 'Preenchimento Labial', duracaoMin: 45, tipoCodigo: 'procedimento' },
    ],
  }),
}));
vi.mock('./ConfirmacaoForaDispModal', () => ({
  useConfirmacaoForaDisp: () => ({ modal: null, abrirConfirmacao: vi.fn() }),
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
    planejamentosApi: {
      listarPorPaciente: (...args) => mockState.planejamentosListar(...args),
      criar: (...args) => mockState.planejamentosCriar(...args),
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

const DIA = '2029-10-25';
const PAC = { id: 'pac-1', nome: 'Paciente Lote' };

describe('useAgendaPage — conflito no meio de vários procedimentos', () => {
  let proximoId;
  let ocupados;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-25T09:00:00-03:00'));
    vi.clearAllMocks();
    proximoId = 1;
    ocupados = new Set(['prof-role-1|2029-10-25|09:30:00']);
    mockState.agendasCreate.mockImplementation(async (body) => {
      const chave = `${body.profissionalRoleUserId}|${body.dataAgendamento}|${body.horaInicio}`;
      if (ocupados.has(chave)) {
        throw Object.assign(new Error('conflito de agenda'), { status: 500, body: { detail: 'conflito de agenda' } });
      }
      const id = `agenda-${proximoId}`;
      proximoId += 1;
      return { id, ...body, status: 'pendente' };
    });
    mockState.planejamentosListar.mockResolvedValue([]);
    fetchDashboardAppointmentsForRange.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const montar = (props = {}) => {
    const canal = criarAvisosFalsos();
    return renderHook(() => useAgendaPage({ authEnabled: true, ...props }), { wrapper: canal.Wrapper }).result;
  };
  const faixa = (result, inicio, fim, data = DIA) => act(() => {
    result.current.updateForm('data', data);
    result.current.updateForm('horaInicio', inicio);
    result.current.updateForm('horaFimSlot', fim);
  });
  const abrir = async (result, catalogos = ['cat-toxina', 'cat-preenchimento', 'cat-fio']) => {
    act(() => { result.current.openCreateModal(DIA); });
    await act(async () => { result.current.selectPaciente(PAC.id, PAC); });
    act(() => {
      result.current.setTipoAtendimento('procedimento');
      result.current.updateForm('catalogoProcedimentoSaudeIds', catalogos);
    });
    faixa(result, '09:00', '10:30');
  };
  const salvar = async (result) => {
    let ok;
    await act(async () => { ok = await result.current.saveAppointment(); });
    return ok;
  };
  const enviados = () => mockState.agendasCreate.mock.calls.map(
    ([b]) => `${b.catalogoProcedimentoSaudeId} ${b.horaInicio.slice(0, 5)}-${b.horaFim.slice(0, 5)}`,
  );
  const gravouSoOPrimeiro = async (result) => {
    expect(await salvar(result)).toBe(false);
    expect(enviados()[0]).toBe('cat-toxina 09:00-09:30');
    mockState.agendasCreate.mockClear();
  };

  it('outro horário: grava só os que faltavam, ocupando a faixa escolhida inteira', async () => {
    const result = montar();
    await abrir(result);
    await gravouSoOPrimeiro(result);

    faixa(result, '14:00', '15:00');
    expect(await salvar(result)).toBe(true);
    expect(enviados()).toEqual(['cat-preenchimento 14:00-14:30', 'cat-fio 14:30-15:00']);
  });

  it('trocar o profissional para fugir do conflito não cria de novo o que já foi gravado', async () => {
    const result = montar();
    await abrir(result);
    await gravouSoOPrimeiro(result);

    act(() => { result.current.setRoleUserIdAgenda('prof-role-2'); });
    expect(await salvar(result)).toBe(true);
    // mesma faixa: cada um fica no lugar que já teria
    expect(enviados()).toEqual(['cat-preenchimento 09:30-10:00', 'cat-fio 10:00-10:30']);
  });

  it('limpar e escolher de novo o mesmo paciente não cria de novo o que já foi gravado', async () => {
    const result = montar();
    await abrir(result);
    await gravouSoOPrimeiro(result);

    act(() => { result.current.clearPacienteSelection(); });
    await act(async () => { result.current.selectPaciente(PAC.id, PAC); });
    faixa(result, '14:00', '15:00');
    expect(await salvar(result)).toBe(true);
    expect(enviados().join()).not.toContain('cat-toxina');
  });

  it('outro paciente na mesma janela recebe todos os procedimentos', async () => {
    const result = montar();
    await abrir(result);
    await gravouSoOPrimeiro(result);

    await act(async () => { result.current.selectPaciente('pac-2', { id: 'pac-2', nome: 'Outro' }); });
    expect(result.current.jaGravadosNoLote).toEqual([]);
    faixa(result, '14:00', '15:30');
    expect(await salvar(result)).toBe(true);
    expect(enviados()).toHaveLength(3);
  });

  it('informa o que já ficou agendado e põe na agenda na hora, mesmo sem terminar', async () => {
    const aoSincronizar = vi.fn();
    const result = montar({ onAgendaPatientSync: aoSincronizar });
    await abrir(result);
    await gravouSoOPrimeiro(result);

    expect(result.current.jaGravadosNoLote).toEqual([
      expect.objectContaining({ catalogoProcedimentoSaudeId: 'cat-toxina', data: DIA, horaInicio: '09:00' }),
    ]);
    expect(aoSincronizar).toHaveBeenCalled();

    act(() => { result.current.closeModal(); });
    expect(result.current.jaGravadosNoLote).toEqual([]);
  });

  it('erro que não é conflito, depois de um gravado, também não duplica', async () => {
    const result = montar();
    await abrir(result);
    const normal = mockState.agendasCreate.getMockImplementation();
    mockState.agendasCreate.mockImplementation(async (b) => {
      if (b.catalogoProcedimentoSaudeId !== 'cat-toxina') throw Object.assign(new Error('fora'), { status: 503 });
      return normal(b);
    });
    const naJanela = vi.fn();
    await act(async () => { await result.current.saveAppointment({ onConflictResult: naJanela }); });
    expect(enviados()[0]).toBe('cat-toxina 09:00-09:30');
    mockState.agendasCreate.mockClear();
    expect(naJanela.mock.calls[0][0].map((r) => [r.id, r.status])).toEqual([
      ['cat-toxina', 'ok'], ['cat-preenchimento', 'erro'],
    ]);
    expect(naJanela.mock.calls[0][0][1].mensagem).toBeTruthy();
    expect(result.current.jaGravadosNoLote).toHaveLength(1);

    mockState.agendasCreate.mockImplementation(normal);
    faixa(result, '14:00', '15:00');
    expect(await salvar(result)).toBe(true);
    expect(enviados()).toEqual(['cat-preenchimento 14:00-14:30', 'cat-fio 14:30-15:00']);
  });

  const abrirPeloPlano = async (result, itens, onAgendaSaved) => {
    await act(async () => {
      result.current.openCreateModalForPatient(PAC, {
        catalogoProcedimentoSaudeIds: itens.map(([cat]) => cat),
        planejamentoItemIdPorCatalogo: Object.fromEntries(itens),
        planejamentoItensLote: itens.map(([cat, item]) => ({
          catalogoProcedimentoSaudeId: cat, planejamentoItemId: item, agendaIdOrigem: null,
        })),
        data: DIA,
        profissionalRoleUserId: 'prof-role-1',
        onAgendaSaved,
      });
    });
    faixa(result, '09:00', '10:00');
  };

  it('plano com duas sessões do mesmo procedimento agenda as duas', async () => {
    ocupados.clear();
    const result = montar();
    await abrirPeloPlano(result, [['cat-toxina', 'item-1'], ['cat-toxina', 'item-2']]);
    expect(await salvar(result)).toBe(true);
    expect(mockState.agendasCreate.mock.calls.map(([b]) => b.planejamentoItemId)).toEqual(['item-1', 'item-2']);
  });

  it('duas sessões do mesmo procedimento com conflito na segunda: a nova tentativa grava só a segunda', async () => {
    const result = montar();
    await abrirPeloPlano(result, [['cat-toxina', 'item-1'], ['cat-toxina', 'item-2']]);
    expect(await salvar(result)).toBe(false);
    mockState.agendasCreate.mockClear();
    faixa(result, '14:00', '14:30');
    expect(await salvar(result)).toBe(true);
    expect(mockState.agendasCreate.mock.calls.map(([b]) => b.planejamentoItemId)).toEqual(['item-2']);
  });

  it('plano: fechar a janela no meio avisa o plano só do que foi gravado', async () => {
    const onAgendaSaved = vi.fn();
    const result = montar();
    await abrirPeloPlano(result, [['cat-toxina', 'item-1'], ['cat-fio', 'item-2']], onAgendaSaved);
    expect(await salvar(result)).toBe(false);
    expect(onAgendaSaved).not.toHaveBeenCalled();

    act(() => { result.current.closeModal(); });
    expect(onAgendaSaved).toHaveBeenCalledTimes(1);
    expect(onAgendaSaved.mock.calls[0][0]).toMatchObject({
      dataAgendamento: DIA,
      resultadosOk: [{ planejamentoItemId: 'item-1', dataAgendamento: DIA }],
    });
  });

  it('plano: gravado e depois tirado da lista também é avisado', async () => {
    const onAgendaSaved = vi.fn();
    const result = montar();
    await abrirPeloPlano(result, [['cat-toxina', 'item-1'], ['cat-fio', 'item-2']], onAgendaSaved);
    expect(await salvar(result)).toBe(false);
    act(() => {
      result.current.updateForm('catalogoProcedimentoSaudeIds', ['cat-fio']);
      result.current.removePlanejamentoItemLoteAtIndex({ planejamentoItemId: 'item-1' });
    });
    faixa(result, '14:00', '14:30');
    expect(await salvar(result)).toBe(true);
    expect(onAgendaSaved.mock.calls[0][0].resultadosOk.map((r) => r.planejamentoItemId).sort()).toEqual(['item-1', 'item-2']);
  });

  it('plano: terminar em outro dia informa a data certa de cada item', async () => {
    const onAgendaSaved = vi.fn();
    const result = montar();
    await abrirPeloPlano(result, [['cat-toxina', 'item-1'], ['cat-fio', 'item-2']], onAgendaSaved);
    expect(await salvar(result)).toBe(false);
    faixa(result, '09:00', '09:30', '2029-10-26');
    expect(await salvar(result)).toBe(true);
    expect(onAgendaSaved).toHaveBeenCalledTimes(1);
    expect(onAgendaSaved.mock.calls[0][0].resultadosOk.map((r) => [r.planejamentoItemId, r.dataAgendamento])).toEqual([
      ['item-1', DIA], ['item-2', '2029-10-26'],
    ]);
  });
});
