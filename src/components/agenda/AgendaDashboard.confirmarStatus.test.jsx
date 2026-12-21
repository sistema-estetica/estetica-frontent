import { createElement, StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TRAVA_TOQUE_DUPLO_MS } from './AgendaConfirmarStatusModal.jsx';

vi.mock('./AgendaTopbar.jsx', () => ({ AgendaTopbar: () => null }));
vi.mock('./AgendaControlStrip.jsx', () => ({ AgendaControlStrip: () => null }));
vi.mock('./AgendaCalendarGrid.jsx', () => ({ AgendaCalendarGrid: () => null }));
vi.mock('./AgendaCalendarSkeleton.jsx', () => ({ AgendaCalendarSkeleton: () => null }));
vi.mock('./AgendaDaySheet.jsx', () => ({ AgendaDaySheet: () => null }));
vi.mock('./AgendaDayRail.jsx', () => ({ AgendaDayRail: () => null }));
vi.mock('./AgendaWeekStrip.jsx', () => ({ AgendaWeekStrip: () => null }));
vi.mock('./AgendaKbdHint.jsx', () => ({ AgendaKbdHint: () => null }));
vi.mock('./WeekTimeGrid', () => ({ WeekTimeGrid: () => null }));
vi.mock('./AgendaWeekSlotDetailModal.jsx', () => ({ AgendaWeekSlotDetailModal: () => null }));
vi.mock('./AgendaAdvanceConfirmModal.jsx', () => ({ AgendaAdvanceConfirmModal: () => null }));
vi.mock('./AgendaNovoChoiceModal.jsx', () => ({ AgendaNovoChoiceModal: () => null }));
vi.mock('../assinaturas/ModalEscolhaAssinatura.jsx', () => ({ ModalEscolhaAssinatura: () => null }));
vi.mock('../anamnese/SolicitarAnamneseModal.jsx', () => ({ SolicitarAnamneseModal: () => null }));
vi.mock('./useAgendaPage', () => ({ formatLongDate: (iso) => `dia ${iso}` }));
vi.mock('./hooks/useAgendaKeyboardShortcuts.js', () => ({ useAgendaKeyboardShortcuts: () => {} }));
vi.mock('../hooks/useFusoClinica.js', () => ({ useFusoClinica: () => ({ fuso: 'America/Sao_Paulo' }) }));
vi.mock('../../hooks/useMediaQuery.js', () => ({ useMediaQuery: () => true }));

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => toast }));
vi.mock('../../hooks/usePapel.js', () => ({
  usePapel: () => ({ canDeleteAgenda: true, canStartAnamnese: true, roleUserId: 'ru-eu' }),
}));
// Hoje o botão "Realizado" não aparece em nenhum status (agendaSlotActionVisibility.js devolve
// showRealizado: false em todos). O teste liga o botão para provar que, se ele voltar, passa pela pergunta.
vi.mock('../../utils/agendaSlotActionVisibility.js', async (original) => {
  const real = await original();
  return {
    ...real,
    getAgendaSlotActionVisibility: (status, opts) => ({
      ...real.getAgendaSlotActionVisibility(status, opts),
      showRealizado: status === 'confirmado',
    }),
  };
});
// O cartão do resumo do dia só desenha os botões de ação que o painel entrega.
vi.mock('./AgendaSummaryEntryCard.jsx', () => ({
  AgendaSummaryEntryCard: ({ entry, renderSlotActions }) =>
    createElement('div', null, renderSlotActions(entry.kind === 'group' ? entry : entry.appointment)),
}));

const { AgendaDashboard } = await import('./AgendaDashboard.jsx');

const DIA = '2026-11-26';

function linha(id, horaInicio, procedimentoNome, extra) {
  return {
    id,
    agendaId: id,
    data: DIA,
    horaInicio,
    duracaoMin: 30,
    tipo: 'atendimento',
    status: 'confirmado',
    pacienteId: 'pac-1',
    pacienteNome: 'Maria Souza',
    procedimentoNome,
    roleUserId: 'ru-eu',
    profissionalRoleUserId: 'ru-eu',
    ...extra,
  };
}

function montar(items, extra) {
  const agenda = {
    viewMode: 'list',
    loading: false,
    isNivel1: false,
    error: null,
    groupedAppointments: [{ date: DIA, items }],
    appointments: items,
    selectedDayAppointments: [],
    filteredWeekGridAppointments: [],
    weekGridAppointments: [],
    todayIso: DIA,
    selectedDay: DIA,
    weekDayIsos: [],
    appointmentsByDate: {},
    statusFilters: [],
    statusFilterCounts: {},
    closeDaySheet: () => {},
    selectDay: () => {},
    handleAtualizarStatus: vi.fn().mockResolvedValue(true),
    handleMarcarNaoCompareceu: vi.fn().mockResolvedValue(true),
    handleEnviarWhatsApp: vi.fn(),
    refreshDashboard: vi.fn().mockResolvedValue(undefined),
    canSeeAgendaMulti: false,
    equipeList: [],
    ...extra,
  };
  render(
    createElement(
      StrictMode,
      null,
      createElement(AgendaDashboard, {
        agenda,
        patients: [],
        onStartAttendance: vi.fn(),
        onVoltarConsulta: vi.fn(),
        onSlotCancelar: vi.fn(),
        onSlotReagendar: vi.fn(),
      }),
    ),
  );
  // Abre o resumo do dia, onde os botões aparecem.
  fireEvent.click(screen.getByRole('button', { name: /dia 2026-11-26/ }));
  return agenda;
}

