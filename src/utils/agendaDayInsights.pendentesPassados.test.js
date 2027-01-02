// O chip "Pendentes" da Agenda não conta o que já passou sem confirmação; o agendamento não muda e segue na lista.
import { describe, expect, it } from 'vitest';
import { countAppointmentsByStatusBucket, filterAppointmentsByStatusFilters } from './agendaDayInsights.js';
import { isAgendamentoHojePassado } from './sortAgendamentosHojePulse.js';

const FUSO = 'America/Sao_Paulo';
const AGORA = new Date('2027-01-02T15:30:00Z'); // 12:30 na clínica
const ag = (id, data, horaFim, status) => ({ id, data, horaInicio: '08:00', horaFim, status });
const LINHAS = [
  ag('ontem', '2027-01-01', '18:00', 'pendente'),
  ag('ontem-aguardando', '2027-01-01', '18:00', 'aguardando_confirmacao'),
  ag('hoje-acabou', '2027-01-02', '12:00', 'pendente'),
  ag('hoje-em-curso', '2027-01-02', '13:00', 'pendente'),
  ag('amanha', '2027-01-03', '10:00', 'aguardando_confirmacao'),
  ag('confirmado-ontem', '2027-01-01', '10:00', 'confirmado'),
];
const contar = (fuso) => countAppointmentsByStatusBucket(LINHAS, (i) => isAgendamentoHojePassado(i, fuso, AGORA));

describe('contador de pendentes da Agenda', () => {
  it('conta só os que ainda não terminaram; confirmados e o total ficam como são', () => {
    expect(contar(FUSO)).toMatchObject({ pendente: 2, confirmado: 1, all: 6 });
  });

  it('usa a hora da clínica, não a do aparelho', () => {
    expect(contar('America/Rio_Branco').pendente).toBe(3); // 10:30 no Acre: o das 12:00 ainda não acabou
  });

  it('o filtro continua mostrando os antigos', () => {
    expect(filterAppointmentsByStatusFilters(LINHAS, new Set(['pendente']))).toHaveLength(5);
  });
});
