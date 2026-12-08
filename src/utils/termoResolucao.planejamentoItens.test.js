import { describe, expect, it } from 'vitest';
import {
  catalogosAvulsosEmConflitoComPlano,
  mesclarResolucoesTermos,
  planejamentoItemIdsDaSessao,
} from './termoResolucao.js';

describe('planejamentoItemIdsDaSessao', () => {
  it("item de plano sai na posição do catálogo dele; avulso e catálogo sem linha saem ''", () => {
    const sessao = [
      { catalogoProcedimentoSaudeId: 'cat-c', planejamentoItemId: 'item-c' },
      { catalogoProcedimentoSaudeId: 'cat-b' },
      { nomeProcedimentoCatalogoId: 'cat-a', planejamentoItemId: 'item-a' },
    ];
    expect(planejamentoItemIdsDaSessao(['cat-a', 'cat-b', 'cat-sem-linha', 'cat-c'], sessao)).toEqual([
      'item-a',
      '',
      '',
      'item-c',
    ]);
  });

  it('linha avulsa não empresta o item; a linha de plano do mesmo catálogo vale', () => {
    const avulsa = { catalogoProcedimentoSaudeId: 'cat-a', isAvulso: true, planejamentoItemId: 'item-avulso' };
    const doPlano = { catalogoProcedimentoSaudeId: 'cat-a', planejamentoItemId: 'item-plano' };
    expect(planejamentoItemIdsDaSessao(['cat-a'], [null, avulsa, doPlano])).toEqual(['item-plano']);
    expect(planejamentoItemIdsDaSessao(['cat-a'], [avulsa])).toEqual([]);
  });

  it.each(['catalogoProcedimentoId', 'catalogoId', 'id'])('reconhece o catálogo da linha em %s', (campo) => {
    expect(planejamentoItemIdsDaSessao(['cat-a'], [{ [campo]: 'cat-a', planejamentoItemId: 'item-a' }])).toEqual([
      'item-a',
    ]);
  });

  it.each([
    ['só linhas sem plano', ['cat-a', 'cat-b'], [{ catalogoId: 'cat-a' }, { catalogoId: 'cat-b', isAvulso: true }]],
    ['item de plano de catálogo que não foi pedido', ['cat-a'], [{ catalogoId: 'cat-z', planejamentoItemId: 'z' }]],
    ["catálogo '' não casa com linha sem catálogo", [''], [{ planejamentoItemId: 'item-solto' }]],
    ['sessão vazia', ['cat-a'], []],
    ['sem catálogos nem sessão', undefined, undefined],
  ])('nenhum de plano devolve [] (%s)', (_nome, catalogoIds, sessao) => {
    expect(planejamentoItemIdsDaSessao(catalogoIds, sessao)).toEqual([]);
  });
});

describe('catalogosAvulsosEmConflitoComPlano', () => {
  it('retorna catálogo que tem item de plano E item avulso sem PF persistido', () => {
    const sessao = [
      { catalogoProcedimentoSaudeId: 'cat-a', planejamentoItemId: 'item-a', id: 'pf-1' },
      { catalogoProcedimentoSaudeId: 'cat-a', isAvulso: true, id: 'cat-a' },
      { catalogoProcedimentoSaudeId: 'cat-b', planejamentoItemId: 'item-b', id: 'pf-2' },
    ];
    expect(catalogosAvulsosEmConflitoComPlano(['cat-a', 'cat-b'], sessao)).toEqual(['cat-a']);
  });

  it('não retorna conflito quando o item avulso já tem PF persistido na linha', () => {
    const sessao = [
      { catalogoProcedimentoSaudeId: 'cat-a', planejamentoItemId: 'item-a', id: 'pf-1' },
      { catalogoProcedimentoSaudeId: 'cat-a', isAvulso: true, id: 'pf-avulso-2' },
    ];
    expect(catalogosAvulsosEmConflitoComPlano(['cat-a'], sessao)).toEqual([]);
  });

  it('retorna [] quando há apenas plano ou apenas avulso', () => {
    expect(
      catalogosAvulsosEmConflitoComPlano(['cat-a'], [{ catalogoId: 'cat-a', planejamentoItemId: 'item-a' }]),
    ).toEqual([]);
    expect(
      catalogosAvulsosEmConflitoComPlano(['cat-a'], [{ catalogoId: 'cat-a', isAvulso: true }]),
    ).toEqual([]);
  });
});

describe('mesclarResolucoesTermos', () => {
  it('retorna principal inalterada quando avulsaExtra é nula ou sem faltantes', () => {
    const principal = { faltantes: [], termosExigidos: [{ termoId: 't-1', vigente: true }] };
    expect(mesclarResolucoesTermos(principal, null)).toBe(principal);
    expect(mesclarResolucoesTermos(principal, { faltantes: [] })).toBe(principal);
  });

  it('mescla faltantes sem duplicar e marca termosExigidos correspondentes como AUSENTE', () => {
    const principal = {
      faltantes: [{ termoId: 't-0', titulo: 'Termo 0' }],
      termosExigidos: [
        { termoId: 't-1', titulo: 'Termo 1', vigente: true, assinaturaId: 'ass-1', status: 'VIGENTE' },
      ],
    };
    const avulsaExtra = {
      faltantes: [
        { termoId: 't-0', titulo: 'Termo 0' },
        { termoId: 't-1', titulo: 'Termo 1' },
        { termoId: 't-2', titulo: 'Termo 2' },
      ],
      termosExigidos: [
        { termoId: 't-1', titulo: 'Termo 1', vigente: false, assinaturaId: null, status: 'AUSENTE' },
        { termoId: 't-2', titulo: 'Termo 2', vigente: false, assinaturaId: null, status: 'AUSENTE' },
      ],
    };
    const merged = mesclarResolucoesTermos(principal, avulsaExtra);
    expect(merged.faltantes.map((f) => f.termoId)).toEqual(['t-0', 't-1', 't-2']);
    expect(merged.termosExigidos).toEqual([
      { termoId: 't-1', titulo: 'Termo 1', vigente: false, assinaturaId: null, status: 'AUSENTE' },
      { termoId: 't-2', titulo: 'Termo 2', vigente: false, assinaturaId: null, status: 'AUSENTE' },
    ]);
  });
});
