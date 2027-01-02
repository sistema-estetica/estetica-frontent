import { describe, expect, it, vi } from 'vitest';
import { calcSessoesPlano } from '../../utils/planejamentoProfileMetrics.js';
import {
  assinaturaDoProcedimento,
  documentosParaFicha,
  lerAnamneseEstetica,
  perfilParaFicha,
  planoAtivoParaFicha,
  seloDoTermo,
} from './patientProfileFicha.js';

describe('patientProfileFicha — F3 (P1-01)', () => {
  it('não adiciona a chave declaracoesAnamnese quando resumoClinico está ausente ou vazio', () => {
    const perfil = {
      alergias: [{ nome: 'Dipirona' }],
      alergiasPrincipioAtivo: [],
      medicamentosEmUso: [],
      antecedentes: [],
    };

    const semResumo = perfilParaFicha(perfil);
    expect('declaracoesAnamnese' in semResumo).toBe(false);
    expect(semResumo).toEqual({
      ...perfil,
      gestacaoLactacao: [],
      cicatrizacao: [],
    });

    const comResumoVazio = perfilParaFicha(perfil, {
      declaracoesCriticas: [],
      declaracoesDemais: [],
      historicoFamiliar: ['Diabetes na família'],
    });
    expect('declaracoesAnamnese' in comResumoVazio).toBe(false);
    expect(comResumoVazio).toEqual(semResumo);
  });

  it('inclui declaracoesCriticas + declaracoesDemais, deduplica contra perfil (case-insensitive) e ignora historicoFamiliar', () => {
    const perfil = {
      alergias: [{ nome: 'Dipirona' }],
      alergiasPrincipioAtivo: [{ nome: 'Lidocaína' }],
      medicamentosEmUso: [{ nome: 'Roacutan' }],
      antecedentes: [{ codigo: 'ant_gestacao', nome: 'Gestante' }],
    };

    const resultado = perfilParaFicha(perfil, {
      declaracoesCriticas: ['  dipirona ', 'Alergia a medicamentos: Amoxicilina (Coceira)'],
      declaracoesDemais: ['lidocaína', 'roacutan', 'Herpes labial recorrente', 'Herpes labial recorrente'],
      historicoFamiliar: ['Hipertensão na família', 'Diabetes materna'],
    });

    expect(resultado.declaracoesAnamnese).toEqual([
      'Alergia a medicamentos: Amoxicilina (Coceira)',
      'Herpes labial recorrente',
    ]);
    expect(resultado.declaracoesAnamnese).not.toContain('Hipertensão na família');
    expect(resultado.declaracoesAnamnese).not.toContain('Diabetes materna');
    expect(resultado.gestacaoLactacao).toEqual([{ codigo: 'ant_gestacao', nome: 'Gestante' }]);
  });

  it('lerAnamneseEstetica usa só a anamnese assinada, mesmo com rascunho ou finalizada sem assinatura mais recente', async () => {
    const listar = vi.fn().mockResolvedValue([
      {
        id: 'pendente-branco',
        status: 'aguardando_paciente',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 0,
        dataHora: '2026-12-20T12:00:00Z',
      },
      {
        id: 'respondida-sem-assinatura',
        status: 'aguardando_assinatura',
        quantidadeRespostas: 5,
        dataHora: '2026-12-18T10:00:00Z',
        assinaturaPaciente: null,
      },
      {
        id: 'finalizada-sem-assinatura',
        status: 'finalizada',
        quantidadeRespostas: 5,
        dataHora: '2026-12-15T10:00:00Z',
        assinaturaPaciente: '  ',
      },
      {
        id: 'assinada-valida',
        assinaturaPaciente: 'data:image/png;base64,QQ==',
        status: 'finalizada',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 5,
        dataHora: '2026-12-10T10:00:00Z',
      },
    ]);
    const detalhar = vi.fn().mockResolvedValue({
      id: 'assinada-valida',
      dataHora: '2026-12-10T10:00:00Z',
      respostas: [
        { perguntaDescricao: 'Qual sua queixa estética principal?', respostaTexto: 'Manchas faciais' },
      ],
    });

    const out = await lerAnamneseEstetica({
      listar,
      detalhar,
      formatarData: () => '10/12/2026',
    });

    expect(detalhar).toHaveBeenCalledTimes(1);
    expect(detalhar).toHaveBeenCalledWith('assinada-valida');
    expect(out).toEqual({
      queixaPrincipal: 'Manchas faciais',
      dataAtualizacaoDisplay: '10/12/2026',
    });
  });

  it('lerAnamneseEstetica não devolve nada, nem busca detalhe, quando nenhuma anamnese foi assinada', async () => {
    const detalhar = vi.fn();
    const out = await lerAnamneseEstetica({
      listar: async () => [{ id: 'rascunho', status: 'aguardando_assinatura', quantidadeRespostas: 5, dataHora: '2026-12-18T10:00:00Z' }],
      detalhar,
      formatarData: () => '',
    });
    expect(out).toEqual({});
    expect(detalhar).not.toHaveBeenCalled();
  });
});