function esperarTravaDoToqueDuplo() {
  return act(() => new Promise((resolve) => setTimeout(resolve, TRAVA_TOQUE_DUPLO_MS + 40)));
}

function pergunta() {
  return screen.getByRole('dialog');
}

describe('AgendaDashboard: confirmação de Realizado e Não compareceu', () => {
  beforeEach(() => {
    toast.success.mockClear();
    toast.error.mockClear();
  });

  it('"Realizado" só abre a pergunta com paciente, hora e procedimento; nada é gravado', () => {
    const agenda = montar([linha('ag-1', '14:00', 'Botox')]);
    fireEvent.click(screen.getByRole('button', { name: 'Realizado' }));

    expect(agenda.handleAtualizarStatus).not.toHaveBeenCalled();
    const dialogo = pergunta();
    expect(within(dialogo).getByText('Marcar como realizado?')).toBeInTheDocument();
    expect(within(dialogo).getByText('Maria Souza')).toBeInTheDocument();
    expect(within(dialogo).getByText('14:00')).toBeInTheDocument();
    expect(within(dialogo).getByText('Botox')).toBeInTheDocument();
  });

  it('"Voltar" fecha a pergunta sem gravar', async () => {
    const agenda = montar([linha('ag-1', '14:00', 'Botox')]);
    fireEvent.click(screen.getByRole('button', { name: 'Não compareceu' }));
    fireEvent.click(within(pergunta()).getByRole('button', { name: 'Voltar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(agenda.handleMarcarNaoCompareceu).not.toHaveBeenCalled();
    expect(agenda.handleAtualizarStatus).not.toHaveBeenCalled();
  });

  it('confirmar grava o realizado uma única vez e fecha a pergunta', async () => {
    const agenda = montar([linha('ag-1', '14:00', 'Botox')]);
    fireEvent.click(screen.getByRole('button', { name: 'Realizado' }));
    await esperarTravaDoToqueDuplo();
    fireEvent.click(within(pergunta()).getByRole('button', { name: 'Marcar realizado' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(agenda.handleAtualizarStatus).toHaveBeenCalledTimes(1);
    expect(agenda.handleAtualizarStatus).toHaveBeenCalledWith('ag-1', 'realizado');
  });

  it('o toque logo depois de abrir (segundo toque de um toque duplo) não confirma', async () => {
    const agenda = montar([linha('ag-1', '14:00', 'Botox')]);
    fireEvent.click(screen.getByRole('button', { name: 'Realizado' }));
    fireEvent.click(within(pergunta()).getByRole('button', { name: 'Marcar realizado' }));

    expect(agenda.handleAtualizarStatus).not.toHaveBeenCalled();
    expect(pergunta()).toBeInTheDocument();
  });

  it('grupo: a pergunta lista os 2 procedimentos e confirmar marca os 2 como não compareceu', async () => {
    const agenda = montar([linha('ag-1', '14:00', 'Botox'), linha('ag-2', '14:30', 'Preenchimento labial')]);
    fireEvent.click(screen.getByRole('button', { name: 'Não compareceu' }));

    const dialogo = pergunta();
    expect(within(dialogo).getByText('Marcar como não compareceu?')).toBeInTheDocument();
    expect(within(dialogo).getByText(/2 procedimentos/)).toBeInTheDocument();
    expect(within(dialogo).getByText('Botox')).toBeInTheDocument();
    expect(within(dialogo).getByText('Preenchimento labial')).toBeInTheDocument();
    expect(agenda.handleMarcarNaoCompareceu).not.toHaveBeenCalled();

    await esperarTravaDoToqueDuplo();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Marcar não compareceu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const lote = { successToast: false, skipDashboardRefresh: true };
    expect(agenda.handleMarcarNaoCompareceu.mock.calls).toEqual([
      ['ag-1', lote],
      ['ag-2', lote],
    ]);
    expect(agenda.refreshDashboard).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('2 agendamentos marcados como não compareceu');
  });

  it('dois toques rápidos no confirmar gravam uma vez só e travam os botões enquanto grava', async () => {
    let soltar;
    const gravacao = new Promise((resolve) => {
      soltar = resolve;
    });
    const agenda = montar([linha('ag-1', '14:00', 'Botox')], {
      handleAtualizarStatus: vi.fn(() => gravacao),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Realizado' }));
    await esperarTravaDoToqueDuplo();
    const confirmar = within(pergunta()).getByRole('button', { name: 'Marcar realizado' });
    fireEvent.click(confirmar);
    fireEvent.click(confirmar);

    expect(agenda.handleAtualizarStatus).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(within(pergunta()).getByRole('button', { name: 'Gravando…' })).toBeDisabled());
    expect(within(pergunta()).getByRole('button', { name: 'Voltar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Realizado' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Não compareceu' })).toBeDisabled();

    await act(async () => {
      soltar(true);
      await gravacao;
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(agenda.handleAtualizarStatus).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Realizado' })).not.toBeDisabled();
  });
});
