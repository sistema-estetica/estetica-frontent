import { describe, expect, it } from 'vitest';
import { lastProcedureDateForCard, lastProcedureLabel, nomeDoProcedimentoDaVisita } from './patientLastProcedure.js';

const FUSO_SP = 'America/Sao_Paulo';

// Ontem (06/12) teve procedimento; hoje (07/12) só consulta sem procedimento.
const procOntem = { id: 'p1', nome: 'Toxina botulínica', horaFim: '2026-12-06T15:00:00Z', statusNome: 'finalizado' };

describe('última visita · nome do procedimento é da MESMA visita da data', () => {
  it('consulta de hoje sem procedimento: data de hoje e "Consulta", nunca o nome de outra visita', () => {
    const paciente = { ultimaVinda: '2026-12-07T14:00:00Z', procedures: [procOntem] };
    expect(lastProcedureDateForCard(paciente, FUSO_SP)).toBe('07/12/2026');
    expect(lastProcedureLabel(paciente, FUSO_SP)).toBe('Consulta');
  });

  it('sem nenhuma visita: "—"', () => {
    expect(lastProcedureLabel({ ultimaVinda: null, procedures: [] }, FUSO_SP)).toBe('—');
  });

  it('procedimento no mesmo dia da última visita: mostra o nome', () => {
    const paciente = { ultimaVinda: '2026-12-06T15:00:00Z', procedures: [procOntem] };
    expect(lastProcedureDateForCard(paciente, FUSO_SP)).toBe('06/12/2026');
    expect(lastProcedureLabel(paciente, FUSO_SP)).toBe('Toxina botulínica');
  });

  it('sem ultimaVinda: usa o procedimento mais recente para data e nome', () => {
    const paciente = { ultimaVinda: null, procedures: [procOntem] };
    expect(lastProcedureLabel(paciente, FUSO_SP)).toBe('Toxina botulínica');
  });

  it('procedimento cancelado no dia não vira nome da visita', () => {
    const cancelado = { id: 'p2', nome: 'Preenchimento', horaFim: '2026-12-07T14:30:00Z', statusNome: 'cancelado' };
    expect(nomeDoProcedimentoDaVisita([procOntem, cancelado], '2026-12-07T14:00:00Z', FUSO_SP)).toBeNull();
  });

  it('dia é o da clínica, não o UTC (22h de SP = 01h UTC do dia seguinte)', () => {
    const proc = { nome: 'Bioestimulador', horaFim: '2026-12-07T01:00:00Z' }; // 06/12 22h em SP
    expect(nomeDoProcedimentoDaVisita([proc], '2026-12-06T20:00:00Z', FUSO_SP)).toBe('Bioestimulador');
  });
});
