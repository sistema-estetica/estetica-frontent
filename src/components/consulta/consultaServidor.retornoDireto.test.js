import { describe, expect, it } from 'vitest';
import { opcoesParaEntrar } from './consultaServidor.js';

describe('opcoesParaEntrar: retorno abre direto na tela do retorno', () => {
  const base = { agendaPrincipalId: null, itens: [] };

  it('retorno sem módulo salvo entra no módulo retorno', () => {
    expect(opcoesParaEntrar({ ...base, tipoProcedimentoCodigo: 'retorno' }).initialModule).toBe('retorno');
  });

  it('retorno com o hub escolhido pela pessoa continua no hub', () => {
    expect(opcoesParaEntrar({ ...base, tipoProcedimentoCodigo: 'RETORNO', modulo: 'hub' }).initialModule).toBe('hub');
  });

  it('consulta comum sem módulo salvo continua no hub', () => {
    expect(opcoesParaEntrar({ ...base, tipoProcedimentoCodigo: null }).initialModule).toBe('hub');
  });
});
