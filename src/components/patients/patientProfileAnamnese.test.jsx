import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  listPaciente: vi.fn(),
  getPaciente: vi.fn(),
  getFicha: vi.fn(),
  editPaciente: vi.fn(),
}));

const documentoViews = vi.hoisted(() => []);
const avisoHandlers = vi.hoisted(() => ({ current: null }));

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
  useAviso: (_prefixo, cb) => {
    avisoHandlers.current = cb;
  },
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

describe('AnamneseTab — a lista falha ao carregar', () => {
  it('mostra a falha, nunca "Nenhuma anamnese", e "Tentar de novo" recupera', async () => {
    apiMocks.listPaciente.mockRejectedValueOnce(new Error('x')).mockResolvedValue([]);
    render(<AnamneseTab pacienteId="p1" roleUserId="r1" />);
    expect(await screen.findByText('Não foi possível carregar as anamneses')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma anamnese preenchida')).toBeNull();
    await act(async () => { screen.getByRole('button', { name: 'Tentar de novo' }).click(); });
    expect(await screen.findByText('Nenhuma anamnese preenchida')).toBeInTheDocument();
  });
});

describe('AnamneseTab — F4 (P1-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    documentoViews.length = 0;
    avisoHandlers.current = null;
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

  it.each([
    ['com outra assinada', true],
    ['sozinho', false],
  ])('pedido cancelado em branco, %s: não diz que aguarda o paciente', async (_, comAssinada) => {
    const cancelado = {
      id: 'pedido-cancelado', anamneseId: 'tpl-1', anamneseNome: 'Ficha A', status: 'cancelada',
      preenchidoPorPaciente: true, quantidadeRespostas: 0, dataHora: '2026-12-20T15:00:00Z',
    };
    const assinada = {
      id: 'assinada-1', anamneseId: 'tpl-2', anamneseNome: 'Ficha B', status: 'finalizada',
      preenchidoPorPaciente: true, quantidadeRespostas: 2, assinaturaPaciente: 'data:image/png;base64,a',
      dataHora: '2026-12-20T15:01:00Z',
    };
    apiMocks.listPaciente.mockResolvedValue(comAssinada ? [assinada, cancelado] : [cancelado]);

    render(<AnamneseTab pacienteId="pac-c" roleUserId="role-1" />);

    if (comAssinada) expect(await screen.findByTestId('anamnese-doc-view')).toHaveTextContent('pac-c:assinada-1');
    else expect(await screen.findByText('Nenhuma anamnese preenchida')).toBeInTheDocument();
    expect(screen.queryByText(/aguardando/i)).not.toBeInTheDocument();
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

  it('race SSE durante carga inicial (sucesso): destrava "Carregando anamneses..." e exibe lista atualizada', async () => {
    let resolverInicial;
    let resolverSse;
    let chamada = 0;
    apiMocks.listPaciente.mockImplementation(() => {
      chamada += 1;
      if (chamada === 1) {
        return new Promise((resolve) => {
          resolverInicial = resolve;
        });
      }
      return new Promise((resolve) => {
        resolverSse = resolve;
      });
    });

    render(<AnamneseTab pacienteId="pac-race-ok" roleUserId="role-1" />);
    expect(screen.getByText('Carregando anamneses...')).toBeInTheDocument();

    // SSE chega enquanto a carga inicial ainda está em voo
    await act(async () => {
      const promSse = avisoHandlers.current();
      resolverSse([
        {
          id: 'anamnese-sse',
          anamneseId: 'tpl-1',
          anamneseNome: 'Ficha SSE',
          status: 'finalizada',
          preenchidoPorPaciente: false,
          quantidadeRespostas: 4,
          assinaturaPaciente: 'data:image/png;base64,sse',
          dataHora: '2026-12-15T10:00:00Z',
        },
      ]);
      await promSse;
    });

    await waitFor(() => {
      expect(screen.queryByText('Carregando anamneses...')).not.toBeInTheDocument();
      expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-race-ok:anamnese-sse');
    });

    // Carga inicial antiga resolve depois e deve ser ignorada
    await act(async () => {
      resolverInicial([]);
    });
    await waitFor(() => {
      expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-race-ok:anamnese-sse');
    });
  });

  it('race SSE durante carga inicial (erro): destrava "Carregando anamneses..." sem ficar preso', async () => {
    let resolverInicial;
    let rejeitarSse;
    let chamada = 0;
    apiMocks.listPaciente.mockImplementation(() => {
      chamada += 1;
      if (chamada === 1) {
        return new Promise((resolve) => {
          resolverInicial = resolve;
        });
      }
      return new Promise((_resolve, reject) => {
        rejeitarSse = reject;
      });
    });

    render(<AnamneseTab pacienteId="pac-race-err" roleUserId="role-1" />);
    expect(screen.getByText('Carregando anamneses...')).toBeInTheDocument();

    await act(async () => {
      const promSse = avisoHandlers.current();
      rejeitarSse(new Error('falha SSE'));
      await promSse;
    });

    await waitFor(() => {
      expect(screen.queryByText('Carregando anamneses...')).not.toBeInTheDocument();
    });

    // Resposta antiga descartada não re-trava nem corrompe
    await act(async () => {
      resolverInicial([]);
    });
    expect(screen.queryByText('Carregando anamneses...')).not.toBeInTheDocument();
  });

  it('erro no aviso SSE após carga inicial já hidratada mantém a anamnese exibida na tela', async () => {
    apiMocks.listPaciente
      .mockResolvedValueOnce([
        {
          id: 'anamnese-estavel',
          anamneseId: 'tpl-1',
          anamneseNome: 'Ficha Estável',
          status: 'finalizada',
          preenchidoPorPaciente: false,
          quantidadeRespostas: 3,
          assinaturaPaciente: 'data:image/png;base64,ok',
          dataHora: '2026-12-12T10:00:00Z',
        },
      ])
      .mockRejectedValueOnce(new Error('falha transitoria'));

    render(<AnamneseTab pacienteId="pac-estavel" roleUserId="role-1" />);

    await waitFor(() => {
      expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-estavel:anamnese-estavel');
    });

    await act(async () => {
      await avisoHandlers.current();
    });

    expect(screen.getByTestId('anamnese-doc-view')).toHaveTextContent('pac-estavel:anamnese-estavel');
    expect(screen.queryByText('Carregando anamneses...')).not.toBeInTheDocument();
  });
});

describe('AnamneseTab — segunda edição parte da correção, não do texto antigo (card 402)', () => {
  const LINHA = {
    id: 'an-1',
    anamneseId: 'tpl-1',
    anamneseNome: 'Anamnese Facial',
    status: 'aguardando_assinatura',
    preenchidoPorPaciente: false,
    quantidadeRespostas: 3,
    dataHora: '2026-12-20T15:00:00Z',
  };
  const detalheCom = (observacoes) => ({ ...LINHA, observacoes, respostas: [] });
  const campoObservacoes = () =>
    screen.getByPlaceholderText('Observações ou queixa principal...');
  const ultimoDocumento = () => documentoViews[documentoViews.length - 1];
  const modificar = async () => {
    await waitFor(() => {
      expect(screen.getByTestId('anamnese-doc-view')).toBeInTheDocument();
      expect(ultimoDocumento().onModificar).toBeTypeOf('function');
    });
    act(() => ultimoDocumento().onModificar());
  };
  const corrigirESalvar = async (texto) => {
    fireEvent.change(campoObservacoes(), { target: { value: texto } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));
    await waitFor(() => expect(apiMocks.editPaciente).toHaveBeenCalled());
  };

  beforeEach(() => {
    vi.clearAllMocks();
    documentoViews.length = 0;
    apiMocks.listPaciente.mockResolvedValue([LINHA]);
    apiMocks.getFicha.mockResolvedValue({ id: 'tpl-1', itens: [] });
    apiMocks.getPaciente.mockResolvedValue(detalheCom('texto antigo'));
  });

  it('depois de salvar, "Modificar" de novo abre com o que o servidor devolveu no salvar', async () => {
    apiMocks.editPaciente.mockResolvedValue(detalheCom('texto corrigido'));
    render(<AnamneseTab pacienteId="pac-1" roleUserId="role-1" />);

    await modificar();
    expect(campoObservacoes()).toHaveValue('texto antigo');
    await corrigirESalvar('texto corrigido');

    await modificar();
    expect(campoObservacoes()).toHaveValue('texto corrigido');
  });

  it('salvar sem detalhe na resposta: rebusca no servidor e só libera "Modificar" com o detalhe novo', async () => {
    let entregarDetalheNovo;
    apiMocks.editPaciente.mockResolvedValue(undefined);
    render(<AnamneseTab pacienteId="pac-1" roleUserId="role-1" />);

    await modificar();
    apiMocks.getPaciente.mockImplementation(
      () =>
        new Promise((resolve) => {
          entregarDetalheNovo = () => resolve(detalheCom('texto corrigido'));
        }),
    );
    await corrigirESalvar('texto corrigido');

    // Enquanto o detalhe novo não chega, não há como abrir o formulário com dado velho ou vazio.
    await waitFor(() => expect(entregarDetalheNovo).toBeTypeOf('function'));
    expect(ultimoDocumento().onModificar).toBeUndefined();

    await act(async () => entregarDetalheNovo());
    await modificar();
    expect(campoObservacoes()).toHaveValue('texto corrigido');
  });

  it('pelo endereço (.../editar): a segunda edição também abre com a correção', async () => {
    apiMocks.editPaciente.mockResolvedValue(detalheCom('texto corrigido'));
    const irPara = vi.fn();
    const rota = (editar) => ({ anamneseId: 'an-1', editar });
    const { rerender } = render(
      <AnamneseTab pacienteId="pac-1" roleUserId="role-1" rota={rota(true)} irPara={irPara} />,
    );

    await waitFor(() => expect(campoObservacoes()).toHaveValue('texto antigo'));
    await corrigirESalvar('texto corrigido');
    await waitFor(() => expect(irPara).toHaveBeenCalled());

    rerender(
      <AnamneseTab pacienteId="pac-1" roleUserId="role-1" rota={rota(false)} irPara={irPara} />,
    );
    await waitFor(() => expect(screen.getByTestId('anamnese-doc-view')).toBeInTheDocument());
    rerender(
      <AnamneseTab pacienteId="pac-1" roleUserId="role-1" rota={rota(true)} irPara={irPara} />,
    );

    await waitFor(() => expect(campoObservacoes()).toHaveValue('texto corrigido'));
  });
});
