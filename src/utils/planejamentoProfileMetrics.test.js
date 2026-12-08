import { describe, expect, it } from 'vitest';
import { calcSessoesPlano } from './planejamentoProfileMetrics.js';

describe('calcSessoesPlano', () => {
  it('conta feitas / total ignorando cancelados', () => {
    const { feitas, total } = calcSessoesPlano([
      { statusItem: 'finalizado' },
      { statusItem: 'finalizado' },
      { statusItem: null },
      { statusItem: 'cancelado' },
      { statusItem: 'agendado' },
    ]);
    expect(feitas).toBe(2);
    expect(total).toBe(4);
  });

  it('lista vazia zera', () => {
    expect(calcSessoesPlano([])).toEqual({ feitas: 0, total: 0 });
    expect(calcSessoesPlano(null)).toEqual({ feitas: 0, total: 0 });
  });
});

describe('calcSessoesPlano · retornos contam como sessões', () => {
  const ret = (statusCodigo, agendaId) => ({ agendaId, statusCodigo, tipoProcedimentoCodigo: 'retorno' });
  const proc = (statusCodigo, agendaId) => ({ agendaId, statusCodigo, tipoProcedimentoCodigo: 'procedimento' });

  it('retorno agendado entra no total; realizado entra também em feitas', () => {
    const { feitas, total } = calcSessoesPlano([
      { statusItem: 'finalizado', sessoes: [proc('realizado', 'a1'), ret('realizado', 'r1')] },
      { statusItem: 'finalizado', sessoes: [proc('realizado', 'a2'), ret('confirmado', 'r2')] },
      { statusItem: 'agendado', sessoes: [proc('pendente', 'a3')] },
    ]);
    expect(total).toBe(5);
    expect(feitas).toBe(3);
  });

  it('retorno cancelado, reagendado ou com falta não conta; retorno de item cancelado também não', () => {
    const { feitas, total } = calcSessoesPlano([
      {
        statusItem: 'finalizado',
        sessoes: [ret('cancelado', 'r1'), ret('reagendado', 'r2'), ret('falta', 'r3'), ret('pendente', 'r4')],
      },
      { statusItem: 'cancelado', sessoes: [ret('realizado', 'r5')] },
    ]);
    expect(total).toBe(2);
    expect(feitas).toBe(1);
  });
});
