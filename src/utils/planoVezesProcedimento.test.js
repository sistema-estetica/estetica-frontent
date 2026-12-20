import { describe, it, expect } from 'vitest';
import {
  ehPfElegivelParaContagem,
  calcularNumeroVezDoItem,
} from './planoVezesProcedimento.js';

describe('ehPfElegivelParaContagem', () => {
  it('rejeita valores nulos ou não objetos', () => {
    expect(ehPfElegivelParaContagem(null)).toBe(false);
    expect(ehPfElegivelParaContagem(undefined)).toBe(false);
    expect(ehPfElegivelParaContagem('pf-1')).toBe(false);
  });

  it('exclui retornos e retoques', () => {
    expect(ehPfElegivelParaContagem({ id: '1', isRetoque: true, statusNome: 'Finalizado' })).toBe(false);
    expect(ehPfElegivelParaContagem({ id: '2', procedimentoFeitoOrigemId: 'pf-0', statusNome: 'Finalizado' })).toBe(false);
    expect(ehPfElegivelParaContagem({ id: '3', tipoProcedimentoCodigo: 'RETORNO', statusNome: 'Finalizado' })).toBe(false);
  });

  it.each([
    'Cancelado',
    'Excluído',
    'excluido',
    'Reagendado',
    'Não compareceu',
    'nao-compareceu',
    'Faltou',
    'Falta',
    'Agendado',
  ])('exclui status %s (com normalização NFD/espaços/hífens)', (statusNome) => {
    expect(ehPfElegivelParaContagem({ id: '1', statusNome })).toBe(false);
  });

  it.each([
    'Finalizado',
    'Realizado',
    'Concluído',
    'Em andamento',
    'em-andamento',
    '',
    undefined,
  ])('mantém status elegível ou legado vazio: %s', (statusNome) => {
    expect(ehPfElegivelParaContagem({ id: '1', statusNome })).toBe(true);
  });

  it('usa statusCodigo/status/statusNome sem perder fallback em string vazia', () => {
    expect(ehPfElegivelParaContagem({ id: '1', statusCodigo: '', statusNome: 'Cancelado' })).toBe(false);
    expect(ehPfElegivelParaContagem({ id: '2', statusCodigo: 'cancelado', statusNome: 'Finalizado' })).toBe(false);
    expect(ehPfElegivelParaContagem({ id: '3', status: 'realizado' })).toBe(true);
  });
});

