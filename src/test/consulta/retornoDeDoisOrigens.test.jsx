/**
 * Retorno de dois procedimentos reaberto depois de recarregar: o servidor só guarda a origem do primeiro.
 * Cada registro tem de nascer ligado ao próprio procedimento original.
 */
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS } from '../encerrar/cenariosEncerrar.js';
import { lembrarOrigens, registrosJaFeitos, resolverOrigens } from '../../utils/origensDoRetorno.js';
import { ROLE_USER_ID } from '../encerrar/servidorEncerrarFalso.js';
import { ATENDIMENTO_ID, TIMEOUT, assentarMuito, clicarBotao, consultaDto, escritasDe, montarApp, resumoDto } from './appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

const PF = (n) => `99999999-9999-4999-8999-99999999999${n}`;
const feito = (n, catalogo, dia, extras = {}) => ({
  id: PF(n),
  catalogoProcedimentoSaudeId: catalogo,
  procedimentoNome: catalogo === IDS.CATALOGO_1 ? 'Toxina botulínica' : 'Preenchimento',
  horaInicio: `2026-09-${dia}T13:00:00Z`,
  statusNome: 'Finalizado',
  ...extras,
});
const retorno = consultaDto({
  tipoProcedimentoCodigo: 'retorno',
  modulo: 'retorno',
  procedimentoFeitoOrigemId: PF(1),
  itens: [
    { id: 'i-1', ordem: 1, agendaId: null, catalogoProcedimentoSaudeId: IDS.CATALOGO_1, procedimentoNome: 'Toxina botulínica' },
    { id: 'i-2', ordem: 2, agendaId: null, catalogoProcedimentoSaudeId: IDS.CATALOGO_2, procedimentoNome: 'Preenchimento' },
  ],
});
const historico = [feito(1, IDS.CATALOGO_1, 10), feito(2, IDS.CATALOGO_2, 10)];

afterEach(() => {
  limparAmbienteSnapshot();
  sessionStorage.clear();
  localStorage.clear();
});

async function reabrirEConcluirSrv(rotaHistorico) {
  const srv = await montarApp({
    rotas: [
      ['GET', /^\/api\/v1\/atendimentos\/minhas$/, () => [resumoDto(retorno)]],
      ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => retorno],
      ['GET', /^\/api\/v1\/procedimentos\/paciente\/[^/]+$/, rotaHistorico],
    ],
  });
  clicarBotao('Voltar à consulta de Maria Souza');
  await assentarMuito(6);
  clicarBotao(/^Concluir Retorno$/);
  await assentarMuito(6);
  return srv;
}
const iniciadosDe = (srv) => srv.escritas.filter((e) => e.method === 'POST' && /\/procedimentos\/iniciar$/.test(e.path));
const finalizadosDe = (srv) => srv.escritas.filter((e) => e.method === 'PATCH' && /\/finalizar$/.test(e.path)).map((e) => e.path.split('/').at(-2));
const encerradosDe = (srv) => escritasDe(srv, 'POST', /\/encerrar$/);
const reabrirEConcluir = async (rotaHistorico) => iniciadosDe(await reabrirEConcluirSrv(rotaHistorico));

/** Retorno gravado nesta consulta (aberta às 12:30 de 06/10). */
const daConsulta = (n, catalogo, origem, extras = {}) => feito(n, catalogo, 10, {
  horaInicio: '2026-10-06T12:50:00Z',
  horaFim: '2026-10-06T12:51:00Z',
  roleUserId: ROLE_USER_ID,
  procedimentoFeitoOrigemId: origem,
  isRetoque: false,
  ...extras,
});

describe('retorno já gravado e consulta que não encerrou, depois de recarregar', () => {
  it('tudo gravado: concluir de novo só encerra', async () => {
    const srv = await reabrirEConcluirSrv(() => [
      ...historico,
      daConsulta(6, IDS.CATALOGO_1, PF(1)),
      daConsulta(7, IDS.CATALOGO_2, PF(2)),
    ]);
    expect(iniciadosDe(srv)).toHaveLength(0);
    expect(finalizadosDe(srv)).toEqual([]);
    expect(encerradosDe(srv)).toHaveLength(1);
  }, TIMEOUT);

  it('origem incerta: vale a do registro já gravado, sem repetir nem avisar', async () => {
    const srv = await reabrirEConcluirSrv(() => [
      ...historico,
      feito(3, IDS.CATALOGO_2, 20),
      daConsulta(6, IDS.CATALOGO_1, PF(1)),
      daConsulta(7, IDS.CATALOGO_2, PF(2)),
    ]);
    expect(iniciadosDe(srv)).toHaveLength(0);
    expect(encerradosDe(srv)).toHaveLength(1);
    expect(screen.queryByText(/foi ligado ao atendimento mais recente/)).toBeNull();
  }, TIMEOUT);

  it('gravação parada no meio: aproveita o primeiro e cria só o segundo', async () => {
    const srv = await reabrirEConcluirSrv(() => [...historico, daConsulta(6, IDS.CATALOGO_1, PF(1), { horaFim: null })]);
    expect(iniciadosDe(srv).map((e) => e.body.procedimentoFeitoOrigemId)).toEqual([PF(2)]);
    expect(finalizadosDe(srv)).toHaveLength(2);
    expect(finalizadosDe(srv)[0]).toBe(PF(6));
    expect(encerradosDe(srv)).toHaveLength(1);
  }, TIMEOUT);

  it('não confunde com retorno de visita anterior, de outro profissional, cancelado ou sem o retoque de agora', () => {
    const buscar = (p, isRetoque = false) => registrosJaFeitos({
      linhas: [{ catalogoProcedimentoSaudeId: IDS.CATALOGO_1, procedimentoFeitoOrigemId: PF(1) }],
      procedimentos: [p],
      iniciadoEm: '2026-10-06T12:30:00Z',
      roleUserId: ROLE_USER_ID,
      isRetoque,
    })[0];
    const bom = daConsulta(6, IDS.CATALOGO_1, PF(1));
    expect(buscar(bom)).toBe(bom);
    expect(buscar({ ...bom, horaInicio: '2026-10-01T12:00:00Z' })).toBeNull();
    expect(buscar({ ...bom, roleUserId: 'outro' })).toBeNull();
    expect(buscar({ ...bom, statusNome: 'Cancelado' })).toBeNull();
    expect(buscar(bom, true)).toBeNull();
    expect(buscar({ ...bom, isRetoque: true }, true)).toBeTruthy();
  });
});

