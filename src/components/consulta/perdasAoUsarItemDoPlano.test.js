import { describe, expect, it, vi } from 'vitest';
import {
  idDoItemDoPlano,
  mapasDosItensDaConsulta,
  perdasAoUsarItemDoPlano,
  textoDaPerda,
  textoDoQueFica,
} from './perdasAoUsarItemDoPlano.js';

vi.mock('../../services/api', () => ({ atendimentosApi: { buscarMapa: vi.fn() } }));

const PLANO_ITEM = 'pi-botox';
const item = (id, ordem, extras = {}) => ({
  id,
  ordem,
  agendaId: null,
  catalogoProcedimentoSaudeId: `cat-${id}`,
  procedimentoNome: `Procedimento ${id}`,
  planejamentoItemId: null,
  nomeLivre: null,
  observacaoExecucao: null,
  orientacoes: null,
  ...extras,
});
const linha = (itemId, nome, extras = {}) => ({
  itemId,
  nomeProcedimento: nome,
  catalogoProcedimentoSaudeId: `cat-${itemId}`,
  observacoesExecucao: '',
  ...extras,
});

describe('perdasAoUsarItemDoPlano', () => {
  it('consulta vazia: nada a apagar', () => {
    expect(perdasAoUsarItemDoPlano({ procedimentosSessao: [], consulta: null, planejamentoItemId: PLANO_ITEM })).toBeNull();
    expect(
      perdasAoUsarItemDoPlano({ procedimentosSessao: null, consulta: { itens: [], fotos: [] }, planejamentoItemId: PLANO_ITEM }),
    ).toBeNull();
  });

  it('procedimento com descrição antiga gravada no item: entra na lista com mapa, descrição e as fotos que ficam', () => {
    const consulta = {
      itens: [item('i-1', 1)],
      fotos: [
        { id: 'f-1', atendimentoItemId: 'i-1', tipoFotoCodigo: 'ANTES' },
        { id: 'f-2', atendimentoItemId: 'i-1', tipoFotoCodigo: 'POS_IMEDIATO' },
        { id: 'f-3', atendimentoItemId: 'i-1', tipoFotoCodigo: 'MAPA' },
        { id: 'f-4', atendimentoItemId: null, tipoFotoCodigo: 'AVALIACAO' },
      ],
    };
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [linha('i-1', 'Preenchimento labial', { observacoesExecucao: '1 ml no lábio superior' })],
      consulta,
      planejamentoItemId: PLANO_ITEM,
      mapaPorItem: new Map([['i-1', true]]),
    });
    expect(perdas).toEqual({
      linhas: [
        { chave: 'linha-0', nome: 'Preenchimento labial', mesmoItemDoPlano: false, temMapa: true, temDescricao: true },
      ],
      fotos: 2,
      descricaoFica: false,
    });
  });

  it('descrição digitada na consulta não é do item: não entra na lista e a pergunta diz que ela continua', () => {
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [linha('i-1', 'LED Terapia Facial')],
      consulta: {
        observacaoExecucao: 'Aplicação sem intercorrências',
        itens: [item('i-1', 1)],
        fotos: [{ id: 'f-1', atendimentoItemId: 'i-1', tipoFotoCodigo: 'ANTES' }],
      },
      planejamentoItemId: PLANO_ITEM,
      mapaPorItem: new Map([['i-1', true]]),
      descricaoDaConsulta: 'Aplicação sem intercorrências',
    });
    expect(perdas.linhas.map(textoDaPerda)).toEqual(['LED Terapia Facial, com mapa de aplicação']);
    expect(perdas.descricaoFica).toBe(true);
    expect(textoDoQueFica(perdas)).toBe('A descrição e a foto já tirada continuam na consulta.');
  });

  it('descrição só com espaços não conta; só a descrição da consulta não pede confirmação', () => {
    const base = {
      procedimentosSessao: [linha('i-1', 'Limpeza de pele')],
      consulta: { itens: [item('i-1', 1)], fotos: [] },
      planejamentoItemId: PLANO_ITEM,
    };
    expect(perdasAoUsarItemDoPlano({ ...base, descricaoDaConsulta: '   ' }).descricaoFica).toBe(false);
    expect(
      perdasAoUsarItemDoPlano({
        procedimentosSessao: [],
        consulta: { itens: [], fotos: [] },
        planejamentoItemId: PLANO_ITEM,
        descricaoDaConsulta: 'texto',
      }),
    ).toBeNull();
  });

  it('procedimento sem mapa nem descrição também sai e é listado só pelo nome', () => {
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [linha('i-1', 'Limpeza de pele')],
      consulta: { itens: [item('i-1', 1)], fotos: [] },
      planejamentoItemId: PLANO_ITEM,
      mapaPorItem: new Map([['i-1', false]]),
    });
    expect(perdas.linhas.map(textoDaPerda)).toEqual(['Limpeza de pele']);
    expect(perdas.fotos).toBe(0);
  });

  it('linha ainda sem item no servidor (acabou de ser adicionada) entra pelo que a tela mostra', () => {
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [{ nomeProcedimento: 'Peeling', catalogoProcedimentoSaudeId: 'cat-x' }],
      consulta: null,
      planejamentoItemId: PLANO_ITEM,
    });
    expect(perdas.linhas).toHaveLength(1);
    expect(perdas.linhas[0]).toMatchObject({ nome: 'Peeling', temMapa: false, temDescricao: false });
  });

  it('marcador da agenda sem catálogo ("Consulta") e linha vazia não pedem confirmação', () => {
    const consulta = { itens: [item('i-1', 1, { agendaId: 'ag-1', catalogoProcedimentoSaudeId: null, procedimentoNome: null })], fotos: [] };
    const sessao = [
      { itemId: 'i-1', agendaId: 'ag-1', nomeProcedimento: 'Consulta', nomeSoDeTela: true, tipoAgendaCodigo: 'CONSULTA' },
      { nomeProcedimento: '', catalogoProcedimentoSaudeId: null },
    ];
    expect(
      perdasAoUsarItemDoPlano({
        procedimentosSessao: sessao,
        consulta,
        planejamentoItemId: PLANO_ITEM,
        mapaPorItem: new Map([['i-1', false]]),
      }),
    ).toBeNull();
  });

  it('marcador da agenda com descrição escrita entra na lista', () => {
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [
        { itemId: 'i-1', agendaId: 'ag-1', nomeProcedimento: 'Consulta', nomeSoDeTela: true, observacoesExecucao: 'queixa de dor' },
      ],
      consulta: { itens: [item('i-1', 1, { agendaId: 'ag-1', catalogoProcedimentoSaudeId: null, procedimentoNome: null })], fotos: [] },
      planejamentoItemId: PLANO_ITEM,
    });
    expect(perdas.linhas.map(textoDaPerda)).toEqual(['Consulta, com descrição']);
  });

  it('o próprio item do plano já na consulta e vazio: segue direto', () => {
    expect(
      perdasAoUsarItemDoPlano({
        procedimentosSessao: [linha('i-1', 'Toxina botulínica', { planejamentoItemId: PLANO_ITEM })],
        consulta: { itens: [item('i-1', 1, { planejamentoItemId: PLANO_ITEM })], fotos: [{ id: 'f-1', atendimentoItemId: 'i-1', tipoFotoCodigo: 'ANTES' }] },
        planejamentoItemId: PLANO_ITEM,
        mapaPorItem: new Map([['i-1', false]]),
      }),
    ).toBeNull();
  });

  it('o próprio item do plano com mapa feito: pergunta, porque a troca recria o item vazio', () => {
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [linha('i-1', 'Toxina botulínica', { planejamentoItemId: PLANO_ITEM })],
      consulta: { itens: [item('i-1', 1, { planejamentoItemId: PLANO_ITEM })], fotos: [] },
      planejamentoItemId: PLANO_ITEM,
      mapaPorItem: new Map([['i-1', true]]),
    });
    expect(perdas.linhas.map(textoDaPerda)).toEqual(['Mapa de aplicação de Toxina botulínica']);
  });

  it('o próprio item do plano sem saber do mapa (busca falhou) e sem descrição: segue como hoje', () => {
    expect(
      perdasAoUsarItemDoPlano({
        procedimentosSessao: [linha('i-1', 'Toxina botulínica', { planejamentoItemId: PLANO_ITEM })],
        consulta: { itens: [item('i-1', 1, { planejamentoItemId: PLANO_ITEM })], fotos: [] },
        planejamentoItemId: PLANO_ITEM,
        mapaPorItem: new Map([['i-1', null]]),
      }),
    ).toBeNull();
  });

  it('item do servidor que a tela ainda não mostra também é listado', () => {
    const perdas = perdasAoUsarItemDoPlano({
      procedimentosSessao: [linha('i-1', 'Limpeza de pele')],
      consulta: {
        itens: [item('i-1', 1), item('i-2', 2, { agendaId: 'ag-9', procedimentoNome: 'Peeling', observacaoExecucao: 'ácido 10%' })],
        fotos: [],
      },
      planejamentoItemId: PLANO_ITEM,
    });
    expect(perdas.linhas.map(textoDaPerda)).toEqual(['Limpeza de pele', 'Peeling, com descrição']);
  });
});