describe('calcularNumeroVezDoItem', () => {
  it('retorna null para card de retorno', () => {
    const item = { id: 'it-1_retorno', isRetorno: true, catalogoProcedimentoSaudeId: 'cat-bio' };
    expect(calcularNumeroVezDoItem(item, [{ id: 'pf-1', catalogoProcedimentoSaudeId: 'cat-bio' }])).toBeNull();
    expect(calcularNumeroVezDoItem({ id: 'it-2', tipoProcedimentoCodigo: 'retorno' }, [])).toBeNull();
    expect(calcularNumeroVezDoItem({ id: 'it-3', tipo: 'RETORNO' }, [])).toBeNull();
  });

  it('Biópsia de Pele realizada pela 1ª vez retorna 1 (não 2)', () => {
    const item = {
      id: 'it-bio',
      catalogoProcedimentoSaudeId: 'cat-bio',
      catalogoNome: 'Biópsia de Pele',
      statusItem: 'finalizado',
      procedimentoFeitoId: 'pf-bio-1',
    };
    const pfs = [
      {
        id: 'pf-bio-1',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Finalizado',
        horaFim: '2026-12-20T17:52:00Z',
      },
    ];
    expect(calcularNumeroVezDoItem(item, pfs)).toBe(1);
  });

  it('2 execuções ordenadas por data retornam 1 e 2 corretamente', () => {
    const pfs = [
      {
        id: 'pf-2',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Realizado',
        horaFim: '2026-12-20T17:52:00Z',
      },
      {
        id: 'pf-1',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Finalizado',
        horaFim: '2026-10-05T13:00:00Z',
      },
    ];
    const item1 = {
      id: 'it-1',
      catalogoProcedimentoSaudeId: 'cat-bio',
      statusItem: 'finalizado',
      procedimentoFeitoId: 'pf-1',
    };
    const item2 = {
      id: 'it-2',
      catalogoProcedimentoSaudeId: 'cat-bio',
      statusItem: 'realizado',
      sessaoRealizada: { procedimentoFeitoId: 'pf-2' },
    };
    expect(calcularNumeroVezDoItem(item1, pfs)).toBe(1);
    expect(calcularNumeroVezDoItem(item2, pfs)).toBe(2);
  });

  it('baixa manual sem procedimentoFeitoId nunca soma +1 em item já realizado', () => {
    const pfs = [
      {
        id: 'pf-1',
        catalogoProcedimentoSaudeId: 'cat-bio',
        statusNome: 'Finalizado',
        horaFim: '2026-12-20T17:52:00Z',
      },
    ];
    const itemSemVinculo = {
      id: 'it-manual',
      catalogoProcedimentoSaudeId: 'cat-bio',
      statusItem: 'realizado',
    };
    expect(calcularNumeroVezDoItem(itemSemVinculo, pfs)).toBe(1);
    expect(calcularNumeroVezDoItem(itemSemVinculo, [])).toBe(1);
  });

  it('ignora retornos, cancelados, agendados e duplicatas por id', () => {
    const pfs = [
      { id: 'pf-1', catalogoProcedimentoSaudeId: 'cat-bio', statusNome: 'Finalizado', dataRealizacao: '2026-10-01' },
      { id: 'pf-1', catalogoProcedimentoSaudeId: 'cat-bio', statusNome: 'Finalizado', dataRealizacao: '2026-10-01' },
      { id: 'pf-ret', catalogoProcedimentoSaudeId: 'cat-bio', isRetoque: true, statusNome: 'Finalizado', dataRealizacao: '2026-10-15' },
      { id: 'pf-orig', catalogoProcedimentoSaudeId: 'cat-bio', procedimentoFeitoOrigemId: 'pf-1', statusNome: 'Finalizado' },
      { id: 'pf-canc', catalogoProcedimentoSaudeId: 'cat-bio', statusNome: 'Cancelado' },
      { id: 'pf-ag', catalogoProcedimentoSaudeId: 'cat-bio', statusNome: 'Agendado' },
    ];
    const itemPendente = {
      id: 'it-novo',
      catalogoProcedimentoSaudeId: 'cat-bio',
      statusItem: 'pendente',
    };
    expect(calcularNumeroVezDoItem(itemPendente, pfs)).toBe(2);
  });

  it('compara estritamente por catálogo quando ambos têm ID e não usa pf.id como catálogo', () => {
    const pfs = [
      {
        id: 'cat-bio',
        catalogoProcedimentoSaudeId: 'cat-outro',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Finalizado',
      },
    ];
    const item = {
      id: 'it-bio',
      catalogoProcedimentoSaudeId: 'cat-bio',
      catalogoNome: 'Biópsia de Pele',
      statusItem: 'pendente',
    };
    expect(calcularNumeroVezDoItem(item, pfs)).toBe(1);
  });

  it('faz fallback por nome normalizado quando falta catálogo em um dos lados', () => {
    const pfs = [
      { id: 'pf-legado', nomeProcedimento: 'biopsia de pele', statusNome: '' },
    ];
    const item = {
      id: 'it-bio',
      catalogoProcedimentoSaudeId: 'cat-bio',
      catalogoNome: 'Biópsia de Pele',
      statusItem: 'pendente',
    };
    expect(calcularNumeroVezDoItem(item, pfs)).toBe(2);
  });

  it('não colapsa registros legados sem id e coloca registros sem data no fim', () => {
    const pfs = [
      { catalogoProcedimentoSaudeId: 'cat-x', statusNome: 'Finalizado' }, // sem data, idx 0
      { id: 'pf-datado', catalogoProcedimentoSaudeId: 'cat-x', statusNome: 'Finalizado', dataRealizacao: '2026-09-01' },
      { catalogoProcedimentoSaudeId: 'cat-x', statusNome: 'Finalizado' }, // sem data, idx 2
    ];
    const itemDatado = {
      id: 'it-1',
      catalogoProcedimentoSaudeId: 'cat-x',
      statusItem: 'finalizado',
      procedimentoFeitoId: 'pf-datado',
    };
    const itemPendente = {
      id: 'it-2',
      catalogoProcedimentoSaudeId: 'cat-x',
      statusItem: 'pendente',
    };
    expect(calcularNumeroVezDoItem(itemDatado, pfs)).toBe(1);
    expect(calcularNumeroVezDoItem(itemPendente, pfs)).toBe(4);
  });

  it('Em andamento de outro atendimento conta, mas Em andamento do próprio item não autocomputa', () => {
    const pfs = [
      {
        id: 'pf-1',
        catalogoProcedimentoSaudeId: 'cat-tox',
        statusNome: 'Finalizado',
        horaFim: '2026-10-10T14:00:00Z',
      },
      {
        id: 'pf-2',
        catalogoProcedimentoSaudeId: 'cat-tox',
        statusNome: 'Em andamento',
        horaInicio: '2026-11-19T14:00:00Z',
        planejamentoItemId: 'it-tox-2',
        agendaId: 'ag-2',
      },
    ];
    const itemMesmoPf = {
      id: 'it-tox-2',
      catalogoProcedimentoSaudeId: 'cat-tox',
      statusItem: 'agendado',
      sessaoAtiva: { agendaId: 'ag-2' },
    };
    const itemOutroAtendimento = {
      id: 'it-tox-3',
      catalogoProcedimentoSaudeId: 'cat-tox',
      statusItem: 'pendente',
    };
    expect(calcularNumeroVezDoItem(itemMesmoPf, pfs)).toBe(2);
    expect(calcularNumeroVezDoItem(itemOutroAtendimento, pfs)).toBe(3);
  });

  it('remove sufixo _retorno ao casar planejamentoItemId', () => {
    const pfs = [
      {
        id: 'pf-1',
        catalogoProcedimentoSaudeId: 'cat-bio',
        statusNome: 'Em andamento',
        planejamentoItemId: 'it-bio-1_retorno',
      },
    ];
    const item = {
      id: 'it-bio-1',
      catalogoProcedimentoSaudeId: 'cat-bio',
      statusItem: 'pendente',
    };
    expect(calcularNumeroVezDoItem(item, pfs)).toBe(1);
  });
});
