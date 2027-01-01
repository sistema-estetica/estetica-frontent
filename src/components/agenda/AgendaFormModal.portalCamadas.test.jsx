import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgendaFormModal } from './AgendaFormModal.jsx';
import { AgendaDaySheet } from './AgendaDaySheet.jsx';
import { AgendaFormDataHoraSheet } from './AgendaFormDataHoraSheet.jsx';
import { WeekTimeGrid } from './WeekTimeGrid.jsx';

const midia = vi.hoisted(() => ({ desktop: true }));

vi.mock('../../lib/supabaseClient.js', () => ({
  supabase: { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) } },
}));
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
vi.mock('../../hooks/useMediaQuery.js', () => ({
  useMediaQuery: () => midia.desktop,
}));
vi.mock('../../hooks/agenda/useDisponibilidadeDoDia.js', () => ({
  useDisponibilidadeDoDia: () => ({
    slots: [],
    loading: false,
    error: null,
    reload: () => {},
  }),
}));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ minutos: 600 }),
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
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = () => {};
  }
});

beforeEach(() => {
  midia.desktop = true;
  document.body.style.overflow = '';
});

function makeAgenda(form = {}, overrides = {}) {
  return {
    modalMode: 'reagendar',
    isModoPlanejamento: false,
    patientSelectLocked: true,
    roleUserIdAgenda: 'prof-1',
    equipeList: [{ roleUserId: 'prof-1', nome: 'Dra. Teste', apareceNaAgenda: true }],
    procedimentoOptions: [{ id: 'proc-1', nome: 'Limpeza', duracaoMin: 30, tipoCodigo: 'procedimento' }],
    itensPlanoDisponiveis: [],
    planoItemEscolhidoPorCatalogo: {},
    setPlanoItemEscolhidoPorCatalogo: vi.fn(),
    form: {
      pacienteId: 'pac-1',
      pacienteNome: 'Maria Silva',
      tipoAtendimento: 'procedimento',
      tipoAtendimentoLocked: false,
      catalogoProcedimentoSaudeIds: ['proc-1'],
      data: '2026-10-25',
      horaInicio: '09:00',
      horaFimSlot: '09:30',
      observacao: '',
      ...form,
    },
    updateForm: vi.fn(),
    saveAppointment: vi.fn(),
    closeModal: vi.fn(),
    selectDispCalendarioDia: vi.fn(),
    selectDispSlot: vi.fn(),
    clearRangeSelection: vi.fn(),
    handleProximoHorarioLivre: vi.fn(),
    dispCalendarioHeatmap: { cells: [] },
    canSeeAgendaMulti: true,
    canEncaixarForaDisp: true,
    setRoleUserIdAgenda: vi.fn(),
    ...overrides,
  };
}

