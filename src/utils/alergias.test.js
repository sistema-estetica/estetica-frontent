import { describe, expect, it } from 'vitest';
import { nomeComReacoes, separarAlergias } from './alergias.js';
import { mapResumoToLegacy } from '../hooks/useAlertasClinicos.js';
import { mapGetToState } from '../hooks/usePerfilClinico.js';
import { buildGroupedChips } from '../components/patients/alertaGrouping.js';

const ovo = { id: '1', nome: 'Ovo', tipoCodigo: 'ALIMENTAR' };
const po = { id: '2', nome: 'Pó doméstico', tipoCodigo: 'AMBIENTAL' };
const latex = { id: '3', nome: 'Látex', tipoCodigo: 'LATEX' };
const dipirona = {
  id: '4',
  nome: 'Dipirona',
  observacao: 'desde criança',
  reacoes: [
    { id: 'r1', nome: 'Falta de ar', criticidade: 'ALTA' },
    { id: 'r2', nome: 'Coceira', criticidade: 'NAO_AVALIADA' },
  ],
};

describe('separarAlergias', () => {
  it('só comida fica em alimentares; item sem tipo (servidor antigo) não some', () => {
    const semTipo = { id: '9', nome: 'Camarão' };
    expect(separarAlergias([ovo, po, latex, semTipo])).toEqual({
      alimentares: [ovo, semTipo],
      outras: [po, latex],
    });
    expect(separarAlergias(undefined)).toEqual({ alimentares: [], outras: [] });
  });
});

describe('nomeComReacoes', () => {
  it('mostra reação com a criticidade avaliada e omite a não avaliada', () => {
    expect(nomeComReacoes(dipirona)).toBe('Dipirona — Falta de ar (ALTA), Coceira');
  });
  it('lê a reação do perfil clínico (reacaoNome) e tolera item sem reação', () => {
    expect(
      nomeComReacoes({ nome: 'X', reacoes: [{ reacaoNome: 'Coceira', criticidade: 'BAIXA' }] }),
    ).toBe('X — Coceira (BAIXA)');
    expect(nomeComReacoes({ nome: 'X' })).toBe('X');
    expect(nomeComReacoes('X')).toBe('X');
    expect(nomeComReacoes(null)).toBe('');
  });
});

describe('cartão Alertas e modal "Todos os alertas clínicos"', () => {
  it('separa a alergia não alimentar e mostra a reação do princípio ativo', () => {
    const { alertasPerfil, alertasAnamnese, totalCount } = mapResumoToLegacy({
      temVigente: true,
      alergiasAlimentares: [ovo, po, latex],
      alergiasPrincipioAtivo: [dipirona],
    });
    const grupos = buildGroupedChips(alertasPerfil, alertasAnamnese);
    expect(grupos.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      ['Alergia alimentar', ['Ovo']],
      ['Alergia ambiental e outras', ['Pó doméstico', 'Látex']],
      ['Alergia a princípio ativo', ['Dipirona — Falta de ar (ALTA), Coceira · desde criança']],
    ]);
    expect(totalCount).toBe(4);
  });
});

it('perfil clínico guarda o tipo e a criticidade que o PDF usa', () => {
  const estado = mapGetToState({
    alergias: [po],
    alergiasPrincipioAtivo: [
      { id: '4', nome: 'Dipirona', reacoes: [{ reacaoAdversaId: 'r', reacaoNome: 'Coceira', criticidade: 'BAIXA' }] },
    ],
  });
  expect(estado.alergias[0].tipoCodigo).toBe('AMBIENTAL');
  expect(nomeComReacoes(estado.alergiasPrincipioAtivo[0])).toBe('Dipirona — Coceira (BAIXA)');
});
