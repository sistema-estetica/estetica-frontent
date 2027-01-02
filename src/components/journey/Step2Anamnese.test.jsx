import React, { createRef } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { Step2Anamnese } from './Step2Anamnese.jsx';
import { ToastContext } from '../../contexts/toastContext.js';

const stub = vi.hoisted(() => ({ envio: null }));

vi.mock('../../services/api', () => ({
  anamneseApi: {
    listFichas: vi.fn(),
    listPaciente: vi.fn(),
    getFicha: vi.fn(),
    getPaciente: vi.fn(),
    getDocumento: vi.fn(),
  },
  anamneseEnvioApi: {
    cancelar: vi.fn(),
    status: vi.fn(),
  },
  getOrgId: () => null,
  setOrgId: vi.fn(),
}));

vi.mock('../../hooks/usePerfilClinico', () => ({
  usePerfilClinico: () => ({}),
}));

vi.mock('../perfil-clinico/PerfilClinicoBloco', () => ({
  PerfilClinicoBloco: () => null,
}));

vi.mock('../anamnese/AnamneseDocumentoAssinadoView.jsx', async () => {
  const { useEffect } = await import('react');
  return {
    AnamneseDocumentoView: ({ preenchimentoId, onEnvioAtivoChange }) => {
      useEffect(() => {
        onEnvioAtivoChange?.(stub.envio);
      }, [onEnvioAtivoChange]);
      return <div data-testid="documento-stub">{preenchimentoId}</div>;
    },
  };
});

import { anamneseApi } from '../../services/api';

const FICHA = 'f1';
const assinada = {
  id: 'pre-assinada',
  anamneseId: FICHA,
  status: 'finalizada',
  preenchidoPorPaciente: false,
  quantidadeRespostas: 9,
  dataHora: '2026-08-01T10:00:00Z',
};
const emBranco = {
  id: 'pre-branco',
  anamneseId: FICHA,
  status: 'aguardando_paciente',
  preenchidoPorPaciente: true,
  quantidadeRespostas: 0,
  dataHora: '2026-09-01T10:00:00Z',
};

function renderStep2(props = {}, ref = createRef()) {
  const utils = render(
    <Step2Anamnese
      ref={ref}
      queixa=""
      setQueixa={() => {}}
      expectativas=""
      setExpectativas={() => {}}
      pacienteId="pac1"
      consultaMode
      onSolicitarAoPaciente={vi.fn()}
      {...props}
    />,
  );
  return { ...utils, ref };
}

const botaoSolicitar = () => screen.queryByRole('button', { name: 'Solicitar ao paciente' });

