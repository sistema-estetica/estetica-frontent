import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnamneseDocumentoEditor } from './AnamneseDocumentoEditor.jsx';
import { liberar } from '../../pwa/travaAtualizacao.js';

const apiMocks = vi.hoisted(() => ({
  listStarters: vi.fn(),
  getStarterDocumento: vi.fn(),
  getFicha: vi.fn(),
  createFicha: vi.fn(),
  salvarDocumento: vi.fn(),
  clinicaBuscar: vi.fn(),
  clinicaAtualizar: vi.fn(),
  especialidades: vi.fn(),
}));

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock('../../services/api', () => ({
  anamneseApi: {
    listStarters: (...args) => apiMocks.listStarters(...args),
    getStarterDocumento: (...args) => apiMocks.getStarterDocumento(...args),
    getFicha: (...args) => apiMocks.getFicha(...args),
    createFicha: (...args) => apiMocks.createFicha(...args),
    salvarDocumento: (...args) => apiMocks.salvarDocumento(...args),
  },
  clinicaApi: {
    buscar: (...args) => apiMocks.clinicaBuscar(...args),
    atualizar: (...args) => apiMocks.clinicaAtualizar(...args),
  },
  dimensoesApi: {
    especialidades: (...args) => apiMocks.especialidades(...args),
  },
  getApiErrorToastMessage: (e, fallback) => e?.message || fallback,
}));

vi.mock('../../contexts/useToast', () => ({
  useToast: () => toastMocks,
}));

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function buildFicha(id, nome, descricaoPergunta = 'Possui alergia?') {
  return {
    id,
    nome,
    especialidadeId: null,
    textoDeclaracao: 'Declaro que é verdade.',
    editavel: true,
    itens: [
      {
        ordem: 1,
        pergunta: {
          id: `p-${id}`,
          descricao: descricaoPergunta,
          tipoResposta: 'booleano',
          prioridade: 'NORMAL',
          categoriaNome: 'Saúde geral',
        },
      },
    ],
  };
}

const STARTER_META = [
  { codigo: 'odonto-completa', tipo: 'FICHA', descricao: 'Modelo completo de odontologia' },
];

const STARTER_DOC = {
  codigo: 'odonto-completa',
  nome: 'Anamnese Odontológica',
  especialidadeCodigo: 'ODONTOLOGIA',
  especialidadeNome: 'Odontologia',
  textoDeclaracao: 'Declaro...',
  secoes: [
    {
      nome: 'Queixa principal',
      perguntas: [
        { descricao: 'Qual o motivo da consulta?', tipoRespostaCodigo: 'texto', prioridade: 'NORMAL' },
      ],
    },
  ],
};

let shellWidth = 500;

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia =
    window.matchMedia ||
    ((q) => ({
      matches: false,
      media: q,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }));
});

beforeEach(() => {
  vi.clearAllMocks();
  shellWidth = 500;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({
    width: shellWidth,
    height: 800,
    top: 0,
    left: 0,
    right: shellWidth,
    bottom: 800,
    x: 0,
    y: 0,
    toJSON() {},
  }));
  apiMocks.especialidades.mockResolvedValue([]);
  apiMocks.clinicaBuscar.mockResolvedValue(null);
  apiMocks.listStarters.mockResolvedValue([]);
  apiMocks.getStarterDocumento.mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  liberar('ficha');
  vi.restoreAllMocks();
});

