// Confirmação por WhatsApp pela agenda: a aba abre no toque e bloqueio não conta como envio.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgendaPage } from './useAgendaPage';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';

const mockState = vi.hoisted(() => ({
  org: {
    orgId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    roleUserId: 'prof-role-1',
    roleNome: 'Dr. Teste',
    apareceNaAgenda: true,
    fusoHorario: 'America/Sao_Paulo',
  },
  gerar: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => mockState.org }));
vi.mock('../../contexts/useDisponibilidadeRevision.js', () => ({
  useDisponibilidadeRevision: () => ({ bumpRevision: vi.fn() }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => mockState.toast,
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
vi.mock('../../hooks/useProcedimentosOptions', () => ({ useProcedimentosOptions: () => ({ options: [] }) }));
vi.mock('./ConfirmacaoForaDispModal', () => ({
  useConfirmacaoForaDisp: () => ({ modal: null, abrirConfirmacao: vi.fn() }),
}));
vi.mock('../../utils/agendaTipoProcedimento.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveTipoProcedimentoIdByCodigo: vi.fn().mockResolvedValue('tipo-1'),
}));
vi.mock('../../utils/agendaCancelamentoMotivo.js', async (importOriginal) => ({
  ...(await importOriginal()),
  resolveMotivoCancelamentoIdByCodigo: vi.fn().mockResolvedValue('motivo-1'),
}));

vi.mock('../../services/api', () => {
  const genericApi = new Proxy({}, { get: () => vi.fn().mockResolvedValue([]) });
  return {
    agendasApi: {
      create: vi.fn(),
      byRange: vi.fn().mockResolvedValue([]),
      byProfissional: vi.fn().mockResolvedValue([]),
      ocupacoes: vi.fn().mockResolvedValue([]),
    },
    planejamentosApi: genericApi,
    pacientesApi: genericApi,
    catalogosApi: genericApi,
    anamneseApi: genericApi,
    confirmacaoApi: { gerar: (...args) => mockState.gerar(...args) },
    disponibilidadeApi: genericApi,
    equipeApi: { list: vi.fn().mockResolvedValue([]) },
    feriadosApi: { listar: vi.fn().mockResolvedValue([]) },
    organizacoesHorariosApi: genericApi,
    procedimentosApi: genericApi,
    getApiErrorToastMessage: () => 'Erro',
    isAbortError: () => false,
  };
});

vi.mock('../../utils/agendaDashboardMapping', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchDashboardAppointmentsForRange: vi.fn().mockResolvedValue([]),
}));

const URL_WA = 'https://wa.me/5555999990000?text=oi';
const novaAba = () => ({ document: { body: {} }, location: { replace: vi.fn() }, close: vi.fn(), closed: false });

describe('useAgendaPage — enviar confirmação por WhatsApp', () => {
  let open;
  beforeEach(() => {
    vi.clearAllMocks();
    open = vi.spyOn(window, 'open').mockReturnValue(null);
    mockState.gerar.mockResolvedValue({ urlWhatsApp: URL_WA });
  });
  afterEach(() => vi.restoreAllMocks());

  const montar = () =>
    renderHook(() => useAgendaPage({ authEnabled: true }), { wrapper: criarAvisosFalsos().Wrapper }).result;
  const enviar = (result) => act(() => result.current.handleEnviarWhatsApp('ag-1'));

  it('abre a aba antes de pedir o link e leva ao WhatsApp quando ele chega', async () => {
    const aba = novaAba();
    open.mockReturnValue(aba);
    mockState.gerar.mockImplementation(async () => {
      expect(open).toHaveBeenCalledWith('', '_blank');
      return { urlWhatsApp: URL_WA };
    });
    expect(await enviar(montar())).toBe(true);
    expect(aba.location.replace).toHaveBeenCalledWith(URL_WA);
  });

  it('bloqueada: avisa, devolve false, e o segundo toque abre o mesmo link sem gerar outro', async () => {
    const result = montar();
    expect(await enviar(result)).toBe(false);
    expect(mockState.toast.success).not.toHaveBeenCalled();
    expect(mockState.toast.error).toHaveBeenCalledTimes(1);

    open.mockReturnValue(novaAba());
    expect(await enviar(result)).toBe(true);
    expect(open).toHaveBeenLastCalledWith(URL_WA, '_blank');
    expect(mockState.gerar).toHaveBeenCalledTimes(1);
  });

  it('servidor recusou: fecha a aba e avisa', async () => {
    const aba = novaAba();
    open.mockReturnValue(aba);
    mockState.gerar.mockRejectedValue(new Error('sem telefone'));
    expect(await enviar(montar())).toBe(false);
    expect(aba.close).toHaveBeenCalled();
    expect(mockState.toast.error).toHaveBeenCalledTimes(1);
  });
});
