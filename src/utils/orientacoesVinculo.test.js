import { describe, expect, it } from 'vitest';
import {
  converterLegadoParaBlocos,
  ehUuidValido,
  encontrarEnvioParaAvulso,
  encontrarEnvioParaProcedimento,
  encontrarEnvioParaVisita,
  enviosOrfaosParaRodape,
  resolverStatusOrientacao,
  selecionarEnvioPrincipal,
  toIdSet,
} from './orientacoesVinculo.js';

describe('orientacoesVinculo', () => {
  it('toIdSet aceita Set, Array, string única e null/undefined', () => {
    expect([...toIdSet(new Set(['a', ' b ', '', null]))]).toEqual(['a', 'b']);
    expect([...toIdSet(['x', null, 'y'])]).toEqual(['x', 'y']);
    expect([...toIdSet('single')]).toEqual(['single']);
    expect([...toIdSet(null)]).toEqual([]);
  });

  it('ehUuidValido distingue UUID de fallback proc-0', () => {
    expect(ehUuidValido('729f738d-0ca4-4e6f-82b7-c1f8214b620b')).toBe(true);
    expect(ehUuidValido('proc-0')).toBe(false);
    expect(ehUuidValido(null)).toBe(false);
  });

  it('encontrarEnvioParaVisita funciona quando visita.atendimentoIds e procedimentoFeitoIds são Set', () => {
    const envio = {
      orientacaoEnvioId: 'env-1',
      atendimentoId: 'at-1',
      status: 'PENDENTE',
      ativo: true,
      procedimentoFeitoIds: ['pf-1'],
      enviadoEm: '2026-12-16T10:00:00Z',
    };
    const visita = {
      atendimentoId: null,
      atendimentoIds: new Set(['at-1']),
      procedimentoFeitoIds: new Set(['pf-1', 'pf-2']),
    };
    expect(encontrarEnvioParaVisita([envio], visita)).toBe(envio);
  });

  it('encontrarEnvioParaAvulso nunca casa null === null (avaliação pura)', () => {
    const envioSemAtend = {
      orientacaoEnvioId: 'env-orfao',
      atendimentoId: null,
      procedimentoFeitoIds: [],
      status: 'PENDENTE',
      ativo: true,
    };
    const avaliacaoPura = {
      atendimentoId: null,
      procedimentoFeitoId: null,
      procedimentosFeitosIds: [],
    };
    expect(encontrarEnvioParaAvulso([envioSemAtend], avaliacaoPura)).toBeNull();
  });

  it('selecionarEnvioPrincipal prioriza ativo -> CONCLUIDO -> EXPIRADO/CANCELADO (sem descartar histórico)', () => {
    const cancelado = { orientacaoEnvioId: 'e1', status: 'CANCELADO', ativo: false, enviadoEm: '2026-12-16T12:00:00Z' };
    const expirado = { orientacaoEnvioId: 'e2', status: 'EXPIRADO', ativo: false, enviadoEm: '2026-12-16T11:00:00Z' };
    const concluido = { orientacaoEnvioId: 'e3', status: 'CONCLUIDO', ativo: false, enviadoEm: '2026-12-16T10:00:00Z' };
    const ativo = { orientacaoEnvioId: 'e4', status: 'PENDENTE', ativo: true, enviadoEm: '2026-12-16T09:00:00Z' };

    expect(selecionarEnvioPrincipal([cancelado, expirado, concluido, ativo])).toBe(ativo);
    expect(selecionarEnvioPrincipal([cancelado, expirado, concluido])).toBe(concluido);
    expect(selecionarEnvioPrincipal([cancelado, expirado])).toBe(cancelado);
    expect(selecionarEnvioPrincipal([expirado])).toBe(expirado);
  });

  it('encontrarEnvioParaProcedimento casa por procedimentoFeitoIds e só usa atendimentoId em retorno puro', () => {
    const envioProc1 = {
      orientacaoEnvioId: 'e-p1',
      atendimentoId: 'at-1',
      procedimentoFeitoIds: ['pf-1'],
      ativo: true,
      status: 'PENDENTE',
    };
    const envioRetornoPuro = {
      orientacaoEnvioId: 'e-ret',
      atendimentoId: 'at-2',
      procedimentoFeitoIds: [],
      ativo: true,
      status: 'PENDENTE',
    };

    expect(encontrarEnvioParaProcedimento([envioProc1], { id: 'pf-1', atendimentoId: 'at-1' })).toBe(envioProc1);
    expect(encontrarEnvioParaProcedimento([envioProc1], { id: 'pf-2', atendimentoId: 'at-1' })).toBeNull();
    expect(
      encontrarEnvioParaProcedimento([envioRetornoPuro], { id: 'ret-1', atendimentoId: 'at-2' }, { isRetorno: true }),
    ).toBe(envioRetornoPuro);
    expect(
      encontrarEnvioParaProcedimento([envioRetornoPuro], { id: 'pf-3', atendimentoId: 'at-2' }, { isRetorno: false }),
    ).toBeNull();
  });

  it('enviosOrfaosParaRodape avalia contra todos procedimentos (incluindo retornos aninhados)', () => {
    const envioVinculado = { orientacaoEnvioId: 'e1', procedimentoFeitoIds: ['pf-antigo'] };
    const envioRetornoVinculado = { orientacaoEnvioId: 'e2', atendimentoId: 'at-ret', procedimentoFeitoIds: [] };
    const envioOrfao = { orientacaoEnvioId: 'e3', atendimentoId: 'at-sem-card', procedimentoFeitoIds: [] };

    const todosProcs = [
      { id: 'pf-antigo', atendimentoId: 'at-1', retornos: [{ id: 'ret-1', atendimentoId: 'at-ret' }] },
    ];
    expect(enviosOrfaosParaRodape([envioVinculado, envioRetornoVinculado, envioOrfao], todosProcs)).toEqual([
      envioOrfao,
    ]);
  });

  it('resolverStatusOrientacao respeita precedência incluindo Enviada · Aguardando paciente', () => {
    const futuro = new Date(Date.now() + 86400_000).toISOString();
    expect(
      resolverStatusOrientacao({
        status: 'PENDENTE',
        ativo: true,
        expiraEm: futuro,
        disparadoWhatsappEm: '2026-12-16T11:03:00Z',
        urlWhatsApp: 'https://wa.me/5561999998888',
      }),
    ).toMatchObject({
      codigo: 'ENVIADA',
      label: 'Enviada · Aguardando paciente',
      tom: 'amber',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: true,
    });

    expect(
      resolverStatusOrientacao({
        status: 'PENDENTE',
        ativo: true,
        expiraEm: futuro,
        disparadoWhatsappEm: '2026-12-16T11:03:00Z',
        visualizadoEm: '2026-12-16T11:10:00Z',
      }),
    ).toMatchObject({ codigo: 'VISUALIZADA', label: 'Visualizada' });

    expect(
      resolverStatusOrientacao({
        status: 'CONCLUIDO',
        ativo: false,
        confirmadoEm: '2026-12-16T11:14:00Z',
        disparadoWhatsappEm: '2026-12-16T11:03:00Z',
      }),
    ).toMatchObject({ codigo: 'CONFIRMADA', label: 'Confirmada' });
  });

  it('converterLegadoParaBlocos ordena por ordem e filtra vazios', () => {
    const blocos = converterLegadoParaBlocos(
      [
        { id: '2', descricao: 'Segundo cuidado', ordem: 2 },
        { id: '1', descricao: 'Primeiro cuidado', ordem: 1 },
        { id: '3', descricao: '   ', ordem: 3 },
      ],
      'Toxina Botulínica',
    );
    expect(blocos).toEqual([
      { procedimentoNome: 'Toxina Botulínica', itens: ['Primeiro cuidado', 'Segundo cuidado'] },
    ]);
  });
});
