// Remarcar encostando no horário atual: o antigo (reagendado) e o novo não podem virar um cartão só.
import { describe, expect, it } from 'vitest';
import { groupConsecutiveAppointments } from './agendaDayInsights.js';
import { getGroupedRailStripeClass, getGroupedStatusBadgePresentation } from './agendaRailHelpers.js';

const ag = (id, horaInicio, horaFim, status) => ({
  id, horaInicio, horaFim, status, duracaoMin: 30, data: '2027-01-13', pacienteId: 'p1', profissionalRoleUserId: 'd1',
});
const cartoes = (rows) =>
  groupConsecutiveAppointments(rows).map((e) => (e.appointments || [e.appointment]).map((a) => a.id).join('+'));

describe('groupConsecutiveAppointments com agenda reagendada', () => {
  it('separa o grupo antigo do novo quando os horários se sobrepõem', () => {
    const antigas = [ag('a1', '14:00', '14:30', 'reagendado'), ag('a2', '14:30', '15:00', 'reagendado')];
    const novas = [ag('n1', '14:30', '15:00', 'pendente'), ag('n2', '15:00', '15:30', 'pendente')];
    expect(cartoes([...antigas, ...novas])).toEqual(['a1+a2', 'n1+n2']);
    expect(cartoes([...novas, ...antigas])).toEqual(['a1+a2', 'n1+n2']);
  });

  it('separa o antigo do novo quando só se encostam', () => {
    expect(cartoes([ag('a', '14:00', '14:30', 'reagendado'), ag('n', '14:30', '15:00', 'pendente')])).toEqual(['a', 'n']);
  });

  it('continua juntando procedimentos seguidos que valem', () => {
    expect(cartoes([ag('x', '14:00', '14:30', 'confirmado'), ag('y', '14:30', '15:00', 'pendente')])).toEqual(['x+y']);
  });

  it('o cartão antigo diz "Reagendado", sem faixa de pendente', () => {
    const antigas = [ag('a1', '14:00', '14:30', 'reagendado'), ag('a2', '14:30', '15:00', 'reagendado')];
    expect(getGroupedStatusBadgePresentation(antigas).label).toBe('Reagendado');
    expect(getGroupedRailStripeClass(antigas)).toBe('bg-ink-300');
  });
});
