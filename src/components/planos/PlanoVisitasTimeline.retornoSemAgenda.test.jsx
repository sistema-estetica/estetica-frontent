/**
 * Atendimento sem agendamento nunca gera agenda (regra de 03/12/2026). O retorno de um item do plano feito sem
 * agendamento não tem sessão na agenda: a visita "Retorno Clínico" da linha do tempo nasce do próprio registro.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { PlanoVisitasTimeline } from './PlanoVisitasTimeline.jsx';

vi.mock('../../contexts/OrgContext.jsx', () => ({
  useAgoraDaClinica: () => ({ hojeIso: '2026-11-10', fuso: 'America/Sao_Paulo' }),
  useOrg: () => ({ currentOrg: { id: 'org-1' } }),
}));

vi.mock('../patients/galeria/GaleriaMapaThumb.jsx', () => ({
  GaleriaMapaThumb: () => <div data-testid="galeria-mapa-thumb" />,
}));

function plano(sessoesExtras = []) {
  return {
    id: 'plano-1',
    criadoEm: '2026-10-20T10:00:00Z',
    itens: [
      {
        id: 'item-1',
        catalogoNome: 'Infiltração',
        statusItem: 'finalizado',
        procedimentoFeitoId: 'pf-pai',
        sessoes: [
          {
            tipoProcedimentoCodigo: 'procedimento',
            dataAgendamento: '2026-10-25',
            horaInicio: '10:00',
            statusCodigo: 'realizado',
            agendaId: 'agenda-pai',
            procedimentoFeitoId: 'pf-pai',
          },
          ...sessoesExtras,
        ],
      },
    ],
  };
}

const pfPai = {
  id: 'pf-pai',
  planejamentoItemId: 'item-1',
  agendaId: 'agenda-pai',
  statusCodigo: 'finalizado',
  criadoEm: '2026-10-25T13:00:00Z',
};
const pfRetornoSemAgenda = {
  id: 'pf-ret',
  planejamentoItemId: 'item-1',
  procedimentoFeitoOrigemId: 'pf-pai',
  agendaId: null,
  statusCodigo: 'finalizado',
  criadoEm: '2026-11-05T14:30:00Z',
  horaInicio: '2026-11-05T14:30:00Z',
};

const pfSegundoRetornoNoMesmoDia = {
  ...pfRetornoSemAgenda,
  id: 'pf-ret-2',
  criadoEm: '2026-11-05T16:00:00Z',
  horaInicio: '2026-11-05T16:00:00Z',
};

describe('linha do tempo do plano: retorno feito sem agendamento', () => {
  it('sem sessão de retorno na agenda, o registro do retorno vira a visita "Retorno Clínico" no dia em que foi feito', () => {
    render(<PlanoVisitasTimeline plano={plano()} procedimentosFeitos={[pfPai, pfRetornoSemAgenda]} />);

    expect(screen.getByText(/Retorno Clínico · Infiltração/)).toBeInTheDocument();
    expect(screen.getByText(/0?5 de nov/i)).toBeInTheDocument();
  });

  it('retorno com agenda continua contando uma vez só (o registro com agenda não gera visita extra)', () => {
    const sessaoRetorno = {
      tipoProcedimentoCodigo: 'retorno',
      dataAgendamento: '2026-11-05',
      horaInicio: '11:30',
      statusCodigo: 'realizado',
      agendaId: 'agenda-ret',
      procedimentoFeitoId: 'pf-ret',
    };
    render(
      <PlanoVisitasTimeline
        plano={plano([sessaoRetorno])}
        procedimentosFeitos={[pfPai, { ...pfRetornoSemAgenda, agendaId: 'agenda-ret' }]}
      />,
    );

    expect(screen.getAllByText(/Retorno Clínico · Infiltração/)).toHaveLength(1);
  });

  it('dois retornos do mesmo procedimento no mesmo dia, sem agendamento, são duas visitas', () => {
    render(
      <PlanoVisitasTimeline
        plano={plano()}
        procedimentosFeitos={[pfPai, pfRetornoSemAgenda, pfSegundoRetornoNoMesmoDia]}
      />,
    );

    expect(screen.getAllByText(/Retorno Clínico · Infiltração/)).toHaveLength(2);
  });

  it('a visita montada pelas fotos do retorno vale por UM retorno do dia, não esconde o segundo nem repete o primeiro', () => {
    const fotoDoRetorno = { id: 'foto-1', dataISO: '2026-11-05', registradoEm: '2026-11-05T14:31:00Z' };
    const fotos = { 'item-1_retorno': [fotoDoRetorno] };

    const { unmount } = render(
      <PlanoVisitasTimeline
        plano={plano()}
        fotosPorPlanejamentoItemId={fotos}
        procedimentosFeitos={[pfPai, pfRetornoSemAgenda]}
      />,
    );
    expect(screen.getAllByText(/Retorno Clínico · Infiltração/)).toHaveLength(1);
    unmount();

    render(
      <PlanoVisitasTimeline
        plano={plano()}
        fotosPorPlanejamentoItemId={fotos}
        procedimentosFeitos={[pfPai, pfRetornoSemAgenda, pfSegundoRetornoNoMesmoDia]}
      />,
    );
    expect(screen.getAllByText(/Retorno Clínico · Infiltração/)).toHaveLength(2);
  });

  it('quando o servidor já manda a sessão do retorno sem agenda, o registro não vira visita repetida', () => {
    const sessaoDoServidor = (pfId, hora) => ({
      agendaId: null,
      tipoProcedimentoCodigo: 'retorno',
      dataAgendamento: '2026-11-05',
      horaInicio: hora,
      statusCodigo: 'realizado',
      procedimentoFeitoId: pfId,
    });

    const { unmount } = render(
      <PlanoVisitasTimeline
        plano={plano([sessaoDoServidor('pf-ret', '11:30:00')])}
        procedimentosFeitos={[pfPai, pfRetornoSemAgenda]}
      />,
    );
    expect(screen.getAllByText(/Retorno Clínico · Infiltração/)).toHaveLength(1);
    unmount();

    render(
      <PlanoVisitasTimeline
        plano={plano([sessaoDoServidor('pf-ret', '11:30:00'), sessaoDoServidor('pf-ret-2', '13:00:00')])}
        procedimentosFeitos={[pfPai, pfRetornoSemAgenda, pfSegundoRetornoNoMesmoDia]}
      />,
    );
    expect(screen.getAllByText(/Retorno Clínico · Infiltração/)).toHaveLength(2);
  });

  it('sem nenhum retorno registrado não aparece visita de retorno', () => {
    render(<PlanoVisitasTimeline plano={plano()} procedimentosFeitos={[pfPai]} />);

    expect(screen.queryByText(/Retorno Clínico/)).toBeNull();
  });
});