describe('textoDaPerda', () => {
  it('monta a frase de cada caso', () => {
    const base = { nome: 'Botox', mesmoItemDoPlano: false, temMapa: false, temDescricao: false };
    expect(textoDaPerda(base)).toBe('Botox');
    expect(textoDaPerda({ ...base, temMapa: null })).toBe('Botox');
    expect(textoDaPerda({ ...base, temMapa: true })).toBe('Botox, com mapa de aplicação');
    expect(textoDaPerda({ ...base, temMapa: true, temDescricao: true })).toBe('Botox, com mapa de aplicação e descrição');
    expect(textoDaPerda({ ...base, mesmoItemDoPlano: true, temDescricao: true })).toBe('Descrição de Botox');
    expect(textoDaPerda({ ...base, mesmoItemDoPlano: true, temMapa: true, temDescricao: true })).toBe(
      'Mapa de aplicação e descrição de Botox',
    );
  });
});

describe('textoDoQueFica', () => {
  it('junta a descrição e as fotos numa frase só; sem nada, não há frase', () => {
    expect(textoDoQueFica(null)).toBeNull();
    expect(textoDoQueFica({ fotos: 0, descricaoFica: false })).toBeNull();
    expect(textoDoQueFica({ fotos: 1, descricaoFica: false })).toBe('A foto já tirada continua na consulta.');
    expect(textoDoQueFica({ fotos: 3, descricaoFica: false })).toBe('As 3 fotos já tiradas continuam na consulta.');
    expect(textoDoQueFica({ fotos: 0, descricaoFica: true })).toBe('A descrição já escrita continua na consulta.');
    expect(textoDoQueFica({ fotos: 1, descricaoFica: true })).toBe('A descrição e a foto já tirada continuam na consulta.');
    expect(textoDoQueFica({ fotos: 2, descricaoFica: true })).toBe(
      'A descrição e as 2 fotos já tiradas continuam na consulta.',
    );
  });
});

