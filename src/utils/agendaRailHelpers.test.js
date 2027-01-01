import { describe, expect, it } from 'vitest';
import { getHeroIndicator } from './agendaRailHelpers.js';

describe('getHeroIndicator', () => {
  it('retorna "Dia livre" quando não há agendamentos', () => {
    expect(getHeroIndicator([])).toBe('Dia livre');
    expect(getHeroIndicator(null)).toBe('Dia livre');
    expect(getHeroIndicator(undefined)).toBe('Dia livre');
  });

  it('retorna "Dia livre" quando só há cancelados, no-show ou reagendados', () => {
    expect(
      getHeroIndicator([
        { id: '1', status: 'cancelado', duracaoMin: 30 },
        { id: '2', status: 'cancelado', cancelamentoMotivo: 'nao_compareceu', duracaoMin: 45 },
        { id: '3', status: 'reagendado', duracaoMin: 60 },
        { id: '4', tipo: 'bloqueio', status: 'cancelado', duracaoMin: 30 },
      ])
    ).toBe('Dia livre');
  });

  it('retorna "Concluído" quando só há atendimentos realizados (mesmo com cancelados)', () => {
    expect(
      getHeroIndicator([
        { id: '1', status: 'realizado', duracaoMin: 30 },
        { id: '2', status: 'realizado', duracaoMin: 45 },
      ])
    ).toBe('Concluído');

    expect(
      getHeroIndicator([
        { id: '1', status: 'realizado', duracaoMin: 30 },
        { id: '2', status: 'cancelado', duracaoMin: 30 },
      ])
    ).toBe('Concluído');
  });

  it('retorna horas/minutos previstos quando há ativos junto com realizados', () => {
    expect(
      getHeroIndicator([
        { id: '1', status: 'realizado', duracaoMin: 45 },
        { id: '2', status: 'confirmado', duracaoMin: 60 },
      ])
    ).toBe('1h prev.');

    expect(
      getHeroIndicator([
        { id: '1', status: 'realizado', duracaoMin: 30 },
        { id: '2', status: 'pendente', duracaoMin: 45 },
      ])
    ).toBe('45min prev.');

    expect(
      getHeroIndicator([
        { id: '1', status: 'realizado', duracaoMin: 30 },
        { id: '2', status: 'confirmado', duracaoMin: 90 },
      ])
    ).toBe('1,5h prev.');
  });
});
