/** Cancelar um procedimento pela agenda avisa do retorno ligado e só o cancela se a pessoa marcar. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS, agendaDto } from '../encerrar/cenariosEncerrar.js';
import { TIMEOUT, assentarMuito, montarApp } from '../consulta/appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('../consulta/canalAvisosTeste.jsx')).avisosProviderFalso());

const ITEM = 'd0000000-0000-4000-8000-000000000001';
const ITEM_2 = 'd0000000-0000-4000-8000-000000000002';
const pai = agendaDto({ id: 'pai', planejamentoItemId: ITEM });
const pai2 = agendaDto({
  id: 'pai-2', planejamentoItemId: ITEM_2, horaInicio: '11:00:00', horaFim: '12:00:00', catalogoNome: 'Bioestimulador',
});
const retorno = (extras = {}) =>
  agendaDto({
    id: 'ret', planejamentoItemId: ITEM, data: '2026-12-10', tipoCodigo: 'retorno', tipoNome: 'Retorno', catalogoId: null, catalogoNome: null, ...extras,
  });

const AGENDAS = /^\/api\/v1\/agendas\/(by-range|by-date)$/;
const AVISO = 'Retorno vinculado detectado';

async function abrirCancelamento(agendas, { falharBusca = false } = {}) {
  const cancelados = [];
  const srv = await montarApp({
    view: 'agenda',
    rotas: [
      ['GET', AGENDAS, ({ query }) => {
        const q = new URLSearchParams(query);
        const de = q.get('start') || q.get('date');
        const ate = q.get('end') || q.get('date');
        if (falharBusca && q.get('excluirCancelado')) return { status: 500, corpo: {} };
        return agendas.filter((a) => a.dataAgendamento >= de && a.dataAgendamento <= ate);
      }],
      ['GET', /^\/api\/v1\/motivos-cancelamento$/, () => [{ motivoCancelamentoId: 'm-1', codigo: 'paciente_desistiu', nome: 'Paciente desistiu', ativo: true }]],
      ['PATCH', /^\/api\/v1\/agendas\/[^/]+\/cancelar$/, ({ path, body }) => {
        cancelados.push([path.split('/')[4], body]);
        return {};
      }],
    ],
  });
  await assentarMuito(8);
  fireEvent.click(screen.getAllByRole('button', { name: /^Cancelar/ })[0]);
  await assentarMuito(8);
  expect(screen.getByRole('heading', { name: 'Cancelar agendamento' })).toBeInTheDocument();
  return { srv, cancelados };
}

async function confirmar() {
  fireEvent.click(screen.getByLabelText('Paciente desistiu'));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }));
  await assentarMuito(8);
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Cancelar agendamento' })).toBeNull());
}

beforeAll(() => {
  Element.prototype.scrollTo = () => {};
});

afterEach(() => {
  limparAmbienteSnapshot();
  sessionStorage.clear();
  localStorage.clear();
});

describe('cancelar pela agenda com retorno ligado', () => {
  it('avisa, mesmo com o retorno dois meses à frente, e sem marcar cancela só o procedimento', async () => {
    const { cancelados } = await abrirCancelamento([pai, retorno()]);
    expect(screen.getByText(AVISO)).toBeInTheDocument();
    expect(screen.getByText(/1 retorno agendado/)).toBeInTheDocument();
    await confirmar();
    expect(cancelados.map(([id]) => id)).toEqual(['pai']);
  }, TIMEOUT);

  it('marcando, cancela o procedimento e depois o retorno, com o mesmo motivo', async () => {
    const { cancelados } = await abrirCancelamento([pai, retorno()]);
    fireEvent.click(screen.getByRole('checkbox', { name: /Cancelar também/ }));
    await confirmar();
    expect(cancelados).toEqual([
      ['pai', { motivoCancelamentoId: 'm-1' }],
      ['ret', { motivoCancelamentoId: 'm-1' }],
    ]);
  }, TIMEOUT);

  it('grupo: avisa do retorno do segundo procedimento e cancela tudo se marcado', async () => {
    const { cancelados } = await abrirCancelamento([pai, pai2, retorno({ planejamentoItemId: ITEM_2 })]);
    fireEvent.click(screen.getByRole('checkbox', { name: /Cancelar também/ }));
    await confirmar();
    expect(cancelados.map(([id]) => id)).toEqual(['pai', 'pai-2', 'ret']);
  }, TIMEOUT);

  it('não avisa de retorno de outro item, já fechado ou de sessão já realizada', async () => {
    await abrirCancelamento([
      pai,
      retorno({ id: 'r1', planejamentoItemId: ITEM_2 }),
      retorno({ id: 'r2', status: 'realizado' }),
      retorno({ id: 'r3', status: 'reagendado' }),
      retorno({ id: 'r4', procedimentoFeitoOrigemId: IDS.PACIENTE }),
    ]);
    expect(screen.queryByText(AVISO)).toBeNull();
  }, TIMEOUT);

  it('cancelar o próprio retorno não fala de retorno vinculado', async () => {
    await abrirCancelamento([retorno({ id: 'r0', data: '2026-10-06' }), retorno()]);
    expect(screen.queryByText(AVISO)).toBeNull();
  }, TIMEOUT);

  it('se a busca falhar, diz que não conferiu e ainda deixa cancelar', async () => {
    const { cancelados } = await abrirCancelamento([pai, retorno()], { falharBusca: true });
    expect(screen.getByText(/Não foi possível conferir se há retorno/)).toBeInTheDocument();
    await confirmar();
    expect(cancelados.map(([id]) => id)).toEqual(['pai']);
  }, TIMEOUT);
});
