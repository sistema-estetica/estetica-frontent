import { describe, expect, it } from 'vitest';
import {
  buildMonthHeatmap,
  buildNeutralMonthHeatmap,
} from './agendaDisponibilidadeBuilder.js';

const CLINICA_SEG_SEX = [1, 2, 3, 4, 5].map((diaSemana) => ({
  diaSemana,
  horaInicio: '08:00',
  horaFim: '18:00',
  ativo: true,
}));

const FERIADOS_DEZ = {
  '2026-12-25': { id: 'f-1', data: '2026-12-25', nome: 'Natal QA' },
};

describe('agendaDisponibilidadeBuilder — feriadosPorIso', () => {
  it('buildMonthHeatmap marca feriado sem bloquear agendamento (mantém fechado original e clickable)', () => {
    const heatmap = buildMonthHeatmap({
      monthDate: new Date(2026, 11, 1), // Dez 2026
      disponibilidade: CLINICA_SEG_SEX,
      clinicaHorarios: CLINICA_SEG_SEX,
      dtos: [],
      todayIso: '2026-12-01',
      selectedIso: '2026-12-25',
      duracaoPretendida: 30,
      feriadosPorIso: FERIADOS_DEZ,
    });

    const natal = heatmap.cells.find((c) => c.iso === '2026-12-25');
    expect(natal).toBeDefined();
    expect(natal.feriado).toBe(true);
    expect(natal.feriadoNome).toBe('Natal QA');
    expect(natal.fechado).toBe(false);
    expect(natal.clickable).toBe(true);
    expect(natal.isSelected).toBe(true);

    const diaComum = heatmap.cells.find((c) => c.iso === '2026-12-24');
    expect(diaComum.feriado).toBe(false);
    expect(diaComum.feriadoNome).toBeNull();
  });

  it('buildMonthHeatmap preserva fechado=true quando feriado cai em dia sem expediente', () => {
    const heatmap = buildMonthHeatmap({
      monthDate: new Date(2026, 11, 1),
      disponibilidade: CLINICA_SEG_SEX,
      dtos: [],
      todayIso: '2026-12-01',
      feriadosPorIso: {
        '2026-12-27': { id: 'f-dom', data: '2026-12-27', nome: 'Domingo Especial' },
      },
    });

    const domingo = heatmap.cells.find((c) => c.iso === '2026-12-27');
    expect(domingo.feriado).toBe(true);
    expect(domingo.feriadoNome).toBe('Domingo Especial');
    expect(domingo.fechado).toBe(true);
    expect(domingo.clickable).toBe(false);
  });

  it('buildNeutralMonthHeatmap marca feriado mantendo fechado=false e clickable=true', () => {
    const heatmap = buildNeutralMonthHeatmap({
      monthDate: new Date(2026, 11, 1),
      todayIso: '2026-12-01',
      selectedIso: '2026-12-25',
      feriadosPorIso: FERIADOS_DEZ,
    });

    const natal = heatmap.cells.find((c) => c.iso === '2026-12-25');
    expect(natal.feriado).toBe(true);
    expect(natal.feriadoNome).toBe('Natal QA');
    expect(natal.fechado).toBe(false);
    expect(natal.clickable).toBe(true);
  });
});