describe('idDoItemDoPlano', () => {
  it('tira o sufixo do retorno e aceita o item sem id', () => {
    expect(idDoItemDoPlano({ id: 'pi-1_retorno' })).toBe('pi-1');
    expect(idDoItemDoPlano({ planejamentoItemId: ' pi-2 ' })).toBe('pi-2');
    expect(idDoItemDoPlano({})).toBeNull();
    expect(idDoItemDoPlano(null)).toBeNull();
  });
});

describe('mapasDosItensDaConsulta', () => {
  it('true com marcações, false sem mapa (204) ou vazio, null quando a busca falha', async () => {
    const buscar = vi.fn(async (_consultaId, itemId) => {
      if (itemId === 'i-1') return { mapaId: 'm-1', marcacoes: [{ tipoGeometria: 'ponto' }] };
      if (itemId === 'i-2') return null;
      if (itemId === 'i-3') return { mapaId: 'm-3', marcacoes: [] };
      throw new Error('rede');
    });
    const mapa = await mapasDosItensDaConsulta({ id: 'c-1', itens: [{ id: 'i-1' }, { id: 'i-2' }, { id: 'i-3' }, { id: 'i-4' }] }, buscar);
    expect(Object.fromEntries(mapa)).toEqual({ 'i-1': true, 'i-2': false, 'i-3': false, 'i-4': null });
    expect(buscar).toHaveBeenCalledWith('c-1', 'i-1');
  });

  it('sem consulta ou sem itens não busca nada', async () => {
    const buscar = vi.fn();
    expect((await mapasDosItensDaConsulta(null, buscar)).size).toBe(0);
    expect((await mapasDosItensDaConsulta({ id: 'c-1', itens: [] }, buscar)).size).toBe(0);
    expect(buscar).not.toHaveBeenCalled();
  });
});