describe('Step2Anamnese — Solicitar ao paciente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stub.envio = null;
    anamneseApi.listFichas.mockResolvedValue([{ id: FICHA, nome: 'Estética' }]);
    anamneseApi.listPaciente.mockResolvedValue([assinada]);
  });

  it('aparece com consultaMode e um vigente', async () => {
    renderStep2();
    await screen.findByTestId('documento-stub');
    expect(botaoSolicitar()).toBeInTheDocument();
  });

  it('some sem consultaMode', async () => {
    renderStep2({ consultaMode: false });
    await screen.findByTestId('documento-stub');
    expect(botaoSolicitar()).not.toBeInTheDocument();
  });

  it('some sem vigente (lista vazia)', async () => {
    anamneseApi.listPaciente.mockResolvedValue([]);
    renderStep2();
    await screen.findByText('Dados clínicos do paciente');
    expect(screen.queryByTestId('documento-stub')).not.toBeInTheDocument();
    expect(botaoSolicitar()).not.toBeInTheDocument();
  });

  it('some quando o documento reporta envio PENDENTE', async () => {
    stub.envio = { id: 'env1', status: 'PENDENTE' };
    renderStep2();
    await screen.findByTestId('documento-stub');
    await waitFor(() => expect(botaoSolicitar()).not.toBeInTheDocument());
  });

  it('some depois de registrarEnvioSolicitacao e volta com null', async () => {
    const { ref } = renderStep2();
    await screen.findByTestId('documento-stub');
    expect(botaoSolicitar()).toBeInTheDocument();

    act(() => ref.current.registrarEnvioSolicitacao({ envioId: 'env9' }));
    expect(botaoSolicitar()).not.toBeInTheDocument();

    act(() => ref.current.registrarEnvioSolicitacao(null));
    expect(botaoSolicitar()).toBeInTheDocument();
  });

  it('o clique chama onSolicitarAoPaciente', async () => {
    const user = userEvent.setup();
    const onSolicitarAoPaciente = vi.fn();
    renderStep2({ onSolicitarAoPaciente });
    await screen.findByTestId('documento-stub');
    await user.click(botaoSolicitar());
    expect(onSolicitarAoPaciente).toHaveBeenCalledTimes(1);
  });

  it('"Nova ficha" continua presente', async () => {
    renderStep2();
    await screen.findByTestId('documento-stub');
    expect(screen.getByRole('button', { name: 'Nova ficha' })).toBeInTheDocument();
  });

  it('assinada + branco pendente mais novo: o documento recebe a assinada', async () => {
    anamneseApi.listPaciente.mockResolvedValue([emBranco, assinada]);
    renderStep2();
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-assinada');
  });

  it('só um preenchimento em branco: sem documento, renderiza o formulário', async () => {
    anamneseApi.listPaciente.mockResolvedValue([emBranco]);
    renderStep2();
    await screen.findByText('Dados clínicos do paciente');
    expect(screen.queryByTestId('documento-stub')).not.toBeInTheDocument();
  });

  it('fallback sem quantidadeRespostas: a assinada fica na tela e a outra é avisada', async () => {
    const { quantidadeRespostas: _q, ...brancoSemContagem } = emBranco;
    anamneseApi.listPaciente.mockResolvedValue([brancoSemContagem, assinada]);
    renderStep2();
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-assinada');
    expect(avisoSemAssinatura()).toBeInTheDocument();
  });

  const semAssinar = {
    ...emBranco, id: 'pre-rascunho', status: 'aguardando_assinatura', preenchidoPorPaciente: false, quantidadeRespostas: 4,
  };
  const avisoSemAssinatura = () => screen.queryByTestId('aviso-ficha-sem-assinatura');

  it('ficha sem assinatura mais nova: a assinada fica na tela, com aviso para ver a outra e voltar', async () => {
    const user = userEvent.setup();
    anamneseApi.listPaciente.mockResolvedValue([semAssinar, assinada]);
    renderStep2();
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-assinada');
    expect(avisoSemAssinatura()).toHaveTextContent('Há uma ficha de 01/09/2026 sem assinatura');
    const documentoDaAssinada = screen.getByTestId('documento-stub');
    await user.click(screen.getByRole('button', { name: 'Ver essa ficha' }));
    expect(screen.getByTestId('documento-stub')).toHaveTextContent('pre-rascunho');
    // Documento novo: a resposta atrasada da assinada não pode cair na tela da outra ficha.
    expect(documentoDaAssinada).not.toBeInTheDocument();
    expect(avisoSemAssinatura()).toHaveTextContent('A que vale é a de 01/08/2026');
    await user.click(screen.getByRole('button', { name: 'Ver a que vale' }));
    expect(screen.getByTestId('documento-stub')).toHaveTextContent('pre-assinada');
  });

  it('a ficha salva nesta consulta continua na tela ao reabrir, marcada', async () => {
    anamneseApi.listPaciente.mockResolvedValue([semAssinar, assinada]);
    renderStep2({ getPreenchimentoAnamneseId: () => 'pre-rascunho' });
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-rascunho');
    expect(avisoSemAssinatura()).toHaveTextContent('Sem assinatura, esta ficha ainda não vale');
  });

  it('rascunho vazio que nasce do texto da Avaliação não esconde a assinada nem avisa', async () => {
    const vazio = { ...semAssinar, status: 'rascunho', quantidadeRespostas: 0 };
    anamneseApi.listPaciente.mockResolvedValue([vazio, assinada]);
    const { ref } = renderStep2({ getPreenchimentoAnamneseId: () => 'pre-rascunho' });
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-assinada');
    expect(avisoSemAssinatura()).not.toBeInTheDocument();
    expect(ref.current.validateObrigatorias()).toEqual({ ok: true, faltando: [] });
  });

  it('só ficha sem assinatura: aparece na tela e não trava', async () => {
    anamneseApi.listPaciente.mockResolvedValue([semAssinar]);
    const { ref } = renderStep2();
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-rascunho');
    expect(avisoSemAssinatura()).not.toBeInTheDocument();
    expect(ref.current.validateObrigatorias()).toEqual({ ok: true, faltando: [] });
  });
});

describe('Step2Anamnese — sem ficha não há queixa nem expectativas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stub.envio = null;
    anamneseApi.listFichas.mockResolvedValue([]);
    anamneseApi.listPaciente.mockResolvedValue([]);
  });

  it.each([[true], [false]])('consultaMode=%s: só o aviso de escolher uma ficha', async (consultaMode) => {
    const onCampoAvaliacaoBlur = vi.fn();
    renderStep2({ consultaMode, queixa: 'dor', expectativas: 'melhorar', onCampoAvaliacaoBlur });
    expect(await screen.findByText('Escolha uma ficha para preencher')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Descreva o motivo da consulta...')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('O que o paciente espera do procedimento...')).not.toBeInTheDocument();
    expect(document.querySelector('[data-campo-consulta]')).toBeNull();
    expect(onCampoAvaliacaoBlur).not.toHaveBeenCalled();
  });
});

