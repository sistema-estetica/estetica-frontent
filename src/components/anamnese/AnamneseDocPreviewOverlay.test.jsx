import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AnamneseDocPreviewOverlay } from './AnamneseDocPreviewOverlay.jsx';

function buildState(overrides = {}) {
  return {
    fichaId: 'ficha-1',
    nome: 'Anamnese Teste',
    textoDeclaracao: 'Declaro que é verdade.',
    secoes: [
      {
        clientKey: 'sec-1',
        nome: 'Saúde Geral',
        perguntas: [
          {
            clientKey: 'q-pai',
            id: 'srv-pai',
            ordem: 1,
            obrigatorio: false,
            descricao: 'Possui alguma alergia?',
            tipoRespostaCodigo: 'booleano',
            prioridade: 'NORMAL',
            perguntaPaiId: null,
            perguntaPaiClientKey: null,
            alternativas: [],
          },
          {
            clientKey: 'q-filha',
            id: 'srv-filha',
            ordem: 2,
            obrigatorio: false,
            descricao: 'Qual alergia?',
            tipoRespostaCodigo: 'texto',
            prioridade: 'NORMAL',
            perguntaPaiId: 'srv-pai',
            perguntaPaiClientKey: null,
            alternativas: [],
          },
          {
            clientKey: 'q-multi',
            id: null,
            ordem: 3,
            obrigatorio: false,
            descricao: 'Sintomas recentes',
            tipoRespostaCodigo: 'multipla_escolha',
            prioridade: 'NORMAL',
            perguntaPaiId: null,
            perguntaPaiClientKey: null,
            alternativas: [
              { alternativa: 'Dor de cabeça', ordem: 1 },
              { alternativa: 'Febre', ordem: 2 },
              { alternativa: 'Cansaço', ordem: 3 },
            ],
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('AnamneseDocPreviewOverlay', () => {
  it('aplica padding pt-10 e scroll vertical no modo celular e alterna para equipe/documento', () => {
    render(<AnamneseDocPreviewOverlay open onClose={vi.fn()} state={buildState()} />);

    const viewport = screen.getByTestId('anamnese-preview-viewport');
    expect(viewport.className).toContain('overflow-y-auto');
    expect(viewport.className).toContain('pt-10');
    expect(viewport.className).toContain('px-4');
    expect(viewport.className).toContain('pb-6');

    fireEvent.click(screen.getByRole('button', { name: 'Equipe preenche' }));
    expect(viewport.className).toContain('overflow-y-auto');
    expect(viewport.className).toContain('p-5');

    fireEvent.click(screen.getByRole('button', { name: 'Documento assinado' }));
    expect(viewport.className).toContain('overflow-hidden');
    expect(viewport.className).not.toContain('overflow-y-auto');
  });

  it('oculta pergunta condicional antes de "Sim", exibe após "Sim" e permite limpar respostas', () => {
    render(<AnamneseDocPreviewOverlay open onClose={vi.fn()} state={buildState()} />);

    expect(screen.getByText('Possui alguma alergia?')).toBeInTheDocument();
    expect(screen.queryByText('Qual alergia?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar respostas' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sim' }));
    expect(screen.getByText('Qual alergia?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Limpar respostas' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Não' }));
    expect(screen.queryByText('Qual alergia?')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sim' }));
    expect(screen.getByText('Qual alergia?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpar respostas' }));
    expect(screen.queryByText('Qual alergia?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar respostas' })).toBeNull();
  });

  it('reseta respostas ao fechar e reabrir o preview ou trocar de ficha', () => {
    const state1 = buildState({ fichaId: 'ficha-1' });
    const state2 = buildState({ fichaId: 'ficha-2', nome: 'Outra Ficha' });
    const onClose = vi.fn();

    const { rerender } = render(
      <AnamneseDocPreviewOverlay open onClose={onClose} state={state1} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sim' }));
    expect(screen.getByText('Qual alergia?')).toBeInTheDocument();

    // Fechar e reabrir limpa estado interno
    rerender(<AnamneseDocPreviewOverlay open={false} onClose={onClose} state={state1} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(<AnamneseDocPreviewOverlay open onClose={onClose} state={state1} />);
    expect(screen.queryByText('Qual alergia?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar respostas' })).toBeNull();

    // Trocar fichaId com preview aberto também reseta via key
    fireEvent.click(screen.getByRole('button', { name: 'Sim' }));
    expect(screen.getByText('Qual alergia?')).toBeInTheDocument();

    rerender(<AnamneseDocPreviewOverlay open onClose={onClose} state={state2} />);
    expect(screen.queryByText('Qual alergia?')).toBeNull();
  });

  it('permite selecionar alternativas novas sem id individualmente sem colisão', () => {
    render(<AnamneseDocPreviewOverlay open onClose={vi.fn()} state={buildState()} />);

    const optDor = screen.getByRole('button', { name: 'Dor de cabeça' });
    const optFebre = screen.getByRole('button', { name: 'Febre' });
    const optCansaco = screen.getByRole('button', { name: 'Cansaço' });

    expect(optDor).toHaveAttribute('aria-pressed', 'false');
    expect(optFebre).toHaveAttribute('aria-pressed', 'false');
    expect(optCansaco).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(optDor);
    expect(optDor).toHaveAttribute('aria-pressed', 'true');
    expect(optFebre).toHaveAttribute('aria-pressed', 'false');
    expect(optCansaco).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(optCansaco);
    expect(optDor).toHaveAttribute('aria-pressed', 'true');
    expect(optFebre).toHaveAttribute('aria-pressed', 'false');
    expect(optCansaco).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(optDor);
    expect(optDor).toHaveAttribute('aria-pressed', 'false');
    expect(optCansaco).toHaveAttribute('aria-pressed', 'true');
  });
});
