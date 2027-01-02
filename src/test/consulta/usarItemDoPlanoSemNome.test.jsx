/** Plano aberto antes do catálogo: "Iniciar" leva para a consulta o nome que o servidor devolve, não "Procedimento". */
import { screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS, agendaDto } from '../encerrar/cenariosEncerrar.js';
import { ATENDIMENTO_ID, TIMEOUT, assentarMuito, clicarBotao, consultaDto, iniciarPelaAgenda, montarApp } from './appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

afterEach(() => {
  limparAmbienteSnapshot();
  sessionStorage.clear();
  localStorage.clear();
});

it('usa o nome do servidor quando o catálogo da tela não chegou', async () => {
  const plano = {
    id: IDS.PLANO_1, titulo: 'Plano', statusCodigo: 'ATIVO', statusNome: 'Ativo', criadoEm: '2026-09-01T13:00:00.000Z',
    itens: [{
      id: IDS.PLANO_ITEM_1, planejamentoItemId: IDS.PLANO_ITEM_1, planejamentoId: IDS.PLANO_1,
      catalogoProcedimentoSaudeId: IDS.CATALOGO_1, statusItem: 'PENDENTE', statusItemNome: 'Pendente', sessoes: [],
    }],
  };
  const estado = { dto: consultaDto({ agendaPrincipalId: IDS.AGENDA_1, itens: [{ id: 'i-1', ordem: 1, agendaId: IDS.AGENDA_1 }] }) };
  await montarApp({
    agendas: [agendaDto({ id: IDS.AGENDA_1, tipoCodigo: 'consulta', tipoNome: 'Consulta' })],
    rotas: [
      ['GET', /^\/api\/v1\/clinica\/procedimentos$/, () => []],
      ['POST', /^\/api\/v1\/atendimentos$/, () => estado.dto],
      ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_ID}$`), () => estado.dto],
      ['PUT', /\/itens\/plano$/, () => {
        estado.dto = consultaDto({
          itens: [{
            id: 'i-2', ordem: 1, agendaId: null, planejamentoItemId: IDS.PLANO_ITEM_1,
            catalogoProcedimentoSaudeId: IDS.CATALOGO_1, procedimentoNome: 'Toxina do servidor',
          }],
        });
        return estado.dto;
      }],
      ['GET', /^\/api\/v1\/planejamentos$/, () => [plano]],
      ['GET', /^\/api\/v1\/planejamentos\/[^/]+$/, () => plano],
      ['GET', /^\/api\/v1\/procedimentos\/paciente\/[^/]+$/, () => ({})],
    ],
  });
  await iniciarPelaAgenda();
  await assentarMuito();
  clicarBotao(/(^|sessões)Planejamento/);
  await assentarMuito();
  clicarBotao(/^Iniciar$/);
  await assentarMuito(6);
  if (screen.queryByRole('button', { name: 'Usar item do plano' })) clicarBotao('Usar item do plano');
  await assentarMuito(4);
  expect(screen.getByText(/Procedimento "Toxina do servidor" selecionado/)).toBeInTheDocument();
}, TIMEOUT);
