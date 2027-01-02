import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import '@testing-library/jest-dom';
import { ConfirmacaoPublicaPage } from './ConfirmacaoPublicaPage.jsx';

const buscar = vi.hoisted(() => vi.fn());
const responder = vi.hoisted(() => vi.fn());

vi.mock('../../services/api.js', () => ({
  confirmacaoPublicaApi: { buscar, responder },
  getApiErrorToastMessage: (_e, fallback) => fallback,
}));

describe('ConfirmacaoPublicaPage — valores de calendário', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/confirmar/tok-1');
  });

  afterEach(() => {
    buscar.mockReset();
    window.history.pushState({}, '', '/');
  });

  it('mostra dataAgendamento ISO e horaInicio como vieram, sem converter fuso', async () => {
    buscar.mockResolvedValue({
      status: 'aguardando',
      pacienteNome: 'Ana',
      dataAgendamento: '2026-10-01',
      horaInicio: '21:30:00',
      fusoHorario: 'America/Rio_Branco',
    });
    render(<ConfirmacaoPublicaPage />);
    expect(await screen.findByText('01/10/2026')).toBeInTheDocument();
    expect(screen.getByText('21:30')).toBeInTheDocument();
    expect(buscar).toHaveBeenCalledWith('tok-1');
  });

  it('aceita dataAgendamento já em dd/MM/yyyy', async () => {
    buscar.mockResolvedValue({
      status: 'aguardando',
      pacienteNome: 'Ana',
      dataAgendamento: '31/12/2026',
      horaInicio: '08:00',
    });
    render(<ConfirmacaoPublicaPage />);
    expect(await screen.findByText('31/12/2026')).toBeInTheDocument();
    expect(screen.getByText('08:00')).toBeInTheDocument();
  });
});

describe('ConfirmacaoPublicaPage — agendamento cancelado, remarcado ou realizado', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/c/tok-1');
  });

  afterEach(() => {
    buscar.mockReset();
    responder.mockReset();
    window.history.pushState({}, '', '/');
  });

  const aguardando = {
    status: 'aguardando',
    pacienteNome: 'Ana',
    dataAgendamento: '2026-10-01',
    horaInicio: '21:30:00',
  };

  it('link aberto depois do cancelamento: avisa e não oferece os botões', async () => {
    buscar.mockResolvedValue({ ...aguardando, agendamentoEncerrado: true });
    render(<ConfirmacaoPublicaPage />);
    expect(await screen.findByText('Esse agendamento não está mais ativo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sim, vou comparecer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Não vou conseguir' })).not.toBeInTheDocument();
  });

  it('agendamento ativo (ou servidor antigo, sem o campo): segue com os botões', async () => {
    buscar.mockResolvedValue(aguardando);
    render(<ConfirmacaoPublicaPage />);
    expect(await screen.findByRole('button', { name: 'Sim, vou comparecer' })).toBeInTheDocument();
    expect(screen.queryByText('Esse agendamento não está mais ativo')).not.toBeInTheDocument();
  });

  it('cancelado com a página já aberta: o toque é recusado (410) e a tela troca para o aviso', async () => {
    buscar.mockResolvedValueOnce(aguardando);
    buscar.mockResolvedValueOnce({ ...aguardando, agendamentoEncerrado: true });
    responder.mockRejectedValue(Object.assign(new Error('[HTTP 410]'), { status: 410 }));
    render(<ConfirmacaoPublicaPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, vou comparecer' }));
    expect(await screen.findByText('Esse agendamento não está mais ativo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sim, vou comparecer' })).not.toBeInTheDocument();
    expect(responder).toHaveBeenCalledWith('tok-1', 'confirmado');
  });
});
