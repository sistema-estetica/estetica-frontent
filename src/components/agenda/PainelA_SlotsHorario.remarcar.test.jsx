// Ao remarcar, o horário que o próprio agendamento ocupa precisa continuar clicável.
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PainelA_SlotsHorario } from './PainelA_SlotsHorario.jsx';

vi.mock('../../contexts/useDisponibilidadeRevision.js', () => ({
  useDisponibilidadeRevision: () => ({ revision: 0 }),
}));

const slot = (hhmm, startMin) => ({ hhmm, startMin, state: 'livre', clickable: true });
const dayModel = {
  slots: [slot('14:00', 840), slot('14:30', 870), slot('15:00', 900)],
  windows: [{ startMin: 480, endMin: 1080 }],
  dayEndMin: 1080,
};

// Servidor falso: 14h-15h está ocupado pela agenda ag-1, a não ser que ela seja ignorada.
vi.mock('../../services/api.js', () => ({
  agendaDisponibilidadeApi: {
    slotsDoDia: async ({ ignorarAgendaIds }) =>
      (ignorarAgendaIds?.includes('ag-1') ? ['14:00:00', '14:30:00', '15:00:00'] : ['15:00:00']).map((hora) => ({
        hora,
        qtdProfissionais: 1,
        profissionais: [{ roleUserId: 'p1' }],
      })),
  },
}));

const habilitado = (hora) => screen.queryByRole('option', { name: new RegExp(`^${hora}, disponível`) }) != null;

describe('PainelA_SlotsHorario ao remarcar', () => {
  it('libera 14:30 quando a agenda das 14h às 15h é a que está sendo remarcada', async () => {
    render(<PainelA_SlotsHorario diaSelecionado="2027-01-12" dayModel={dayModel} ignorarAgendaIds={['ag-1']} />);
    await waitFor(() => expect(habilitado('14:30')).toBe(true));
  });

  it('mantém 14:30 travado quando a agenda é de outro', async () => {
    render(<PainelA_SlotsHorario diaSelecionado="2027-01-12" dayModel={dayModel} ignorarAgendaIds={['ag-2']} />);
    await waitFor(() => expect(habilitado('15:00')).toBe(true));
    expect(habilitado('14:30')).toBe(false);
  });
});