describe('documentosParaFicha: só o termo assinado sai como "Assinado"', () => {
  const situacaoDe = (doc) => documentosParaFicha([doc], 'America/Sao_Paulo', () => '')[0].situacao;

  it.each([
    ['ASSINADO', 'Assinado'],
    ['PENDENTE', 'Aguardando assinatura'],
    ['RECUSADO', 'Recusado'],
    ['CANCELADO', 'Cancelado'],
    ['assinado', 'Assinado'],
  ])('%s sai como "%s"', (statusCodigo, esperado) => {
    expect(situacaoDe({ titulo: 'Termo', statusCodigo })).toBe(esperado);
  });

  it('termo assinado que já venceu ou foi utilizado continua "Assinado"', () => {
    expect(
      situacaoDe({ statusCodigo: 'ASSINADO', vigente: false, expiradaEm: '2026-12-01T10:00:00Z' }),
    ).toBe('Assinado');
  });

  it('recusa registrada vale mesmo sem o código do estado', () => {
    expect(situacaoDe({ recusadoEm: '2026-12-01T10:00:00Z' })).toBe('Recusado');
  });

  it('estado ausente ou desconhecido nunca vira "Assinado"', () => {
    expect(situacaoDe({ titulo: 'Termo' })).toBe('Não informada');
    expect(situacaoDe({ titulo: 'Termo', statusCodigo: 'OUTRO' })).toBe('Não informada');
  });
});

describe('planoAtivoParaFicha: sessões com o plano no formato do servidor', () => {
  // GET /planejamentos manda o estado do item em statusProcedimentoCodigo (PlanejamentoItemResumoDTO).
  const plano = (itens) => [{ planejamentoId: 'pl', statusCodigo: 'ativo', itens }];
  const item = (statusProcedimentoCodigo, sessoes = []) => ({
    planejamentoItemId: 'i',
    statusProcedimentoCodigo,
    sessoes,
  });
  const ficha = (itens) => planoAtivoParaFicha(plano(itens), calcSessoesPlano, () => '');

  it('plano com tudo feito mostra 2 de 2 (100%)', () => {
    expect(ficha([item('finalizado'), item('finalizado')])).toMatchObject({
      sessoesFeitas: 2,
      sessoesTotal: 2,
      percentualDisplay: '100%',
    });
  });

  it('item cancelado sai da conta, pendente fica e retorno feito soma', () => {
    const retorno = { statusCodigo: 'realizado', tipoProcedimentoCodigo: 'retorno' };
    expect(
      ficha([item('finalizado', [retorno]), item('pendente'), item(null), item('cancelado')]),
    ).toMatchObject({ sessoesFeitas: 2, sessoesTotal: 4, percentualDisplay: '50%' });
  });
});

describe('selo do termo no Prontuário', () => {
  it.each([
    [{ statusCodigo: 'ASSINADO' }, 'Termo assinado', 'verde'],
    [{ statusCodigo: 'RECUSADO' }, 'Termo recusado', 'vermelho'],
    [{ statusCodigo: 'ASSINADO', recusadoEm: '2027-01-02T04:00:00Z' }, 'Termo recusado', 'vermelho'],
    [{ statusCodigo: 'PENDENTE' }, 'Termo aguardando assinatura', 'ambar'],
    [{ statusCodigo: 'CANCELADO' }, 'Termo cancelado', 'cinza'],
    [{}, 'Termo', 'cinza'],
  ])('%o mostra "%s"', (assinatura, texto, tom) => {
    expect(seloDoTermo(assinatura)).toEqual({ texto, tom });
  });

  it('com um termo recusado e outro assinado no mesmo procedimento, vale o assinado', () => {
    const lista = [
      { id: 'r', procedimentoFeitoId: 'p1', statusCodigo: 'RECUSADO' },
      { id: 'a', procedimentoFeitoId: 'p1', statusCodigo: 'ASSINADO' },
      { id: 'x', procedimentoFeitoId: 'p2', statusCodigo: 'PENDENTE' },
    ];
    expect(assinaturaDoProcedimento(lista, 'p1').id).toBe('a');
    expect(assinaturaDoProcedimento(lista, 'p2').id).toBe('x');
    expect(assinaturaDoProcedimento(lista, null)).toBeUndefined();
    expect(assinaturaDoProcedimento(null, 'p1')).toBeUndefined();
  });
});