describe('AnamneseDocumentoEditor — carregamento paralelo e biblioteca sob demanda', () => {
  it('dispara getFicha em paralelo com especialidades e clinica sem aguardar starters', async () => {
    const espsDef = createDeferred();
    const clinicaDef = createDeferred();
    const fichaDef = createDeferred();
    const startersDef = createDeferred();

    shellWidth = 1024;
    apiMocks.especialidades.mockReturnValue(espsDef.promise);
    apiMocks.clinicaBuscar.mockReturnValue(clinicaDef.promise);
    apiMocks.getFicha.mockReturnValue(fichaDef.promise);
    apiMocks.listStarters.mockReturnValue(startersDef.promise);
    apiMocks.getStarterDocumento.mockResolvedValue(STARTER_DOC);

    render(
      <AnamneseDocumentoEditor
        fichaId="ficha-1"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={vi.fn()}
        onDirtyChange={vi.fn()}
      />
    );

    // Todas as 3 chamadas do loadAll disparam imediatamente em paralelo; starters ainda não!
    expect(apiMocks.especialidades).toHaveBeenCalledTimes(1);
    expect(apiMocks.clinicaBuscar).toHaveBeenCalledTimes(1);
    expect(apiMocks.getFicha).toHaveBeenCalledWith('ficha-1');
    expect(apiMocks.listStarters).not.toHaveBeenCalled();

    await act(async () => {
      espsDef.resolve([]);
      clinicaDef.resolve({ anamnesePadraoId: 'ficha-1' });
      fichaDef.resolve(buildFicha('ficha-1', 'Anamnese Estética'));
    });

    // Ficha já está pronta para edição mesmo com listStarters ainda pendente
    const tituloInput = await screen.findByPlaceholderText('Dê um nome para a ficha...');
    expect(tituloInput.value).toBe('Anamnese Estética');
    expect(await screen.findByText('Carregando biblioteca...')).toBeTruthy();

    // Edição funciona normalmente enquanto a biblioteca carrega na rail lateral
    fireEvent.change(tituloInput, { target: { value: 'Anamnese Estética v2' } });
    expect(tituloInput.value).toBe('Anamnese Estética v2');

    // Quando starters terminam, a rail lateral popula sem interromper a edição
    await act(async () => {
      startersDef.resolve(STARTER_META);
    });

    expect(await screen.findByText('Anamnese Odontológica')).toBeTruthy();
    expect(screen.queryByText('Carregando biblioteca...')).toBeNull();
    expect(tituloInput.value).toBe('Anamnese Estética v2');
  });

  it('não dispara biblioteca em tela estreita com ficha não-vazia até abrir sheet e permite retry após falha transitória', async () => {
    shellWidth = 500;
    apiMocks.getFicha.mockResolvedValue(buildFicha('ficha-cardio', 'Anamnese Cardio'));
    apiMocks.listStarters
      .mockRejectedValueOnce(new Error('Falha de rede'))
      .mockResolvedValueOnce(STARTER_META);
    apiMocks.getStarterDocumento.mockResolvedValue(STARTER_DOC);

    render(
      <AnamneseDocumentoEditor
        fichaId="ficha-cardio"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={vi.fn()}
        onDirtyChange={vi.fn()}
      />
    );

    const tituloInput = await screen.findByPlaceholderText('Dê um nome para a ficha...');
    expect(tituloInput.value).toBe('Anamnese Cardio');

    // Tela estreita (!railBeside) com ficha não-vazia (!isEmptyDoc): zero chamadas de biblioteca!
    expect(apiMocks.listStarters).not.toHaveBeenCalled();
    expect(apiMocks.getStarterDocumento).not.toHaveBeenCalled();

    // 1ª abertura do sheet -> falha transitória
    fireEvent.click(screen.getByRole('button', { name: /Biblioteca/i }));
    await waitFor(() => expect(apiMocks.listStarters).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText('Não foi possível carregar os modelos da biblioteca.')
    ).toBeTruthy();

    // Fecha e reabre o sheet -> retry automático funciona porque bibliotecaLoadedRef continua false
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.click(screen.getByRole('button', { name: /Biblioteca/i }));

    await waitFor(() => expect(apiMocks.listStarters).toHaveBeenCalledTimes(2));
    expect(apiMocks.getStarterDocumento).toHaveBeenCalledWith('odonto-completa');
    expect(await screen.findByText('Anamnese Odontológica')).toBeTruthy();

    // Fecha e reabre pela 3ª vez -> já está marcada como carregada, sem nova requisição
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.click(screen.getByRole('button', { name: /Biblioteca/i }));
    expect(await screen.findByText('Anamnese Odontológica')).toBeTruthy();
    expect(apiMocks.listStarters).toHaveBeenCalledTimes(2);
  });

  it('permite retry quando listStarters responde mas todos getStarterDocumento falham', async () => {
    shellWidth = 500;
    apiMocks.getFicha.mockResolvedValue(buildFicha('ficha-derma', 'Anamnese Derma'));
    apiMocks.listStarters.mockResolvedValue(STARTER_META);
    apiMocks.getStarterDocumento
      .mockRejectedValueOnce(new Error('503'))
      .mockResolvedValueOnce(STARTER_DOC);

    render(
      <AnamneseDocumentoEditor
        fichaId="ficha-derma"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={vi.fn()}
        onDirtyChange={vi.fn()}
      />
    );

    await screen.findByPlaceholderText('Dê um nome para a ficha...');
    fireEvent.click(screen.getByRole('button', { name: /Biblioteca/i }));

    const retryBtn = await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(apiMocks.getStarterDocumento).toHaveBeenCalledTimes(1);

    fireEvent.click(retryBtn);
    expect(await screen.findByText('Anamnese Odontológica')).toBeTruthy();
    expect(apiMocks.getStarterDocumento).toHaveBeenCalledTimes(2);
  });

  it('carrega biblioteca em tela vazia (isEmptyDoc) com feedback discreto sem bloquear Escrever do zero', async () => {
    shellWidth = 500;
    const startersDef = createDeferred();
    apiMocks.listStarters.mockReturnValue(startersDef.promise);
    apiMocks.getStarterDocumento.mockResolvedValue(STARTER_DOC);

    render(
      <AnamneseDocumentoEditor
        fichaId={null}
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={vi.fn()}
        onDirtyChange={vi.fn()}
      />
    );

    // Tela vazia renderiza imediatamente, mesmo com biblioteca ainda carregando
    expect(await screen.findByText('Escrever do zero')).toBeTruthy();
    expect(await screen.findByText('Carregando modelos prontos da biblioteca...')).toBeTruthy();
    expect(apiMocks.listStarters).toHaveBeenCalledTimes(1);

    await act(async () => {
      startersDef.resolve(STARTER_META);
    });

    await waitFor(() =>
      expect(screen.queryByText('Carregando modelos prontos da biblioteca...')).toBeNull()
    );
    expect(screen.getByText('1 modelos')).toBeTruthy();
  });

  it('ignora resposta e erro atrasados ao trocar fichaId rapidamente (cancelled guard)', async () => {
    const fichaADef = createDeferred();
    const fichaBDef = createDeferred();
    const fichaCDef = createDeferred();

    apiMocks.getFicha.mockImplementation((id) => {
      if (id === 'ficha-A') return fichaADef.promise;
      if (id === 'ficha-B') return fichaBDef.promise;
      return fichaCDef.promise;
    });

    const onFichaNomeChange = vi.fn();
    const { rerender } = render(
      <AnamneseDocumentoEditor
        fichaId="ficha-A"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={onFichaNomeChange}
        onDirtyChange={vi.fn()}
      />
    );

    expect(apiMocks.getFicha).toHaveBeenCalledWith('ficha-A');

    // Troca rápida para ficha-B antes de ficha-A responder
    rerender(
      <AnamneseDocumentoEditor
        fichaId="ficha-B"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={onFichaNomeChange}
        onDirtyChange={vi.fn()}
      />
    );

    expect(apiMocks.getFicha).toHaveBeenCalledWith('ficha-B');

    // ficha-B responde primeiro
    await act(async () => {
      fichaBDef.resolve(buildFicha('ficha-B', 'Ficha B Atual'));
    });

    const tituloInput = await screen.findByPlaceholderText('Dê um nome para a ficha...');
    expect(tituloInput.value).toBe('Ficha B Atual');

    // ficha-A responde atrasada -> DEVE ser ignorada pelo guard cancelled
    await act(async () => {
      fichaADef.resolve(buildFicha('ficha-A', 'Ficha A Atrasada'));
    });

    expect(tituloInput.value).toBe('Ficha B Atual');
    expect(onFichaNomeChange).not.toHaveBeenCalledWith('Ficha A Atrasada');

    // Agora troca para ficha-C e simula erro atrasado de ficha-C ao voltar para ficha-B
    rerender(
      <AnamneseDocumentoEditor
        fichaId="ficha-C"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={onFichaNomeChange}
        onDirtyChange={vi.fn()}
      />
    );

    const fichaB2Def = createDeferred();
    apiMocks.getFicha.mockReturnValueOnce(fichaB2Def.promise);

    rerender(
      <AnamneseDocumentoEditor
        fichaId="ficha-B"
        onBack={vi.fn()}
        onSaved={vi.fn()}
        onFichaNomeChange={onFichaNomeChange}
        onDirtyChange={vi.fn()}
      />
    );

    await act(async () => {
      fichaCDef.reject(new Error('Erro obsoleto da ficha C'));
    });

    expect(toastMocks.error).not.toHaveBeenCalled();

    await act(async () => {
      fichaB2Def.resolve(buildFicha('ficha-B', 'Ficha B Recarregada'));
    });

    const tituloFinal = await screen.findByPlaceholderText('Dê um nome para a ficha...');
    expect(tituloFinal.value).toBe('Ficha B Recarregada');
    expect(toastMocks.error).not.toHaveBeenCalled();
  });
});