describe('Step2Anamnese — faixa de pedido pendente', () => {
  const envioPendente = { id: 'env1', status: 'PENDENTE', expiraEm: '2099-01-01T00:00:00Z' };
  const faixa = () => screen.queryByTestId('solicitacao-pendente-faixa');

  beforeEach(() => {
    vi.clearAllMocks();
    stub.envio = null;
    anamneseApi.listFichas.mockResolvedValue([{ id: FICHA, nome: 'Estética' }]);
    anamneseApi.getDocumento.mockResolvedValue({ envioAtivo: envioPendente });
  });

  it('assinada + branco pendente: faixa acima da assinada e botão escondido', async () => {
    anamneseApi.listPaciente.mockResolvedValue([emBranco, assinada]);
    renderStep2();
    expect(await screen.findByTestId('documento-stub')).toHaveTextContent('pre-assinada');
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(faixa()).toHaveTextContent('Anamnese solicitada ao paciente · aguardando resposta');
    expect(anamneseApi.getDocumento).toHaveBeenCalledWith('pac1', 'pre-branco');
    expect(botaoSolicitar()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova ficha' })).toBeInTheDocument();
  });

  it('sem assinada: faixa acima do formulário', async () => {
    anamneseApi.listPaciente.mockResolvedValue([emBranco]);
    renderStep2();
    await screen.findByText('Dados clínicos do paciente');
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(screen.queryByTestId('documento-stub')).not.toBeInTheDocument();
  });

  it('"Ver QR / link" chama onSolicitarAoPaciente', async () => {
    const user = userEvent.setup();
    const onSolicitarAoPaciente = vi.fn();
    anamneseApi.listPaciente.mockResolvedValue([emBranco, assinada]);
    renderStep2({ onSolicitarAoPaciente });
    await user.click(await screen.findByRole('button', { name: 'Ver QR / link' }));
    expect(onSolicitarAoPaciente).toHaveBeenCalledTimes(1);
  });

  it('sem faixa para o aguardando_assinatura do hub', async () => {
    const hub = {
      ...emBranco,
      id: 'pre-hub',
      status: 'aguardando_assinatura',
      preenchidoPorPaciente: false,
    };
    anamneseApi.listPaciente.mockResolvedValue([hub, assinada]);
    renderStep2();
    await screen.findByTestId('documento-stub');
    expect(faixa()).not.toBeInTheDocument();
    expect(anamneseApi.getDocumento).not.toHaveBeenCalledWith('pac1', 'pre-hub');
  });

  it('sem faixa quando não há branco', async () => {
    anamneseApi.listPaciente.mockResolvedValue([assinada]);
    renderStep2();
    await screen.findByTestId('documento-stub');
    expect(faixa()).not.toBeInTheDocument();
    expect(botaoSolicitar()).toBeInTheDocument();
  });

  it('sem faixa fora do consultaMode', async () => {
    anamneseApi.listPaciente.mockResolvedValue([emBranco, assinada]);
    renderStep2({ consultaMode: false });
    await screen.findByTestId('documento-stub');
    expect(faixa()).not.toBeInTheDocument();
    expect(anamneseApi.getDocumento).not.toHaveBeenCalled();
  });

  it('registrarEnvioSolicitacao mostra a faixa na hora', async () => {
    anamneseApi.listPaciente.mockResolvedValue([assinada]);
    const { ref } = renderStep2();
    await screen.findByTestId('documento-stub');
    act(() => ref.current.registrarEnvioSolicitacao({ envioId: 'env9', preenchimentoAnamneseId: 'pre-novo' }));
    expect(faixa()).toBeInTheDocument();
    expect(botaoSolicitar()).not.toBeInTheDocument();
  });
});

describe('Step2Anamnese — "Motivo da consulta" (ficha com perguntas)', () => {
  const fichaComPerguntas = {
    id: FICHA,
    nome: 'Estética',
    itens: [
      {
        id: 'it1',
        ordem: 1,
        pergunta: { id: 'perg1', tipoResposta: 'texto', enunciado: 'Alguma alergia?', categoriaSexoAplicavel: null },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    stub.envio = null;
    anamneseApi.listFichas.mockResolvedValue([{ id: FICHA, nome: 'Estética' }]);
    anamneseApi.listPaciente.mockResolvedValue([emBranco]);
    anamneseApi.getFicha.mockResolvedValue(fichaComPerguntas);
  });

  const SALVO = { pacienteId: 'pac1', fichaSelecionadaId: FICHA, respostas: {} };
  const motivo = () => screen.findByPlaceholderText('O que trouxe o paciente nesta consulta…');

  it('consultaMode: blur chama onCampoAvaliacaoBlur("queixa") com data-campo-consulta; só um campo de queixa na tela', async () => {
    const onCampoAvaliacaoBlur = vi.fn();
    renderStep2({ queixa: 'dor', onCampoAvaliacaoBlur, savedAnamneseState: SALVO });
    const el = await motivo();
    expect(el).toHaveAttribute('data-campo-consulta', 'avaliacao:queixa');
    expect(screen.queryByPlaceholderText('Descreva o motivo da consulta...')).not.toBeInTheDocument();
    act(() => el.focus());
    act(() => el.blur());
    expect(onCampoAvaliacaoBlur.mock.calls).toEqual([['queixa']]);
  });

  it('fora do consultaMode: blur não chama onCampoAvaliacaoBlur e sem data-campo-consulta', async () => {
    const onCampoAvaliacaoBlur = vi.fn();
    renderStep2({ queixa: 'dor', consultaMode: false, onCampoAvaliacaoBlur, savedAnamneseState: SALVO });
    const el = await motivo();
    expect(el).not.toHaveAttribute('data-campo-consulta');
    act(() => el.focus());
    act(() => el.blur());
    expect(onCampoAvaliacaoBlur).not.toHaveBeenCalled();
  });
});

describe('Step2Anamnese — Concluir Anamnese espera a fila da avaliação', () => {
  const toastWarning = vi.fn();
  const wrapper = ({ children }) => (
    <ToastContext.Provider
      value={{ toast: vi.fn(), success: vi.fn(), error: vi.fn(), warning: toastWarning, info: vi.fn(), dismiss: vi.fn() }}
    >
      {children}
    </ToastContext.Provider>
  );

  // O Concluir só liga com ficha e ao menos uma resposta: a ficha já vem aberta e respondida pelo rascunho.
  const fichaRespondida = {
    id: FICHA,
    nome: 'Estética',
    itens: [{ id: 'it1', ordem: 1, pergunta: { id: 'perg1', tipoResposta: 'texto', enunciado: 'Alguma alergia?' } }],
  };
  const RASCUNHO = {
    pacienteId: 'pac1',
    fichaSelecionadaId: FICHA,
    respostas: { perg1: { perguntaId: 'perg1', respostaTexto: 'Dipirona' } },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    stub.envio = null;
    anamneseApi.listFichas.mockResolvedValue([{ id: FICHA, nome: 'Estética' }]);
    anamneseApi.listPaciente.mockResolvedValue([]);
    anamneseApi.getFicha.mockResolvedValue(fichaRespondida);
  });

  const botaoConcluir = async () => {
    await screen.findByPlaceholderText('O que trouxe o paciente nesta consulta…');
    const botao = await screen.findByRole('button', { name: 'Concluir Anamnese' });
    await waitFor(() => expect(botao).toBeEnabled());
    return botao;
  };
  const montar = (props) =>
    render(
      <Step2Anamnese
        queixa=""
        setQueixa={() => {}}
        expectativas=""
        setExpectativas={() => {}}
        pacienteId="pac1"
        consultaMode
        savedAnamneseState={RASCUNHO}
        {...props}
      />,
      { wrapper },
    );

  it('não prossegue até a fila resolver; depois prossegue', async () => {
    const user = userEvent.setup();
    let liberar;
    const esperarFilaAvaliacao = vi.fn(
      () =>
        new Promise((r) => {
          liberar = r;
        }),
    );
    const onConcluirAnamnese = vi.fn();
    montar({ esperarFilaAvaliacao, onConcluirAnamnese });
    await user.click(await botaoConcluir());
    expect(esperarFilaAvaliacao).toHaveBeenCalledTimes(1);
    expect(onConcluirAnamnese).not.toHaveBeenCalled();
    await act(async () => liberar({ ok: true, preenchimentoAnamneseId: 'pre-1' }));
    await waitFor(() => expect(onConcluirAnamnese).toHaveBeenCalledTimes(1));
  });

  it('ok:false mostra o aviso e não prossegue', async () => {
    const user = userEvent.setup();
    const onConcluirAnamnese = vi.fn();
    montar({ esperarFilaAvaliacao: async () => ({ ok: false }), onConcluirAnamnese });
    await user.click(await botaoConcluir());
    await waitFor(() => expect(toastWarning).toHaveBeenCalledWith('Aguarde: ainda enviando a avaliação…'));
    expect(onConcluirAnamnese).not.toHaveBeenCalled();
  });

  it('sem esperarFilaAvaliacao segue direto (fluxo de hoje)', async () => {
    const user = userEvent.setup();
    const onConcluirAnamnese = vi.fn();
    montar({ onConcluirAnamnese });
    await user.click(await botaoConcluir());
    expect(onConcluirAnamnese).toHaveBeenCalledTimes(1);
  });
});
