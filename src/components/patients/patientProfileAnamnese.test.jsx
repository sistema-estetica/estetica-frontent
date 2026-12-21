import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  listPaciente: vi.fn(),
  getPaciente: vi.fn(),
  getFicha: vi.fn(),
  editPaciente: vi.fn(),
}));

const documentoViews = vi.hoisted(() => []);

vi.mock('../../services/api', () => ({
  anamneseApi: apiMocks,
}));

vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

vi.mock('../../contexts/useAviso.js', () => ({
  useAviso: () => {},
}));

vi.mock('../hooks/useFusoClinica.js', () => ({
  useFusoClinica: () => ({ fuso: 'America/Sao_Paulo' }),
}));

vi.mock('../anamnese/AnamneseDocumentoAssinadoView.jsx', () => ({
  AnamneseDocumentoView: (props) => {
    documentoViews.push(props);
    return (
      <div data-testid="anamnese-doc-view">
        {props.pacienteId}:{props.preenchimentoId}
      </div>
    );
  },
}));

import { AnamneseTab } from './patientProfileAnamnese.jsx';

describe('AnamneseTab — F4 (P1-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    documentoViews.length = 0;
    apiMocks.getPaciente.mockResolvedValue({});
    apiMocks.getFicha.mockResolvedValue(null);
  });

  it('com anamnese assinada + pedido pendente em branco: exibe a assinada e mostra banner informativo sem botão morto', async () => {
    apiMocks.listPaciente.mockResolvedValue([
      {
        id: 'pedido-em-branco',
        anamneseId: 'tpl-1',
        anamneseNome: 'Anamnese Facial',
        status: 'aguardando_paciente',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 0,
        dataHora: '2026-12-20T15:00:00Z',
      },
      {
        id: 'assinada-1',
        anamneseId: 'tpl-1',
        anamneseNome: 'Anamnese Facial',
        status: 'finalizada',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 8,
        assinaturaPaciente: 'data:image/png;base64,abc',
        dataHora: '2026-12-01T13:00:00Z',
      },
    ]);

    render(<AnamneseTab pacienteId="pac-1" roleUserId="role-1" />);

    await waitFor(() => {
      expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-1:assinada-1');
    });

    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent(/Solicitação enviada/i);
    expect(banner).toHaveTextContent(/20\/12\/2026/);
    expect(screen.queryByRole('button', { name: /cancelar/i })).not.toBeInTheDocument();

    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('assinada-1');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveValue('assinada-1');
  });

  it('com apenas pedido pendente em branco: exibe banner + empty state sem montar AnamneseDocumentoView', async () => {
    apiMocks.listPaciente.mockResolvedValue([
      {
        id: 'pedido-unico',
        anamneseId: 'tpl-1',
        anamneseNome: 'Anamnese Facial',
        status: 'aguardando_paciente',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 0,
        dataHora: '2026-12-20T15:00:00Z',
      },
    ]);

    render(<AnamneseTab pacienteId="pac-2" roleUserId="role-1" />);

    await waitFor(() => {
      expect(
        screen.getByText('Aguardando o paciente responder a anamnese enviada'),
      ).toBeInTheDocument();
    });

    expect(screen.getByRole('status')).toHaveTextContent(/Solicitação enviada/i);
    expect(screen.queryByTestId('anamnese-doc-view')).not.toBeInTheDocument();
    expect(documentoViews).toHaveLength(0);
    expect(apiMocks.getPaciente).not.toHaveBeenCalled();
  });

  it('ao trocar de paciente sem desmontar: limpa estado anterior e não vaza escolhidaLocal', async () => {
    let resolverPacB;
    apiMocks.listPaciente.mockImplementation((pacId) => {
      if (pacId === 'pac-A') {
        return Promise.resolve([
          {
            id: 'anamnese-A',
            anamneseId: 'tpl-1',
            anamneseNome: 'Ficha A',
            status: 'finalizada',
            preenchidoPorPaciente: false,
            quantidadeRespostas: 5,
            assinaturaPaciente: 'data:image/png;base64,a',
            dataHora: '2026-12-01T10:00:00Z',
          },
        ]);
      }
      return new Promise((resolve) => {
        resolverPacB = resolve;
      });
    });

    const { rerender } = render(<AnamneseTab pacienteId="pac-A" roleUserId="role-1" />);

    await waitFor(() => {
      expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-A:anamnese-A');
    });

    rerender(<AnamneseTab pacienteId="pac-B" roleUserId="role-1" />);

    // Enquanto pac-B carrega, não deve exibir anamnese-A
    expect(screen.queryByTestId('anamnese-doc-view')).not.toBeInTheDocument();
    expect(screen.getByText('Carregando anamneses...')).toBeInTheDocument();

    resolverPacB([
      {
        id: 'anamnese-B',
        anamneseId: 'tpl-2',
        anamneseNome: 'Ficha B',
        status: 'finalizada',
        preenchidoPorPaciente: false,
        quantidadeRespostas: 6,
        assinaturaPaciente: 'data:image/png;base64,b',
        dataHora: '2026-12-10T10:00:00Z',
      },
    ]);

    await waitFor(() => {
      expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-B:anamnese-B');
    });
    expect(screen.getByRole('combobox')).toHaveValue('anamnese-B');
    expect(documentoViews.some((p) => p.pacienteId === 'pac-B' && p.preenchimentoId === 'anamnese-A')).toBe(false);
  });
});
