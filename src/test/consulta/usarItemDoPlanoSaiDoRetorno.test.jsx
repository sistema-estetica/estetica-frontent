/**
 * Item normal do plano usado no meio de um retorno: a consulta deixa de ser retorno (tipo, origem e agenda) e volta a
 * pedir o termo do procedimento. Durante o retorno sem retoque, o hub não busca termo nem mostra aviso da origem.
 */
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS, agendaDto } from '../encerrar/cenariosEncerrar.js';
import {
  ATENDIMENTO_ID,
  TIMEOUT,
  assentarMuito,
  clicarBotao,
  consultaDto,
  escritasDe,
  iniciarPelaAgenda,
  montarApp,
} from './appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

const PF_ORIGEM = '99999999-9999-4999-8999-999999999991';

const plano = {
  id: IDS.PLANO_1,
  titulo: 'Rejuvenescimento facial',
  statusCodigo: 'ATIVO',
  statusNome: 'Ativo',
  criadoEm: '2026-09-01T13:00:00.000Z',
  valorTotal: 1500,
  progresso: 0,
  itens: [
    {
      id: IDS.PLANO_ITEM_1,
      planejamentoItemId: IDS.PLANO_ITEM_1,
      planejamentoId: IDS.PLANO_1,
      catalogoProcedimentoSaudeId: IDS.CATALOGO_1,
      catalogoNome: 'Toxina botulínica',
      statusItem: 'PENDENTE',
      statusItemNome: 'Pendente',
      valorOrcado: 1500,
      sessoes: [],
    },
  ],
};

describe('item normal do plano durante o retorno', () => {
  afterEach(() => {
    limparAmbienteSnapshot();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('hub do retorno não pergunta termo; depois da troca a consulta é comum e o termo volta a ser conferido', async () => {
    const agendas = [
      agendaDto({
        id: IDS.AGENDA_1,
        tipoCodigo: 'retorno',
        tipoNome: 'Retorno',
        catalogoId: IDS.CATALOGO_2,
        catalogoNome: 'Preenchimento labial',
      }),
    ];
    const estado = {
      dto: consultaDto({
        agendaPrincipalId: IDS.AGENDA_1,
        tipoProcedimentoCodigo: 'retorno',
        procedimentoFeitoOrigemId: PF_ORIGEM,
        itens: [{
          id: 'i-1', ordem: 1, agendaId: IDS.AGENDA_1, agendaTipoProcedimentoCodigo: 'retorno',
          catalogoProcedimentoSaudeId: IDS.CATALOGO_2, procedimentoNome: 'Preenchimento labial',
        }],
      }),
    };
    const resolver = [];
    const srv = await montarApp({
      agendas,
      rotas: [
        ['POST', /^\/api\/v1\/atendimentos$/, () => estado.dto],
        ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => estado.dto],
        ['PUT', /\/itens\/plano$/, () => {
          estado.dto = consultaDto({
            itens: [{
              id: 'i-2', ordem: 1, agendaId: null, planejamentoItemId: IDS.PLANO_ITEM_1,
              catalogoProcedimentoSaudeId: IDS.CATALOGO_1, procedimentoNome: 'Toxina botulínica',
            }],
          });
          return estado.dto;
        }],
        ['GET', /^\/api\/v1\/termos\/resolucao/, (req) => {
          resolver.push(req);
          return { faltantes: [], procedimentosSemVinculo: [{ id: 'x', nome: 'x' }] };
        }],
        ['GET', /^\/api\/v1\/planejamentos$/, () => [plano]],
        ['GET', /^\/api\/v1\/planejamentos\/[^/]+$/, () => plano],
        ['GET', /^\/api\/v1\/procedimentos\/paciente\/[^/]+$/, () => ({})],
      ],
    });
    await iniciarPelaAgenda();
    await assentarMuito();
    clicarBotao(/Voltar ao hub/);
    await assentarMuito();
    expect(screen.queryAllByText(/Retorno em andamento/).length).toBeGreaterThan(0);
    expect(resolver).toHaveLength(0);
    expect(screen.queryByText('Este procedimento não exige termo vinculado.')).toBeNull();

    clicarBotao(/(^|sessões)Planejamento/);
    await assentarMuito();
    clicarBotao(/^Iniciar$/);
    await assentarMuito(6);
    const confirmar = screen.queryByRole('button', { name: 'Usar item do plano' });
    if (confirmar) clicarBotao('Usar item do plano');
    await assentarMuito(6);

    expect(escritasDe(srv, 'PUT', /\/itens\/plano$/)[0].body).toMatchObject({ planejamentoItemId: IDS.PLANO_ITEM_1 });
    expect(screen.queryAllByText(/Retorno em andamento/)).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Concluir retorno/i })).toBeNull();
    expect(resolver.length).toBeGreaterThan(0);
  }, TIMEOUT);
});
