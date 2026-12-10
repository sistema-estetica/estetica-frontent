import { describe, expect, it } from 'vitest';
import {
  indexarAvaliacoesPorChave,
  resolverAvaliacaoPorChave,
  resolverFotosEPlanos,
} from './planoGaleriaResolver.js';

describe('planoGaleriaResolver — descrição da avaliação (queixa, expectativas, observacoesAvaliacao)', () => {
  it('resolve avaliação priorizando atendimentoId e usando agendaId como fallback', () => {
    const indice = indexarAvaliacoesPorChave([
      {
        id: 'at-1',
        agendaId: 'ag-1',
        queixa: '  Linhas na testa  ',
        expectativas: '   ',
        observacoesAvaliacao: 'Pele sensível',
      },
      {
        id: 'at-2',
        agendaId: 'ag-2',
        queixa: '   ',
        expectativas: '\n\t',
        observacoesAvaliacao: null,
      },
      {
        id: 'at-3',
        agendaId: 'ag-3',
        queixa: null,
        expectativas: 'Resultado natural',
        observacoesAvaliacao: '',
      },
    ]);

    const porAtendimento = resolverAvaliacaoPorChave(indice, { atendimentoId: 'at-1', agendaId: 'ag-3' });
    expect(porAtendimento).toMatchObject({
      id: 'at-1',
      queixa: 'Linhas na testa',
      expectativas: null,
      observacoesAvaliacao: 'Pele sensível',
    });

    const porAgendaFallback = resolverAvaliacaoPorChave(indice, { atendimentoId: 'at-desconhecido', agendaId: 'ag-3' });
    expect(porAgendaFallback).toMatchObject({
      id: 'at-3',
      queixa: null,
      expectativas: 'Resultado natural',
      observacoesAvaliacao: null,
    });

    expect(resolverAvaliacaoPorChave(indice, { atendimentoId: 'at-2', agendaId: 'ag-2' })).toBeNull();
  });

  it('anexa queixa, expectativas e observacoesAvaliacao nos atendimentos avulsos por atendimentoId e fallback agendaId', () => {
    const procedimentosFeitos = [
      {
        id: 'pf-1',
        atendimentoId: 'at-10',
        agendaId: 'ag-10',
        procedimentoNome: 'Toxina Botulínica',
        criadoEm: '2026-05-10T14:00:00Z',
        statusNome: 'FINALIZADO',
      },
      {
        id: 'pf-2',
        atendimentoId: null,
        agendaId: 'ag-20',
        procedimentoNome: 'Bioestimulador',
        criadoEm: '2026-05-11T15:00:00Z',
        statusNome: 'FINALIZADO',
      },
    ];

    const avaliacoes = [
      {
        id: 'at-10',
        agendaId: 'ag-999',
        queixa: 'Rugas dinâmicas',
        expectativas: 'Suavizar expressão',
        observacoesAvaliacao: 'Sem contraindicações',
      },
      {
        id: 'at-20',
        agendaId: 'ag-20',
        queixa: 'Flacidez facial',
        expectativas: 'Firmeza gradual',
        observacoesAvaliacao: null,
      },
    ];

    const { atendimentosAvulsos } = resolverFotosEPlanos([], [], procedimentosFeitos, 'America/Sao_Paulo', avaliacoes);

    const avulso1 = atendimentosAvulsos.find((a) => a.atendimentoId === 'at-10');
    expect(avulso1).toBeDefined();
    expect(avulso1.queixa).toBe('Rugas dinâmicas');
    expect(avulso1.expectativas).toBe('Suavizar expressão');
    expect(avulso1.observacoesAvaliacao).toBe('Sem contraindicações');

    const avulso2 = atendimentosAvulsos.find((a) => a.agendaId === 'ag-20');
    expect(avulso2).toBeDefined();
    expect(avulso2.queixa).toBe('Flacidez facial');
    expect(avulso2.expectativas).toBe('Firmeza gradual');
    expect(avulso2.observacoesAvaliacao).toBeNull();
  });

  it('cria card avulso para avaliação só-texto sem foto/procedimento e não duplica avaliação já vinculada a plano', () => {
    const planos = [
      {
        id: 'plano-1',
        itens: [
          {
            id: 'item-1',
            sessaoRealizada: { atendimentoId: 'at-plano', agendaId: 'ag-plano' },
          },
        ],
      },
    ];

    const avaliacoes = [
      {
        id: 'at-so-texto',
        agendaId: 'ag-so-texto',
        dataAtendimento: '2026-06-15T14:30:00Z',
        profissionalNome: 'Dra. Carla',
        queixa: 'Manchas solares',
        expectativas: 'Uniformizar tom',
        observacoesAvaliacao: 'Indicado peeling leve',
      },
      {
        id: 'at-plano',
        agendaId: 'ag-plano',
        dataAtendimento: '2026-06-10T10:00:00Z',
        profissionalNome: 'Dra. Carla',
        queixa: 'Queixa do plano',
        expectativas: null,
        observacoesAvaliacao: null,
      },
    ];

    const { atendimentosAvulsos } = resolverFotosEPlanos(planos, [], [], 'America/Sao_Paulo', avaliacoes);

    expect(atendimentosAvulsos).toHaveLength(1);
    expect(atendimentosAvulsos[0]).toMatchObject({
      atendimentoId: 'at-so-texto',
      agendaId: 'ag-so-texto',
      nomeProcedimento: 'Avaliação Clínica',
      profissionalNome: 'Dra. Carla',
      isAvaliacao: true,
      fotos: [],
      queixa: 'Manchas solares',
      expectativas: 'Uniformizar tom',
      observacoesAvaliacao: 'Indicado peeling leve',
      dataISO: '2026-06-15',
      horaInicio: '11:30',
    });
  });
});
