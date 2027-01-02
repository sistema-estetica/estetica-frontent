import { describe, expect, it } from 'vitest';
import { contarAgendamentosFuturosVinculados, mensagemAgendamentosCancelados } from './planoAgendamentosFuturos.js';

const FUSO = 'America/Sao_Paulo';
const HOJE = '2026-12-20';

describe('contarAgendamentosFuturosVinculados', () => {
  it('retorna 0 quando plano está vazio ou sem itens', () => {
    expect(contarAgendamentosFuturosVinculados(null, HOJE, FUSO)).toBe(0);
    expect(contarAgendamentosFuturosVinculados({}, HOJE, FUSO)).toBe(0);
    expect(contarAgendamentosFuturosVinculados({ itens: [] }, HOJE, FUSO)).toBe(0);
  });

  it('nunca conta item.dataPlanejada isolada sem sessão', () => {
    const plano = {
      itens: [
        { id: 'i1', statusItem: 'pendente', dataPlanejada: '2026-12-25' },
        { id: 'i2', statusItem: 'agendado', dataPlanejada: '2026-12-26', sessoes: [] },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, HOJE, FUSO)).toBe(0);
  });

  it('ignora itens cancelados mesmo com sessão futura', () => {
    const plano = {
      itens: [
        {
          id: 'i1',
          statusItem: 'cancelado',
          sessaoAtiva: { agendaId: 'ag-1', statusCodigo: 'agendado', dataAgendamento: '2026-12-25' },
        },
        {
          id: 'i2',
          statusItemNome: 'Cancelado',
          sessoes: [{ id: 's-2', status: 'agendado', dataAgendamento: '2026-12-26' }],
        },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, HOJE, FUSO)).toBe(0);
  });

  it('deduplica sessão presente em sessaoAtiva e em item.sessoes por agendaId', () => {
    const plano = {
      itens: [
        {
          id: 'i1',
          statusItem: 'agendado',
          sessaoAtiva: {
            id: 's1',
            agendaId: 'ag-100',
            statusCodigo: 'agendado',
            dataAgendamento: '2026-12-20',
          },
          sessaoRetornoAtiva: {
            id: 's2',
            agendaId: 'ag-200',
            statusCodigo: 'confirmado',
            dataAgendamento: '2026-12-28',
          },
          sessoes: [
            {
              id: 's1-dup',
              agendaId: 'ag-100',
              statusCodigo: 'agendado',
              dataAgendamento: '2026-12-20',
            },
            {
              id: 's3',
              agendaId: 'ag-300',
              statusCodigo: 'agendado',
              dataAgendamento: '2027-01-05',
            },
          ],
        },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, HOJE, FUSO)).toBe(3);
  });

  it('exclui sessões realizadas, finalizadas, concluídas, canceladas, reagendadas e faltas (com normalização NFD)', () => {
    const plano = {
      itens: [
        {
          id: 'i1',
          statusItem: 'agendado',
          sessoes: [
            { id: '1', status: 'Realizado', dataAgendamento: '2026-12-22' },
            { id: '2', status: 'finalizado', dataAgendamento: '2026-12-22' },
            { id: '3', status: 'Concluído', dataAgendamento: '2026-12-22' },
            { id: '4', status: 'cancelado', dataAgendamento: '2026-12-22' },
            { id: '5', status: 'reagendado', dataAgendamento: '2026-12-22' },
            { id: '6', status: 'Não compareceu', dataAgendamento: '2026-12-22' },
            { id: '7', status: 'faltou', dataAgendamento: '2026-12-22' },
            { id: '8', status: 'falta', dataAgendamento: '2026-12-22' },
            { id: '9', status: 'agendado', dataAgendamento: '2026-12-22' },
          ],
        },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, HOJE, FUSO)).toBe(1);
  });

  it('converte instantes ISO com Z no fuso da clínica antes de comparar com hojeIso', () => {
    const plano = {
      itens: [
        {
          id: 'i1',
          statusItem: 'agendado',
          sessoes: [
            // 02:00Z = 23:00 do dia anterior (2026-12-19) em America/Sao_Paulo -> passado
            { id: 's-ontem', status: 'agendado', dataAgendamento: '2026-12-20T02:00:00Z' },
            // 04:00Z = 01:00 de hoje (2026-12-20) em America/Sao_Paulo -> conta
            { id: 's-hoje', status: 'agendado', dataAgendamento: '2026-12-20T04:00:00Z' },
            // Calendário puro passado -> ignorado
            { id: 's-cal-ontem', status: 'agendado', dataAgendamento: '2026-12-19' },
            // Calendário puro sem hora no futuro -> conta
            { id: 's-cal-futuro', status: 'agendado', dataAgendamento: '2026-12-21T14:30:00' },
          ],
        },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, HOJE, FUSO)).toBe(2);
  });

  it('deduplica sessões sem agendaId nem id pela chave composta', () => {
    const plano = {
      itens: [
        {
          id: 'i1',
          statusItem: 'agendado',
          sessaoAtiva: {
            status: 'agendado',
            tipoProcedimentoCodigo: 'sessao',
            dataAgendamento: '2026-12-25',
            horaInicio: '10:00:00',
          },
          sessoes: [
            {
              status: 'agendado',
              tipoProcedimentoCodigo: 'sessao',
              dataAgendamento: '2026-12-25',
              horaInicio: '10:00',
            },
          ],
        },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, HOJE, FUSO)).toBe(1);
  });

  it('conta sessões com data válida quando hojeIso não é informado', () => {
    const plano = {
      itens: [
        {
          id: 'i1',
          statusItem: 'agendado',
          sessoes: [
            { id: 's1', status: 'agendado', dataAgendamento: '2025-01-01' },
            { id: 's2', status: 'agendado', dataAgendamento: '' },
          ],
        },
      ],
    };
    expect(contarAgendamentosFuturosVinculados(plano, '', FUSO)).toBe(1);
  });
});

describe('mensagemAgendamentosCancelados', () => {
  it('diz quantos saíram e quantos ficaram', () => {
    expect(mensagemAgendamentosCancelados({ cancelaveis: 1 })).toBe('Plano cancelado. 1 agendamento cancelado.');
    expect(mensagemAgendamentosCancelados({ cancelaveis: 3, compartilhados: 1 })).toBe(
      'Plano cancelado. 3 agendamentos cancelados. 1 continua na Agenda: na mesma sessão de procedimentos fora do plano.',
    );
    expect(mensagemAgendamentosCancelados({ cancelaveis: 0, emAtendimento: 2 })).toBe(
      'Plano cancelado. Nenhum agendamento foi cancelado. 2 continuam na Agenda: em atendimento.',
    );
  });
});
