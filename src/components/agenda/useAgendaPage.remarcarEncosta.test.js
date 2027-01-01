// Remarcar para um horário que se sobrepõe ao atual não pode conflitar com o próprio agendamento nem com o grupo.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agendasQueSaemDoLugar, ordemParaRemarcarGrupo, useAgendaPage } from './useAgendaPage';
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
  confirmar: vi.fn(),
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
      { id: 'cat-toxina', nome: 'Toxina', duracaoMin: 30, tipoCodigo: 'procedimento' },
      { id: 'cat-preenchimento', nome: 'Preenchimento', duracaoMin: 30, tipoCodigo: 'procedimento' },
    ],
  }),
}));
vi.mock('./ConfirmacaoForaDispModal', () => ({
  useConfirmacaoForaDisp: () => ({ modal: null, abrirConfirmacao: mockState.confirmar }),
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
const TOXINA = { agendaId: 'ag-toxina', horaInicio: '14:00', horaFim: '14:30', catalogoProcedimentoSaudeId: 'cat-toxina' };
const PREENCHIMENTO = {
  agendaId: 'ag-preenchimento', horaInicio: '14:30', horaFim: '15:00', catalogoProcedimentoSaudeId: 'cat-preenchimento',
};
const linha = (extra) => ({
  id: extra.agendaId, data: DIA, dataAgendamento: DIA, status: 'confirmado', statusCodigo: 'confirmado',
  duracaoMin: 30, pacienteId: 'pac-1', pacienteNome: 'Paciente', profissionalRoleUserId: 'prof-role-1', ...extra,
});

/** Servidor de mentira com a regra real: outra agenda ativa no horário dá 409; a de origem não conta e sai do lugar. */
function servidorCom(linhas) {
  const ativas = linhas.map((l) => ({ id: l.agendaId, ini: l.horaInicio, fim: l.horaFim }));
  mockState.agendasCreate.mockImplementation(async (body) => {
    const ini = body.horaInicio.slice(0, 5);
    const fim = body.horaFim.slice(0, 5);
    if (ativas.some((a) => a.id !== body.agendaIdOrigem && ini < a.fim && fim > a.ini)) {
      throw Object.assign(new Error('conflito de agenda'), { status: 409, body: { detail: 'conflito de agenda' } });
    }
    const pos = ativas.findIndex((a) => a.id === body.agendaIdOrigem);
    if (pos >= 0) ativas.splice(pos, 1);
    const nova = { id: `nova-${body.catalogoProcedimentoSaudeId}`, ini, fim };
    ativas.push(nova);
    return { ...body, id: nova.id, statusCodigo: 'pendente' };
  });
}

async function remarcar(grupo, linhas, inicio, fim) {
  fetchDashboardAppointmentsForRange.mockResolvedValue(linhas);
  servidorCom(linhas);
  const canal = criarAvisosFalsos();
  const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), { wrapper: canal.Wrapper });
  await act(async () => { result.current.openReagendarModal(grupo[0], grupo); });
  await act(async () => { result.current.updateForm('data', DIA); });
  await act(async () => {
    result.current.updateForm('horaInicio', inicio);
    result.current.updateForm('horaFimSlot', fim);
  });
  const conflitaNaTela = result.current.horarioConflita;
  const onConflictResult = vi.fn();
  let ok;
  await act(async () => { ok = await result.current.saveAppointment({ onConflictResult }); });
  return {
    ok,
    conflitaNaTela,
    resultados: onConflictResult.mock.calls[0]?.[0],
    enviados: mockState.agendasCreate.mock.calls.map(([b]) => [b.agendaIdOrigem, b.horaInicio.slice(0, 5)]),
  };
}

describe('remarcar para um horário que encosta no atual', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2029-10-20T09:00:00-03:00'));
    vi.clearAllMocks();
    mockState.planejamentosListar.mockResolvedValue([]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('um procedimento: 14h-15h para 14h30-15h30 salva', async () => {
    const um = linha({ ...TOXINA, horaFim: '15:00', duracaoMin: 60 });
    const r = await remarcar([um], [um], '14:30', '15:30');
    expect(r).toMatchObject({ ok: true, conflitaNaTela: false, enviados: [['ag-toxina', '14:30']] });
  });

  it('dois procedimentos meia hora para frente: o segundo sai do lugar antes', async () => {
    const grupo = [linha(TOXINA), linha(PREENCHIMENTO)];
    const r = await remarcar(grupo, grupo, '14:30', '15:30');
    expect(r).toMatchObject({
      ok: true, conflitaNaTela: false, enviados: [['ag-preenchimento', '15:00'], ['ag-toxina', '14:30']],
    });
  });

  it('dois procedimentos meia hora para trás: na ordem normal', async () => {
    const grupo = [linha(TOXINA), linha(PREENCHIMENTO)];
    const r = await remarcar(grupo, grupo, '13:30', '14:30');
    expect(r).toMatchObject({
      ok: true, conflitaNaTela: false, enviados: [['ag-toxina', '13:30'], ['ag-preenchimento', '14:00']],
    });
  });

  it('outro paciente no horário continua barrando e nenhum do grupo sai do lugar', async () => {
    const grupo = [linha(TOXINA), linha(PREENCHIMENTO)];
    const outro = linha({ agendaId: 'ag-outro', pacienteId: 'pac-2', horaInicio: '15:00', horaFim: '15:30' });
    const r = await remarcar(grupo, [...grupo, outro], '14:30', '15:30');
    expect(r).toMatchObject({ ok: false, conflitaNaTela: true, enviados: [] });
    expect(r.resultados.map((x) => [x.id, x.status])).toEqual([
      ['cat-toxina', 'conflito'], ['cat-preenchimento', 'conflito'],
    ]);
  });
});

describe('salvar em dia de feriado', () => {
  const opcoes = () => mockState.agendasCreate.mock.calls.map(([, o]) => o);
  const erro = (texto) => Object.assign(new Error(`[HTTP 409] ${texto}`), { status: 409, body: { error: texto } });
  const grupo = [linha(TOXINA), linha(PREENCHIMENTO)];

  async function remarcarNoFeriado({ foraDoExpediente = false } = {}) {
    fetchDashboardAppointmentsForRange.mockResolvedValue(grupo);
    mockState.agendasCreate.mockImplementation(async (body, o = {}) => {
      if (!o.confirmarFeriado && !o.forcar) throw erro('DIA_DE_FERIADO: Padroeira');
      if (foraDoExpediente && !o.forcar) throw erro('FORA_DA_DISPONIBILIDADE: clínica fechada neste dia');
      return { ...body, id: `nova-${body.catalogoProcedimentoSaudeId}`, statusCodigo: 'pendente' };
    });
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), { wrapper: criarAvisosFalsos().Wrapper });
    await act(async () => { result.current.openReagendarModal(grupo[0], grupo); });
    await act(async () => { result.current.updateForm('data', DIA); });
    await act(async () => {
      result.current.updateForm('horaInicio', '16:00');
      result.current.updateForm('horaFimSlot', '17:00');
    });
    let ok;
    await act(async () => { ok = await result.current.saveAppointment(); });
    return ok;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2029-10-20T09:00:00-03:00'));
    vi.clearAllMocks();
    mockState.planejamentosListar.mockResolvedValue([]);
  });
  afterEach(() => {
    mockState.confirmar.mockReset();
    vi.useRealTimers();
  });

  it('pergunta uma vez só, com o nome do feriado, e grava os dois procedimentos', async () => {
    mockState.confirmar.mockResolvedValue(true);
    expect(await remarcarNoFeriado()).toBe(true);
    expect(mockState.confirmar.mock.calls).toEqual([[{
      titulo: 'Dia de feriado',
      texto: '25/10/2029 é feriado na clínica (Padroeira). Confirmar mesmo assim?',
    }]]);
    expect(opcoes()).toEqual([undefined, { confirmarFeriado: true }, { confirmarFeriado: true }]);
  });

  it('quem cancela a pergunta não grava nada', async () => {
    mockState.confirmar.mockResolvedValue(false);
    expect(await remarcarNoFeriado()).toBe(false);
    expect(opcoes()).toEqual([undefined]);
  });

  it('fora do expediente continua tendo a própria pergunta', async () => {
    mockState.confirmar.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await remarcarNoFeriado({ foraDoExpediente: true })).toBe(false);
    expect(mockState.confirmar).toHaveBeenCalledTimes(2);
    expect(mockState.confirmar.mock.calls[1]).toEqual([]);
  });
});

