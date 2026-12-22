import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmarUsarItemDoPlano } from './ConfirmarUsarItemDoPlano.jsx';

vi.mock('../../services/api', () => ({ atendimentosApi: { buscarMapa: vi.fn() } }));

const pedido = (fotos = 2, descricaoFica = false) => ({
  nomeDoPlano: 'Toxina botulínica',
  perdas: {
    linhas: [
      { chave: 'linha-0', nome: 'Preenchimento labial', mesmoItemDoPlano: false, temMapa: true, temDescricao: true },
      { chave: 'linha-1', nome: 'Limpeza de pele', mesmoItemDoPlano: false, temMapa: false, temDescricao: false },
    ],
    fotos,
    descricaoFica,
  },
});

describe('ConfirmarUsarItemDoPlano', () => {
  afterEach(cleanup);

  it('fechado sem pedido', () => {
    render(<ConfirmarUsarItemDoPlano pedido={null} onVoltar={vi.fn()} onConfirmar={vi.fn()} />);
    expect(screen.queryByText('Usar item do plano?')).toBeNull();
  });

  it('mostra o item do plano, o que será apagado e que as fotos ficam', () => {
    render(<ConfirmarUsarItemDoPlano pedido={pedido()} onVoltar={vi.fn()} onConfirmar={vi.fn()} />);
    expect(screen.getByText('Usar item do plano?')).toBeTruthy();
    expect(screen.getByText('Toxina botulínica')).toBeTruthy();
    const lista = screen.getByTestId('usar-plano-perdas');
    expect(lista.textContent).toContain('Preenchimento labial, com mapa de aplicação e descrição');
    expect(lista.textContent).toContain('Limpeza de pele');
    expect(screen.getByText('As 2 fotos já tiradas continuam na consulta.')).toBeTruthy();
  });

  it('uma foto no singular; sem foto, sem a frase', () => {
    const { rerender } = render(<ConfirmarUsarItemDoPlano pedido={pedido(1)} onVoltar={vi.fn()} onConfirmar={vi.fn()} />);
    expect(screen.getByText('A foto já tirada continua na consulta.')).toBeTruthy();
    rerender(<ConfirmarUsarItemDoPlano pedido={pedido(0)} onVoltar={vi.fn()} onConfirmar={vi.fn()} />);
    expect(screen.queryByText(/continua(m)? na consulta/)).toBeNull();
  });

  it('com descrição na consulta, avisa que ela continua junto das fotos', () => {
    const { rerender } = render(<ConfirmarUsarItemDoPlano pedido={pedido(2, true)} onVoltar={vi.fn()} onConfirmar={vi.fn()} />);
    expect(screen.getByText('A descrição e as 2 fotos já tiradas continuam na consulta.')).toBeTruthy();
    rerender(<ConfirmarUsarItemDoPlano pedido={pedido(0, true)} onVoltar={vi.fn()} onConfirmar={vi.fn()} />);
    expect(screen.getByText('A descrição já escrita continua na consulta.')).toBeTruthy();
  });

  it('"Voltar" e Esc só fecham; "Usar item do plano" confirma', () => {
    const onVoltar = vi.fn();
    const onConfirmar = vi.fn();
    render(<ConfirmarUsarItemDoPlano pedido={pedido()} onVoltar={onVoltar} onConfirmar={onConfirmar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(onVoltar).toHaveBeenCalledTimes(1);
    expect(onConfirmar).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onVoltar).toHaveBeenCalledTimes(2);
    expect(onConfirmar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Usar item do plano' }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });
});
