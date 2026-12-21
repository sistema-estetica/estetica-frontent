import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AgendaFormModal } from './AgendaFormModal.jsx';
import { CalendarioMensal } from './CalendarioMensal.jsx';
import { AgendaFormDataHoraSheet } from './AgendaFormDataHoraSheet.jsx';
import { buildMonthHeatmap } from '../../utils/agendaDisponibilidadeBuilder.js';

vi.mock('../../contexts/OrgContext', () => ({
  useOrg: () => ({
    roleUserId: 'prof-1',
    roleNome: 'Dra. Teste',
    orgId: 'org-1',
    apareceNaAgenda: true,
  }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock('../../hooks/useMediaQuery.js', () => ({ useMediaQuery: () => true }));
vi.mock('../../hooks/agenda/useDisponibilidadeDoDia.js', () => ({
  useDisponibilidadeDoDia: () => ({
    slots: [],
    loading: false,
    error: null,
    reload: () => {},
  }),
}));

beforeAll(() => {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
});

const CLINICA = [1, 2, 3, 4, 5].map((diaSemana) => ({
  diaSemana,
  horaInicio: '08:00',
  horaFim: '18:00',
  ativo: true,
}));

const FERIADO = { id: 'f-1', data: '2026-12-25', nome: 'Natal QA' };

function criarHeatmap(selectedIso = '2026-12-24') {
  return buildMonthHeatmap({
    monthDate: new Date(2026, 11, 1),
    disponibilidade: CLINICA,
    dtos: [],
    todayIso: '2026-12-01',
    selectedIso,
    duracaoPretendida: 30,
    feriadosPorIso: { '2026-12-25': FERIADO },
  });
}

function criarAgendaBase(extra = {}) {
  return {
    modalMode: 'create',
    isModoPlanejamento: false,
    patientSelectLocked: false,
    roleUserIdAgenda: 'prof-1',
    equipeList: [{ roleUserId: 'prof-1', nome: 'Dra. Teste', apareceNaAgenda: true }],
    procedimentoOptions: [{ id: 'proc-1', nome: 'Toxina', duracaoMin: 30, tipoCodigo: 'procedimento' }],
    itensPlanoDisponiveis: [],
    planoItemEscolhidoPorCatalogo: {},
    setPlanoItemEscolhidoPorCatalogo: vi.fn(),
    form: {
      pacienteId: 'pac-1',
      pacienteNome: 'Maria Silva',
      tipoAtendimento: 'procedimento',
      tipoAtendimentoLocked: false,
      catalogoProcedimentoSaudeIds: ['proc-1'],
      data: '2026-12-25',
      horaInicio: '09:00',
      horaFimSlot: '09:30',
      observacao: '',
    },
    formErrors: {},
    updateForm: vi.fn(),
    saveAppointment: vi.fn(),
    closeModal: vi.fn(),
    selectDispCalendarioDia: vi.fn(),
    selectDispSlot: vi.fn(),
    clearRangeSelection: vi.fn(),
    handleProximoHorarioLivre: vi.fn(),
    dispCalendarioHeatmap: criarHeatmap('2026-12-25'),
    feriadoSelecionado: FERIADO,
    canSeeAgendaMulti: true,
    canEncaixarForaDisp: true,
    setRoleUserIdAgenda: vi.fn(),
    ...extra,
  };
}

describe('Feriado no calendário e nos modais de agendamento', () => {
  it('CalendarioMensal destaca célula de feriado com label/title/aria-label e mantém precedência de selecionado', () => {
    const { rerender } = render(
      <CalendarioMensal
        heatmap={criarHeatmap('2026-12-24')}
        diaSelecionado="2026-12-24"
        onSelecionarDia={vi.fn()}
        showDensityLegend
        showFechadoLegend
        showVagasCount
      />,
    );

    const celulaNatal = screen.getByRole('gridcell', { name: /Feriado: Natal QA/i });
    expect(celulaNatal).toBeEnabled();
    expect(celulaNatal).toHaveAttribute('title', expect.stringContaining('Feriado: Natal QA'));
    expect(celulaNatal.className).toContain('bg-amber-50');
    expect(celulaNatal).toHaveTextContent(/feriado/i);

    rerender(
      <CalendarioMensal
        heatmap={criarHeatmap('2026-12-25')}
        diaSelecionado="2026-12-25"
        onSelecionarDia={vi.fn()}
        showDensityLegend
        showFechadoLegend
        showVagasCount
      />,
    );

    const natalSelecionado = screen.getByRole('gridcell', { name: /Feriado: Natal QA/i });
    expect(natalSelecionado).toHaveAttribute('aria-selected', 'true');
    expect(natalSelecionado.className).toContain('bg-[#0f766e]');
    expect(natalSelecionado.className).toContain('ring-amber-400');
  });

  it('AgendaFormModal exibe aviso âmbar de feriado no desktop sem bloquear o envio', async () => {
    const saveAppointment = vi.fn().mockResolvedValue(undefined);
    render(<AgendaFormModal agenda={criarAgendaBase({ saveAppointment })} />);

    expect(
      screen.getByText(
        'Atenção: este dia é um feriado cadastrado pela clínica (Natal QA). Você ainda pode agendar normalmente se desejar.',
      ),
    ).toBeInTheDocument();

    const btnConfirmar = screen.getByRole('button', { name: /Confirmar/i });
    expect(btnConfirmar).toBeEnabled();
    fireEvent.click(btnConfirmar);
    await waitFor(() => expect(saveAppointment).toHaveBeenCalledTimes(1));
  });

  it('AgendaFormDataHoraSheet (mobile) também exibe banner de feriado', () => {
    render(
      <AgendaFormDataHoraSheet
        open
        diaSelecionado="2026-12-25"
        dayModel={null}
        roleUserIdFiltro="prof-1"
        horaInicio=""
        horaFimSlot=""
        rangePhase="idle"
        profissionalFixado={false}
        heatmap={criarHeatmap('2026-12-25')}
        loading={false}
        error=""
        onPrevMonth={vi.fn()}
        onNextMonth={vi.fn()}
        onRetry={vi.fn()}
        onSelecionarDia={vi.fn()}
        onRangeSlotClick={vi.fn()}
        onClearRange={vi.fn()}
        onCancel={vi.fn()}
        horaInicioError=""
        feriadoSelecionado={FERIADO}
      />,
    );

    expect(
      screen.getByText(
        'Atenção: este dia é um feriado cadastrado pela clínica (Natal QA). Você ainda pode agendar normalmente se desejar.',
      ),
    ).toBeInTheDocument();
  });
});