describe('AnamneseDocumentoEditor: ficha padrão com a clínica fora do ar', () => {
  const abrir = async () => {
    apiMocks.getFicha.mockResolvedValue(buildFicha('ficha-a', 'Ficha A'));
    render(<AnamneseDocumentoEditor fichaId="ficha-a" onBack={vi.fn()} />);
    return screen.findByRole('button', { name: 'Conferir se é a ficha padrão' });
  };

  it('não diz que deixou de ser a padrão: oferece conferir, e conferir não conta como alteração', async () => {
    apiMocks.clinicaBuscar.mockRejectedValueOnce(new Error('rede')).mockResolvedValue({ anamnesePadraoId: 'ficha-a' });
    const aoSujar = vi.fn();
    apiMocks.getFicha.mockResolvedValue(buildFicha('ficha-a', 'Ficha A'));
    render(<AnamneseDocumentoEditor fichaId="ficha-a" onBack={vi.fn()} onDirtyChange={aoSujar} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conferir se é a ficha padrão' }));
    expect(await screen.findByRole('button', { name: 'É a ficha padrão da clínica' })).toBeTruthy();
    expect(aoSujar).not.toHaveBeenCalledWith(true);
  });

  it('se continua fora do ar, avisa e segue oferecendo conferir', async () => {
    const botao = await abrir();
    fireEvent.click(botao);
    await waitFor(() => expect(toastMocks.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Conferir se é a ficha padrão' })).toBeTruthy();
  });
});
