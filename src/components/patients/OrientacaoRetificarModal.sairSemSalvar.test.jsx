import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { OrientacaoRetificarModal } from './OrientacaoRetificarModal.jsx';

afterEach(cleanup);

const BLOCOS = [{ procedimentoNome: 'Toxina Botulínica', itens: ['Não deitar por 4 horas'] }];
const abre = (onClose) =>
  render(<OrientacaoRetificarModal open blocosIniciais={BLOCOS} onClose={onClose} onConfirmar={vi.fn()} />);
const janela = () => screen.getByRole('dialog', { name: /Retificar orientações/ });
const digita = () =>
  fireEvent.change(screen.getByPlaceholderText(/Adicionar novo cuidado/i), { target: { value: 'Evitar sol' } });

describe('retificar orientações: não fecha sem querer', () => {
  it('toque no fundo não fecha', () => {
    const fechar = vi.fn();
    abre(fechar);
    fireEvent.click(janela());
    digita();
    fireEvent.click(janela());
    expect(fechar).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Sair sem salvar' })).toBeNull();
  });

  it('sem mudança: X, Cancelar e Esc fecham direto', () => {
    const fechar = vi.fn();
    abre(fechar);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar retificação' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fechar).toHaveBeenCalledTimes(3);
  });

  it('com texto digitado: Cancelar pergunta; continuar mantém o texto; sair fecha', () => {
    const fechar = vi.fn();
    abre(fechar);
    digita();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('heading', { name: 'Sair sem salvar?' })).toBeVisible();
    expect(fechar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByPlaceholderText(/Adicionar novo cuidado/i)).toHaveValue('Evitar sol');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar retificação' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    expect(fechar).toHaveBeenCalledTimes(1);
  });

  it('com tópico removido: Esc pergunta e o segundo Esc só fecha a pergunta', () => {
    const fechar = vi.fn();
    abre(fechar);
    fireEvent.click(screen.getByRole('button', { name: 'Remover tópico 1' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Sair sem salvar' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fechar).not.toHaveBeenCalled();
    expect(janela()).toBeInTheDocument();
  });
});

describe('retificar orientações: camada da pergunta', () => {
  it('a pergunta abre acima da janela (z-365)', () => {
    abre(vi.fn());
    digita();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    const camada = screen.getByRole('heading', { name: 'Sair sem salvar?' }).closest('.fixed');
    expect(Number(camada.style.zIndex)).toBeGreaterThan(365);
  });
});

describe('retificar orientações: fechada, a janela não guarda a edição', () => {
  it('reaberta para outro envio (mesma montagem), mostra o texto do outro envio', () => {
    const props = { onClose: vi.fn(), onConfirmar: vi.fn() };
    const { rerender } = render(<OrientacaoRetificarModal open blocosIniciais={BLOCOS} {...props} />);
    digita();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByText('Evitar sol')).toBeInTheDocument();

    // a ficha fecha a janela depois de gravar, sem passar pelo Cancelar
    rerender(<OrientacaoRetificarModal open={false} blocosIniciais={undefined} {...props} />);
    const outro = [{ procedimentoNome: 'Preenchimento Labial', itens: ['Gelo por 10 minutos'] }];
    rerender(<OrientacaoRetificarModal open blocosIniciais={outro} {...props} />);

    expect(screen.getByText('Gelo por 10 minutos')).toBeInTheDocument();
    expect(screen.queryByText('Evitar sol')).toBeNull();
    expect(screen.queryByText('Não deitar por 4 horas')).toBeNull();
  });
});
