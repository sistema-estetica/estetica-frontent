import { describe, it, expect } from 'vitest';
import { procedimentosAnotaveisNaFoto } from './procedimentosAnotaveisNaFoto.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const ids = (args) => procedimentosAnotaveisNaFoto(args).map((p) => p.nomeProcedimentoCatalogoId || p.catalogoProcedimentoSaudeId);
const pendenteB = {
  termosExigidos: [
    { termoId: 't-a', vigente: true, catalogos: [{ id: A }] },
    { termoId: 't-b', catalogos: [{ id: B }] },
  ],
  faltantes: [{ termoId: 't-b' }],
};

describe('procedimentosAnotaveisNaFoto', () => {
  it('linha vazia, rótulo da agenda e nome sem catálogo não entram', () => {
    expect(
      ids({
        procedimentosSessao: [
          {},
          { nomeProcedimento: '' },
          { nomeProcedimento: 'Consulta', tipoAgendaCodigo: 'CONSULTA' },
          { nomeProcedimento: 'Retorno', nomeSoDeTela: true, nomeProcedimentoCatalogoId: B },
          { nomeProcedimento: 'Escrito à mão' },
          { nomeProcedimento: 'Botox', nomeProcedimentoCatalogoId: A },
        ],
      }),
    ).toEqual([A]);
    expect(procedimentosAnotaveisNaFoto()).toEqual([]);
  });

  it('termo pendente tira só o procedimento que o exige; já registrado não volta a pedir', () => {
    const linhaB = { catalogoProcedimentoSaudeId: B };
    expect(ids({ procedimentosSessao: [{ catalogoProcedimentoSaudeId: A }, linhaB], resolucao: pendenteB })).toEqual([A]);
    expect(ids({ procedimentosSessao: [{ ...linhaB, id: 'pf-1' }], resolucao: pendenteB })).toEqual([B]);
  });

  it('sessão ainda sem linha válida usa o procedimento da consulta', () => {
    expect(ids({ procedimentosSessao: [{}], catalogoId: A, nomeProcedimento: 'Botox' })).toEqual([A]);
  });
});
