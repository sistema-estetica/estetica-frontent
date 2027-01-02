import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanosTab } from './PlanosTab.jsx';

vi.mock('../../services/api.js', () => ({
  planejamentosApi: {
    listarPorPaciente: vi.fn(),
    detalhe: vi.fn(),
    criar: vi.fn(),
    adicionarItem: vi.fn(),
    alterarStatus: vi.fn(),
    agendamentosFuturos: vi.fn(),
  },
  motivosCancelamentoApi: {
    listar: vi.fn().mockResolvedValue([{ motivoCancelamentoId: 'm-1', codigo: 'x', nome: 'Paciente desistiu' }]),
  },
  procedimentosApi: { byPaciente: vi.fn().mockResolvedValue([]) },
  pacientesGaleriaApi: { list: vi.fn().mockResolvedValue([]) },
  pacientesApi: { get: vi.fn().mockResolvedValue({}) },
  termosApi: { resolver: vi.fn().mockResolvedValue({ faltantes: [] }) },
  getApiErrorDetail: () => '',
}));

vi.mock('../../hooks/useProcedimentosOptions.js', () => ({
  useProcedimentosOptions: () => ({ options: [], loading: false }),
}));

const { toast, papel } = vi.hoisted(() => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
  papel: { canDeleteAgenda: false },
}));
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => toast }));
vi.mock('../../hooks/usePapel.js', () => ({ usePapel: () => papel }));

vi.mock('./PlanoVisitasTimeline.jsx', () => ({
  PlanoVisitasTimeline: () => <div data-testid="timeline-mock" />,
}));

// "Agora" do teste. A contagem do modal lê o relógio de verdade (hojeDaClinica → Date.now()),
// não o hook mockado abaixo; por isso o relógio é fixado no beforeEach, senão as sessões de
// 25/12 e 28/12 deixam de ser "futuras" quando o calendário passa por elas.
const AGORA_DO_TESTE = '2026-12-20T15:00:00Z';

vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({
    fuso: 'America/Sao_Paulo',
    hojeIso: '2026-12-20',
    agoraMs: Date.parse('2026-12-20T15:00:00Z'),
  }),
}));

const { planejamentosApi } = await import('../../services/api.js');

const planoAtivo = {
  id: '00000000-0000-0000-0000-000000000001',
  statusCodigo: 'ativo',
  criadoEm: '2026-12-10T12:00:00Z',
  itens: [
    {
      id: 'item-1',
      catalogoNome: 'Botox',
      statusItem: 'agendado',
      sessaoAtiva: {
        id: 's1',
        agendaId: 'ag-1',
        statusCodigo: 'agendado',
        dataAgendamento: '2026-12-25',
      },
      sessoes: [
        {
          id: 's1',
          agendaId: 'ag-1',
          statusCodigo: 'agendado',
          dataAgendamento: '2026-12-25',
        },
        {
          id: 's2',
          agendaId: 'ag-2',
          statusCodigo: 'agendado',
          dataAgendamento: '2026-12-28',
        },
      ],
    },
  ],
};

const planoConcluido = {
  id: '00000000-0000-0000-0000-000000000002',
  statusCodigo: 'concluido',
  criadoEm: '2026-11-01T12:00:00Z',
  itens: [{ id: 'item-2', catalogoNome: 'Preenchimento', statusItem: 'realizado' }],
};

async function esperar() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
}