describe('origem de cada procedimento no retorno reaberto', () => {
  it('o segundo registro leva a origem dele, não a do primeiro', async () => {
    const iniciados = await reabrirEConcluir(() => historico);
    expect(iniciados.map((e) => [e.body.catalogoProcedimentoSaudeId, e.body.procedimentoFeitoOrigemId])).toEqual([
      [IDS.CATALOGO_1, PF(1)],
      [IDS.CATALOGO_2, PF(2)],
    ]);
    expect(screen.queryByText(/foi ligado ao atendimento mais recente/)).toBeNull();
  }, TIMEOUT);

  it('com mais de um atendimento possível: usa o mais recente e avisa', async () => {
    const iniciados = await reabrirEConcluir(() => [...historico, feito(3, IDS.CATALOGO_2, 20)]);
    expect(iniciados[1].body.procedimentoFeitoOrigemId).toBe(PF(3));
    expect(screen.getByText(/Preenchimento: o retorno foi ligado ao atendimento mais recente, de 20\/09\/2026/)).toBeTruthy();
  }, TIMEOUT);
});

describe('resolverOrigens', () => {
  const linhas = [
    { itemId: 'i-1', catalogoProcedimentoSaudeId: IDS.CATALOGO_1 },
    { itemId: 'i-2', catalogoProcedimentoSaudeId: IDS.CATALOGO_2 },
  ];
  const origens = (r) => r.linhas.map((l) => l.procedimentoFeitoOrigemId);

  it('a escolha lembrada na aba vence o mais recente, sem dúvida', () => {
    lembrarOrigens([{ itemId: 'i-2', procedimentoFeitoOrigemId: PF(2) }]);
    const r = resolverOrigens({ linhas, procedimentos: [...historico, feito(3, IDS.CATALOGO_2, 20)], origemDaConsulta: PF(1) });
    expect(origens(r)).toEqual([PF(1), PF(2)]);
    expect(r.emDuvida).toEqual([]);
  });

  it('o item do plano vence o catálogo', () => {
    const r = resolverOrigens({
      linhas: [linhas[0], { ...linhas[1], planejamentoItemId: 'pi-2' }],
      procedimentos: [feito(1, IDS.CATALOGO_1, 10), feito(2, IDS.CATALOGO_2, 10, { planejamentoItemId: 'pi-2' }), feito(3, IDS.CATALOGO_2, 20)],
      origemDaConsulta: PF(1),
    });
    expect(origens(r)).toEqual([PF(1), PF(2)]);
  });

  it('ignora retorno, cancelado e o que nasceu nesta consulta; sem opção, a linha fica como veio', () => {
    const r = resolverOrigens({
      linhas,
      procedimentos: [
        feito(1, IDS.CATALOGO_1, 10),
        feito(3, IDS.CATALOGO_2, 20, { procedimentoFeitoOrigemId: PF(1) }),
        feito(4, IDS.CATALOGO_2, 21, { statusNome: 'Cancelado' }),
        feito(5, IDS.CATALOGO_2, 22, { atendimentoId: ATENDIMENTO_ID }),
      ],
      origemDaConsulta: PF(1),
      atendimentoId: ATENDIMENTO_ID,
    });
    expect(r.linhas[1]).toBe(linhas[1]);
  });

  it('dois atendimentos do mesmo procedimento não recebem a mesma origem', () => {
    const r = resolverOrigens({
      linhas: [linhas[0], { itemId: 'i-3', catalogoProcedimentoSaudeId: IDS.CATALOGO_1 }],
      procedimentos: [feito(1, IDS.CATALOGO_1, 10), feito(3, IDS.CATALOGO_1, 20)],
      origemDaConsulta: PF(1),
    });
    expect(origens(r)).toEqual([PF(1), PF(3)]);
  });
});