describe('A1 — AgendaFormModal portal, z-index, Escape e scroll lock', () => {
  it('renderiza em portal no document.body com z-[220] e trava scroll do body', () => {
    const { container, unmount } = render(<AgendaFormModal agenda={makeAgenda()} />);

    const dialog = screen.getByRole('dialog');
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    expect(dialog.className).toContain('z-[220]');
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('UnsavedChangesModal abre acima do AgendaFormModal (z-index 230 via ViewportDialogLayerContext)', () => {
    const inicial = makeAgenda();
    const { rerender } = render(<AgendaFormModal agenda={inicial} />);
    const editado = { ...inicial, form: { ...inicial.form, observacao: 'alterada' } };
    rerender(<AgendaFormModal agenda={editado} />);

    fireEvent.keyDown(window, { key: 'Escape' });

    const tituloConfirmacao = screen.getByText('Descartar o agendamento?');
    const camadaConfirmacao = tituloConfirmacao.closest('[style]');
    expect(camadaConfirmacao).not.toBeNull();
    expect(camadaConfirmacao.style.zIndex).toBe('230');
  });

  it('no tablet/mobile, Escape fecha primeiro o sheet de data/horário (dispSheetOpen) sem fechar o modal', async () => {
    midia.desktop = false;
    const agenda = makeAgenda();
    render(<AgendaFormModal agenda={agenda} />);

    // Abre o AgendaFormDataHoraSheet
    const ctaBtn = screen.getByRole('button', { name: /25\/10|Escolher data e horário/i });
    fireEvent.click(ctaBtn);
    expect(screen.getByText('Escolher data e horário')).toBeInTheDocument();

    // 1º Escape fecha apenas o sheet de data/horário
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Escolher data e horário')).not.toBeInTheDocument();
    });
    expect(agenda.closeModal).not.toHaveBeenCalled();

    // 2º Escape fecha o modal principal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(agenda.closeModal).toHaveBeenCalledTimes(1);
  });

  it('AgendaDaySheet ignora Escape quando escDisabled={true} e fecha quando escDisabled={false}', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <AgendaDaySheet open onClose={onClose} escDisabled>
        <div>Conteúdo do dia</div>
      </AgendaDaySheet>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <AgendaDaySheet open onClose={onClose} escDisabled={false}>
        <div>Conteúdo do dia</div>
      </AgendaDaySheet>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('AgendaFormDataHoraSheet usa useBodyScrollLock compartilhado sem destravar body enquanto outro modal segue aberto', () => {
    const { rerender, unmount } = render(
      <>
        <AgendaDaySheet open onClose={vi.fn()} escDisabled>
          <div>Dia</div>
        </AgendaDaySheet>
        <AgendaFormDataHoraSheet
          open
          diaSelecionado="2026-10-25"
          dayModel={null}
          roleUserIdFiltro="prof-1"
          horaInicio=""
          horaFimSlot=""
          rangePhase="idle"
          profissionalFixado={false}
          heatmap={{ cells: [] }}
          loading={false}
          error=""
          onPrevMonth={vi.fn()}
          onNextMonth={vi.fn()}
          onRetry={vi.fn()}
          onSelecionarDia={vi.fn()}
          onRangeSlotClick={vi.fn()}
          onClearRange={vi.fn()}
          onCancel={vi.fn()}
        />
      </>,
    );

    expect(document.body.style.overflow).toBe('hidden');

    // Fecha o sheet de data/horário enquanto o AgendaDaySheet segue aberto
    rerender(
      <>
        <AgendaDaySheet open onClose={vi.fn()} escDisabled>
          <div>Dia</div>
        </AgendaDaySheet>
        <AgendaFormDataHoraSheet
          open={false}
          diaSelecionado="2026-10-25"
          dayModel={null}
          roleUserIdFiltro="prof-1"
          horaInicio=""
          horaFimSlot=""
          rangePhase="idle"
          profissionalFixado={false}
          heatmap={{ cells: [] }}
          loading={false}
          error=""
          onPrevMonth={vi.fn()}
          onNextMonth={vi.fn()}
          onRetry={vi.fn()}
          onSelecionarDia={vi.fn()}
          onRangeSlotClick={vi.fn()}
          onClearRange={vi.fn()}
          onCancel={vi.fn()}
        />
      </>,
    );

    expect(document.body.style.overflow).toBe('hidden');

    // Agora desmonta tudo — scroll volta ao normal
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('B5 — WeekTimeGrid em 7 colunas a partir de md (tablet)', () => {
  it('monta apenas grade de 7 dias em md (>= 768px) e apenas carrossel mobile abaixo de md', () => {
    const dias = [
      '2026-10-19',
      '2026-10-20',
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
    ];
    const originalMatchMedia = window.matchMedia;
    try {
      window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: query === '(min-width: 768px)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

      const { container, unmount } = render(
        <WeekTimeGrid
          weekDayIsos={dias}
          appointments={[]}
          todayIso="2026-10-21"
          onOpenSlotDetail={vi.fn()}
          onClickEmptySlot={vi.fn()}
          disponibilidades={[]}
        />,
      );

      const rootDesktop = container.firstElementChild;
      expect(rootDesktop.children).toHaveLength(1);
      expect(rootDesktop.innerHTML).toContain('repeat(7, minmax(0, 1fr))');
      expect(rootDesktop.innerHTML).not.toContain('w-[min(92vw,360px)]');
      unmount();

      window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

      const mobileRender = render(
        <WeekTimeGrid
          weekDayIsos={dias}
          appointments={[]}
          todayIso="2026-10-21"
          onOpenSlotDetail={vi.fn()}
          onClickEmptySlot={vi.fn()}
          disponibilidades={[]}
        />,
      );

      const rootMobile = mobileRender.container.firstElementChild;
      expect(rootMobile.children).toHaveLength(1);
      expect(rootMobile.innerHTML).toContain('w-[min(92vw,360px)]');
      expect(rootMobile.innerHTML).not.toContain('repeat(7, minmax(0, 1fr))');
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