describe('PlanosTab · botão visível Cancelar plano', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Só o Date é fixado; setTimeout continua real (esperar() depende dele).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(AGORA_DO_TESTE));
    planejamentosApi.listarPorPaciente.mockResolvedValue([planoAtivo, planoConcluido]);
    planejamentosApi.detalhe.mockImplementation((id) =>
      Promise.resolve(id === planoConcluido.id ? planoConcluido : planoAtivo),
    );
    planejamentosApi.alterarStatus.mockResolvedValue({ ...planoAtivo, statusCodigo: 'encerrado' });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('Perfil: exibe botão visível apenas para plano ativo, sem menu ⋮, e não colapsa card ao clicar', async () => {
    render(
      <PlanosTab
        variant="profile"
        pacienteId="p1"
        paciente={{ id: 'p1', status: 'ativo' }}
      />,
    );
    await esperar();

    expect(screen.queryByTitle('Mais opções do plano')).toBeNull();
    const botoesCancelar = screen.getAllByRole('button', { name: 'Cancelar plano' });
    expect(botoesCancelar).toHaveLength(1);

    // Card ativo inicia expandido (timeline visível)
    expect(screen.getByTestId('timeline-mock')).toBeTruthy();

    fireEvent.click(botoesCancelar[0]);

    // Modal aberto com contagem deduplicada (ag-1 + ag-2 = 2)
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Cancelar plano?' })).toBeTruthy();
    expect(
      within(dialog).getByText(
        '2 agendamentos futuros vinculados não serão cancelados automaticamente. Se necessário, cancele-os na Agenda.',
      ),
    ).toBeTruthy();

    // Card continua expandido (stopPropagation funcionou)
    expect(screen.getByTestId('timeline-mock')).toBeTruthy();

    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar plano' }));
    });
    await esperar();

    expect(planejamentosApi.alterarStatus).toHaveBeenCalledWith(planoAtivo.id, {
      codigo: 'encerrado',
    });
  });

  it('Hub de Consulta: exibe botão Cancelar plano no header de PlanoProtocoloResumo e confirma', async () => {
    render(
      <PlanosTab
        variant="consulta"
        pacienteId="p1"
        paciente={{ id: 'p1', status: 'ativo' }}
      />,
    );
    await esperar();

    const botao = screen.getByRole('button', { name: 'Cancelar plano' });
    expect(botao).toBeTruthy();

    fireEvent.click(botao);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Cancelar plano?' })).toBeTruthy();

    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar plano' }));
    });
    await esperar();

    expect(planejamentosApi.alterarStatus).toHaveBeenCalledWith(planoAtivo.id, {
      codigo: 'encerrado',
    });
  });

  it('com a opção marcada, manda o motivo junto e diz o que aconteceu com a agenda', async () => {
    papel.canDeleteAgenda = true;
    planejamentosApi.agendamentosFuturos.mockResolvedValue({ cancelaveis: 2, emAtendimento: 0, compartilhados: 0, deOutroProfissional: 0 });
    planejamentosApi.alterarStatus.mockResolvedValue({ agendamentosFuturos: { cancelaveis: 1, emAtendimento: 1 } });
    try {
      render(<PlanosTab variant="profile" pacienteId="p1" paciente={{ id: 'p1', status: 'ativo' }} />);
      await esperar();
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar plano' }));
      await esperar();
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('checkbox'));
      await esperar();
      fireEvent.change(within(dialog).getByLabelText('Motivo do cancelamento'), { target: { value: 'm-1' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar plano' }));
      await esperar();
    } finally {
      papel.canDeleteAgenda = false;
    }
    expect(planejamentosApi.agendamentosFuturos).toHaveBeenCalledWith(planoAtivo.id);
    expect(planejamentosApi.alterarStatus).toHaveBeenCalledWith(planoAtivo.id, {
      codigo: 'encerrado',
      cancelarAgendamentosFuturos: { motivoCancelamentoId: 'm-1' },
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Plano cancelado. 1 agendamento cancelado. 1 continua na Agenda: em atendimento.',
    );
  });

  it('oculta botão quando isPacienteInativo=true (Perfil e Consulta)', async () => {
    const { rerender } = render(
      <PlanosTab
        variant="profile"
        pacienteId="p1"
        paciente={{ id: 'p1', status: 'inativo' }}
      />,
    );
    await esperar();
    expect(screen.queryByRole('button', { name: 'Cancelar plano' })).toBeNull();

    rerender(
      <PlanosTab
        variant="consulta"
        pacienteId="p1"
        paciente={{ id: 'p1', status: 'inativo' }}
      />,
    );
    await esperar();
    expect(screen.queryByRole('button', { name: 'Cancelar plano' })).toBeNull();
  });

  it('oculta botão em Consulta quando gravacaoBloqueada=true', async () => {
    render(
      <PlanosTab
        variant="consulta"
        pacienteId="p1"
        paciente={{ id: 'p1', status: 'ativo' }}
        gravacaoBloqueada
      />,
    );
    await esperar();
    expect(screen.queryByRole('button', { name: 'Cancelar plano' })).toBeNull();
  });

  it('fecha modal aberto ao trocar pacienteId', async () => {
    const { rerender } = render(
      <PlanosTab
        variant="profile"
        pacienteId="p1"
        paciente={{ id: 'p1', status: 'ativo' }}
      />,
    );
    await esperar();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar plano' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    rerender(
      <PlanosTab
        variant="profile"
        pacienteId="p2"
        paciente={{ id: 'p2', status: 'ativo' }}
      />,
    );
    await esperar();

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('o plano deixa de aparecer ativo assim que o servidor responde, sem esperar a releitura da lista', async () => {
    render(<PlanosTab variant="profile" pacienteId="p1" paciente={{ id: 'p1', status: 'ativo' }} />);
    await esperar();
    planejamentosApi.listarPorPaciente.mockReturnValue(new Promise(() => {}));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar plano' }));
    await esperar();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar plano' }));
    await esperar();

    expect(planejamentosApi.alterarStatus).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Cancelar plano' })).toBeNull();
  });
});
