/**
 * Item 3 (lacuna do Step4LGPD): com a aba Termos aberta DENTRO da consulta, o GET /termos/resolucao
 * feito pelo Step3Termos (Step4LGPD.jsx) leva `atendimentoId` da consulta. Fora da consulta não leva.
 */
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS, agendaDto } from '../encerrar/cenariosEncerrar.js';
import { limparMidia } from '../encerrar/ambienteMidia.js';
import {
  ATENDIMENTO_ID,
  TIMEOUT,
  assentarMuito,
  clicarBotao,
  consultaDto,
  iniciarPeloPaciente,
  montarApp,
} from './appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

const ITEM_TOXINA = {
  id: 'i-1',
  ordem: 0,
  agendaId: null,
  agendaTipoProcedimentoCodigo: null,
  agendaProcedimentoFeitoOrigemId: null,
  catalogoProcedimentoSaudeId: IDS.CATALOGO_1,
  procedimentoNome: 'Toxina botulínica',
  planejamentoItemId: null,
  nomeLivre: null,
  observacaoExecucao: null,
  orientacoes: null,
};

describe('aba Termos (Step4LGPD) leva o atendimentoId na resolução', () => {
  afterEach(() => {
    limparMidia();
    limparAmbienteSnapshot();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('dentro da consulta, ao abrir a aba Termos: toda chamada a /termos/resolucao leva o atendimentoId', async () => {
    const consultas = [];
    const estado = { dto: consultaDto({ agendaPrincipalId: IDS.AGENDA_1, itens: [ITEM_TOXINA], termos: [] }) };
    await montarApp({
      agendas: [agendaDto({ id: IDS.AGENDA_1 })],
      rotas: [
        ['POST', /^\/api\/v1\/atendimentos$/, () => estado.dto],
        ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => estado.dto],
        ['GET', /^\/api\/v1\/termos\/resolucao$/, ({ query }) => {
          consultas.push(new URLSearchParams(query));
          return { faltantes: [], termosExigidos: [], procedimentosSemVinculo: [] };
        }],
      ],
    });
    await iniciarPeloPaciente();
    await assentarMuito();
    consultas.length = 0;
    clicarBotao(/Termos/);
    await assentarMuito();
    expect(screen.queryAllByText('Voltar ao hub').length).toBeGreaterThan(0);
    expect(consultas.length).toBeGreaterThan(0);
    expect(consultas.filter((q) => q.get('atendimentoId') !== ATENDIMENTO_ID)).toHaveLength(0);
  }, TIMEOUT);

  it('fora da consulta: nenhuma chamada leva atendimentoId', async () => {
    const consultas = [];
    await montarApp({
      agendas: [agendaDto({ id: IDS.AGENDA_1 })],
      rotas: [
        ['GET', /^\/api\/v1\/termos\/resolucao$/, ({ query }) => {
          consultas.push(new URLSearchParams(query));
          return { faltantes: [], termosExigidos: [], procedimentosSemVinculo: [] };
        }],
      ],
    });
    await assentarMuito();
    expect(consultas.filter((q) => q.has('atendimentoId'))).toHaveLength(0);
  }, TIMEOUT);

  it('aba Termos envia planejamentoItemIds quando o item vem de plano ativo', async () => {
    const consultas = [];
    const itemPlano = { ...ITEM_TOXINA, id: 'i-plano', planejamentoItemId: 'plan-item-1' };
    const estado = { dto: consultaDto({ agendaPrincipalId: IDS.AGENDA_1, itens: [itemPlano], termos: [] }) };
    await montarApp({
      agendas: [agendaDto({ id: IDS.AGENDA_1 })],
      rotas: [
        ['POST', /^\/api\/v1\/atendimentos$/, () => estado.dto],
        ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => estado.dto],
        ['GET', /^\/api\/v1\/termos\/resolucao$/, ({ query }) => {
          consultas.push(new URLSearchParams(query));
          return { faltantes: [], termosExigidos: [], procedimentosSemVinculo: [] };
        }],
      ],
    });
    await iniciarPeloPaciente();
    await assentarMuito();
    consultas.length = 0;
    clicarBotao(/Termos/);
    await assentarMuito();
    expect(consultas.length).toBeGreaterThan(0);
    expect(consultas.some((q) => q.get('planejamentoItemIds') === 'plan-item-1')).toBe(true);
  }, TIMEOUT);

  it('caso misto [Plano + Extra do mesmo catálogo] dispara checagem avulsa sem planejamentoItemIds na aba Termos', async () => {
    const consultas = [];
    const itemPlano = { ...ITEM_TOXINA, id: 'i-plano', ordem: 0, planejamentoItemId: 'plan-item-1' };
    const itemExtra = { ...ITEM_TOXINA, id: IDS.CATALOGO_1, ordem: 1, planejamentoItemId: null };
    const estado = {
      dto: consultaDto({ agendaPrincipalId: IDS.AGENDA_1, itens: [itemPlano, itemExtra], termos: [] }),
    };
    await montarApp({
      agendas: [agendaDto({ id: IDS.AGENDA_1 })],
      rotas: [
        ['POST', /^\/api\/v1\/atendimentos$/, () => estado.dto],
        ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => estado.dto],
        ['GET', /^\/api\/v1\/termos\/resolucao$/, ({ query }) => {
          const q = new URLSearchParams(query);
          consultas.push(q);
          if (!q.has('planejamentoItemIds')) {
            return {
              faltantes: [{ termoId: 'termo-extra', titulo: 'Termo Toxina' }],
              termosExigidos: [{ termoId: 'termo-extra', titulo: 'Termo Toxina', vigente: false, status: 'AUSENTE' }],
              procedimentosSemVinculo: [],
            };
          }
          return {
            faltantes: [],
            termosExigidos: [{ termoId: 'termo-extra', titulo: 'Termo Toxina', vigente: true, status: 'VIGENTE' }],
            procedimentosSemVinculo: [],
          };
        }],
      ],
    });
    await iniciarPeloPaciente();
    await assentarMuito();
    consultas.length = 0;
    clicarBotao(/Termos/);
    await assentarMuito();
    expect(consultas.some((q) => q.get('planejamentoItemIds') === 'plan-item-1')).toBe(true);
    expect(
      consultas.some(
        (q) =>
          !q.has('planejamentoItemIds') &&
          q.getAll('catalogoProcedimentoSaudeIds').includes(IDS.CATALOGO_1),
      ),
    ).toBe(true);
  }, TIMEOUT);
});
