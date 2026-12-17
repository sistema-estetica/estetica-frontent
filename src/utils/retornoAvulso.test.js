import { describe, it, expect, vi } from 'vitest';
import { ehRetornoItemAvulso, resolverPlanejamentoItemIdRetorno } from './retornoAvulso.js';
import { opcoesParaEntrar } from '../components/consulta/consultaServidor.js';

describe('retornoAvulso — isolamento entre Retorno Avulso e Plano ativo', () => {
  it('identifica item explicitamente avulso (aba Sem Plano) e bloqueia resolvePlanejamentoItemId', () => {
    const resolvePlan = vi.fn(() => 'plan-item-biopsia');
    const procAvulso = {
      id: null,
      procedimentoFeitoOrigemId: 'pf-avulso-1',
      catalogoProcedimentoSaudeId: 'cat-biopsia',
      planejamentoItemId: null,
      planoId: null,
      isAvulso: true,
      tipoOrigem: 'historico',
      tipoProcedimentoCodigo: 'retorno',
    };

    expect(ehRetornoItemAvulso(procAvulso)).toBe(true);
    expect(
      resolverPlanejamentoItemIdRetorno({
        proc: procAvulso,
        catalogoId: 'cat-biopsia',
        journeyPlanejamentoItemId: 'plan-item-ativo',
        fallbackOrigemId: 'pf-avulso-1',
        resolvePlanejamentoItemId: resolvePlan,
      }),
    ).toBeNull();
    expect(resolvePlan).not.toHaveBeenCalled();
  });

  it('preserva item de plano explícito e normaliza sufixo _retorno', () => {
    const resolvePlan = vi.fn(() => 'plan-item-fallback');
    const procPlano = {
      id: null,
      procedimentoFeitoOrigemId: 'pf-plano-1',
      catalogoProcedimentoSaudeId: 'cat-biopsia',
      planejamentoItemId: 'plan-item-biopsia_retorno',
      planoId: 'plano-A2DABC',
      isAvulso: false,
      tipoOrigem: 'plano',
    };

    expect(ehRetornoItemAvulso(procPlano)).toBe(false);
    expect(
      resolverPlanejamentoItemIdRetorno({
        proc: procPlano,
        catalogoId: 'cat-biopsia',
        resolvePlanejamentoItemId: resolvePlan,
      }),
    ).toBe('plan-item-biopsia');
  });

  it('não classifica item legado da aba plano (tipoOrigem="plano" sem IDs) como avulso', () => {
    const resolvePlan = vi.fn(() => 'plan-item-biopsia');
    const procPlanoLegado = {
      procedimentoFeitoOrigemId: 'pf-plano-legado',
      catalogoProcedimentoSaudeId: 'cat-biopsia',
      planejamentoItemId: null,
      planoId: null,
      tipoOrigem: 'plano',
    };

    expect(ehRetornoItemAvulso(procPlanoLegado)).toBe(false);
    expect(
      resolverPlanejamentoItemIdRetorno({
        proc: procPlanoLegado,
        catalogoId: 'cat-biopsia',
        resolvePlanejamentoItemId: resolvePlan,
      }),
    ).toBe('plan-item-biopsia');
  });

  it('reidratação pós-F5 (opcoesParaEntrar) marca retorno sem planejamentoItemId nem agendaId como avulso', () => {
    const dtoRetornoAvulso = {
      id: 'at-1',
      status: 'em_andamento',
      tipoProcedimentoCodigo: 'retorno',
      procedimentoFeitoOrigemId: 'pf-avulso-origem',
      agendaPrincipalId: null,
      itens: [
        {
          id: 'it-1',
          ordem: 1,
          catalogoProcedimentoSaudeId: 'cat-biopsia',
          procedimentoNome: 'Biópsia de Pele',
          planejamentoItemId: null,
          agendaId: null,
        },
      ],
    };

    const opts = opcoesParaEntrar(dtoRetornoAvulso);
    expect(opts.lote).toHaveLength(1);
    expect(opts.lote[0].isAvulso).toBe(true);
    expect(opts.lote[0].tipoOrigem).toBe('historico');

    const resolvePlan = vi.fn(() => 'plan-item-biopsia');
    expect(
      resolverPlanejamentoItemIdRetorno({
        proc: opts.lote[0],
        catalogoId: 'cat-biopsia',
        fallbackOrigemId: dtoRetornoAvulso.procedimentoFeitoOrigemId,
        resolvePlanejamentoItemId: resolvePlan,
      }),
    ).toBeNull();
    expect(resolvePlan).not.toHaveBeenCalled();
  });

  it('reidratação pós-F5 de retorno de plano (com planejamentoItemId ou agendaId) NÃO marca como avulso', () => {
    const dtoRetornoPlano = {
      id: 'at-2',
      status: 'em_andamento',
      tipoProcedimentoCodigo: 'retorno',
      procedimentoFeitoOrigemId: 'pf-plano-origem',
      agendaPrincipalId: 'ag-plano-1',
      itens: [
        {
          id: 'it-2',
          ordem: 1,
          catalogoProcedimentoSaudeId: 'cat-biopsia',
          procedimentoNome: 'Biópsia de Pele',
          planejamentoItemId: 'plan-item-biopsia',
          agendaId: 'ag-plano-1',
        },
      ],
    };

    const opts = opcoesParaEntrar(dtoRetornoPlano);
    expect(opts.lote[0].isAvulso).toBeUndefined();
    expect(ehRetornoItemAvulso(opts.lote[0], { fallbackAgendaId: opts.agendaId })).toBe(false);
  });
});