describe('remarcar direto para um dia de feriado', () => {
  it('pergunta e, com o sim, repete a remarcação confirmada', async () => {
    vi.clearAllMocks();
    const { agendasApi } = await import('../../services/api');
    const reagendar = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('[HTTP 409] DIA_DE_FERIADO: Padroeira'), {
        status: 409, body: { error: 'DIA_DE_FERIADO: Padroeira' },
      }))
      .mockResolvedValue({ id: 'nova' });
    agendasApi.reagendar = reagendar;
    mockState.confirmar.mockResolvedValue(true);
    const { result } = renderHook(() => useAgendaPage({ authEnabled: true }), { wrapper: criarAvisosFalsos().Wrapper });
    const payload = { novaData: DIA };
    let ok;
    await act(async () => { ok = await result.current.handleReagendar('a1', payload); });
    expect(ok).toBe(true);
    expect(mockState.confirmar).toHaveBeenCalledTimes(1);
    expect(reagendar.mock.calls).toEqual([['a1', payload], ['a1', payload, { confirmarFeriado: true }]]);
  });
});

describe('agendasQueSaemDoLugar', () => {
  const grupo = { 'cat-a': 'ag-a', 'cat-b': 'ag-b' };
  it('remarcar: só as do grupo que continuam no modal', () => {
    const base = { modalMode: 'reagendar', agendaId: 'ag-a', grupo };
    expect(agendasQueSaemDoLugar({ ...base, catalogoIds: ['cat-a', 'cat-b'] })).toEqual(['ag-a', 'ag-b']);
    expect(agendasQueSaemDoLugar({ ...base, catalogoIds: ['cat-b'] })).toEqual(['ag-b']);
  });
  it('consulta e retorno (sem catálogo): a própria', () => {
    expect(agendasQueSaemDoLugar({ modalMode: 'reagendar', agendaId: 'ag-x', grupo: {}, catalogoIds: [] })).toEqual(['ag-x']);
  });
  it('novo agendamento: nenhuma', () => {
    expect(agendasQueSaemDoLugar({ modalMode: 'create', catalogoIds: ['cat-a'], grupo: {} })).toEqual([]);
  });
});

describe('ordemParaRemarcarGrupo', () => {
  const f = (startMin, endMin) => ({ startMin, endMin });
  it('troca de lugar entre dois não tem ordem boa: mantém a original', () => {
    expect(ordemParaRemarcarGrupo([
      { novo: f(30, 60), antigo: f(0, 30) }, { novo: f(0, 30), antigo: f(30, 60) },
    ])).toEqual([0, 1]);
  });
  it('sem horário antigo no dia: original', () => {
    expect(ordemParaRemarcarGrupo([{ novo: f(0, 30), antigo: null }, { novo: f(30, 60), antigo: null }])).toEqual([0, 1]);
  });
});
