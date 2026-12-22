/**
 * Card 19: "Iniciar" num item do plano, dentro da consulta, troca a sessão inteira pelo item (PUT /itens/plano).
 * Com procedimento feito à mão na consulta, a tela pergunta antes e lista o que será apagado; "Voltar" não grava
 * nada e a confirmação grava uma vez. Sem nada a apagar, segue direto.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS } from '../encerrar/cenariosEncerrar.js';
import { limparMidia } from '../encerrar/ambienteMidia.js';
import {
  ATENDIMENTO_ID,
  TIMEOUT,
  assentarMuito,
  clicarBotao,
  consultaDto,
  escritasDe,
  iniciarPeloPaciente,
  montarApp,
} from './appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

const ITEM_AVULSO = 'a0000000-0000-4000-8000-000000000001';
const ITEM_NOVO = 'a0000000-0000-4000-8000-000000000002';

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

const itemDto = (extras) => ({
  ordem: 1,
  agendaId: null,
  agendaTipoProcedimentoCodigo: null,
  agendaProcedimentoFeitoOrigemId: null,
  nomeLivre: null,
  observacaoExecucao: null,
  orientacoes: null,
  planejamentoItemId: null,
  ...extras,
});

const avulso = itemDto({
  id: ITEM_AVULSO,
  catalogoProcedimentoSaudeId: IDS.CATALOGO_2,
  procedimentoNome: 'Preenchimento labial',
});

/** A descrição que a pessoa digita no Procedimento é da consulta (AtendimentoDTO.observacaoExecucao), não do item. */
const DESCRICAO = '1 ml no lábio superior';

const doPlano = itemDto({
  id: ITEM_NOVO,
  catalogoProcedimentoSaudeId: IDS.CATALOGO_1,
  procedimentoNome: 'Toxina botulínica',
  planejamentoItemId: IDS.PLANO_ITEM_1,
});

async function naAbaDoPlano({ itens, fotos = [], marcacoesDoMapa = [], observacaoExecucao = null }) {
  const estado = { dto: consultaDto({ itens, fotos, observacaoExecucao }) };
  const srv = await montarApp({
    rotas: [
      ['POST', /^\/api\/v1\/atendimentos$/, () => estado.dto],
      ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => estado.dto],
      ['GET', /^\/api\/v1\/atendimentos\/[^/]+\/itens\/[^/]+\/mapa$/, () =>
        (marcacoesDoMapa.length > 0
          ? { mapaId: 'm-1', atendimentoItemId: ITEM_AVULSO, fotoGaleriaIdPorVista: {}, marcacoes: marcacoesDoMapa }
          : { status: 204, corpo: null })],
      ['PUT', /\/itens\/plano$/, () => {
        // Como o servidor: os itens saem, as fotos ficam sem item e a descrição da consulta não é tocada.
        estado.dto = consultaDto({
          itens: [doPlano],
          fotos: fotos.map((f) => ({ ...f, atendimentoItemId: null })),
          observacaoExecucao,
        });
        return estado.dto;
      }],
      ['GET', /^\/api\/v1\/planejamentos$/, () => [plano]],
      ['GET', /^\/api\/v1\/planejamentos\/[^/]+$/, () => plano],
      ['GET', /^\/api\/v1\/procedimentos\/paciente\/[^/]+$/, () => ({})],
    ],
  });
  await iniciarPeloPaciente();
  await assentarMuito();
  clicarBotao(/(^|sessões)Planejamento/);
  await assentarMuito();
  return srv;
}

const putsDoPlano = (srv) => escritasDe(srv, 'PUT', /\/itens\/plano$/);

describe('usar item do plano pede confirmação quando apaga algo da consulta (card 19)', () => {
  afterEach(() => {
    limparMidia();
    limparAmbienteSnapshot();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('com procedimento feito à mão: pergunta com o que será apagado; "Voltar" não grava; confirmar grava uma vez', async () => {
    const srv = await naAbaDoPlano({
      itens: [avulso],
      fotos: [{ id: 'f-1', atendimentoItemId: ITEM_AVULSO, tipoFotoCodigo: 'ANTES', arquivoAtualizadoEm: null }],
      marcacoesDoMapa: [{ anguloFotoCodigo: 'frontal', tipoGeometria: 'ponto', vertices: [{ ordem: 1, posX: 0.5, posY: 0.5 }] }],
      observacaoExecucao: DESCRICAO,
    });

    clicarBotao(/^Iniciar$/);
    await assentarMuito(6);

    expect(screen.getByText('Usar item do plano?')).toBeTruthy();
    const lista = screen.getByTestId('usar-plano-perdas');
    // A descrição é da consulta: não aparece como apagada, e a pergunta diz que ela continua.
    expect(lista.textContent).toBe('•Preenchimento labial, com mapa de aplicação');
    expect(screen.getByText('A descrição e a foto já tirada continuam na consulta.')).toBeTruthy();
    expect(putsDoPlano(srv)).toHaveLength(0);

    // A tela dos planos também tem um "Voltar": o da pergunta é o de dentro da janela.
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Voltar' }));
    await assentarMuito();
    // A janela leva 150 ms para sair da tela.
    await waitFor(() => expect(screen.queryByText('Usar item do plano?')).toBeNull());
    expect(putsDoPlano(srv)).toHaveLength(0);

    clicarBotao(/^Iniciar$/);
    await assentarMuito(6);
    const confirmar = screen.getByRole('button', { name: 'Usar item do plano' });
    fireEvent.click(confirmar);
    fireEvent.click(confirmar);
    await assentarMuito(6);

    const put = putsDoPlano(srv);
    expect(put).toHaveLength(1);
    expect(put[0].body).toMatchObject({ planejamentoItemId: IDS.PLANO_ITEM_1 });
    // A troca não apaga nem muda a descrição da consulta: se a tela a regrava, é com o mesmo texto.
    const descricoesGravadas = srv.escritasConsulta
      .filter((e) => e.body && Object.hasOwn(e.body, 'observacaoExecucao'))
      .map((e) => e.body.observacaoExecucao);
    expect(descricoesGravadas.every((texto) => texto === DESCRICAO)).toBe(true);
    await waitFor(() => expect(screen.queryByText('Usar item do plano?')).toBeNull());
    expect(screen.getByText('Procedimento "Toxina botulínica" selecionado para o atendimento.')).toBeTruthy();
  }, TIMEOUT);

  it('consulta sem procedimento: troca direto, sem pergunta', async () => {
    const srv = await naAbaDoPlano({ itens: [] });

    clicarBotao(/^Iniciar$/);
    await assentarMuito(6);

    expect(screen.queryByText('Usar item do plano?')).toBeNull();
    expect(putsDoPlano(srv)).toHaveLength(1);
    expect(screen.getByText('Procedimento "Toxina botulínica" selecionado para o atendimento.')).toBeTruthy();
  }, TIMEOUT);
});
