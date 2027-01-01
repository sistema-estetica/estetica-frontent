import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

vi.mock('./FotoGaleria.jsx', () => ({ FotoGaleria: ({ foto }) => <span data-testid="foto">{foto.id}</span> }));

const { GaleriaComparar } = await import('./GaleriaComparar.jsx');

const f = (id, dia, momento) => ({ id, dia, momento, procs: [{ nome: 'Toxina', cor: '#7c3aed' }], nomesProcs: ['Toxina'], planejamentoId: 'p1' });
const a = f('a', '2026-12-05', 'antes');
const b = f('b', '2026-12-20', 'depois');
const c = f('c', '2026-12-10', 'pos_imediato');

const montar = (props = {}) => {
  const p = { onFechar: vi.fn(), onTrocar: vi.fn(), onExportar: vi.fn(), ...props };
  render(<GaleriaComparar fotos={[a, b]} opcoes={[a, b, c]} rotuloPlano={() => 'Rejuvenescimento'} pacienteId="p" {...p} />);
  return p;
};

describe('GaleriaComparar', () => {
  it('cabeçalho diz o procedimento, os dias e o plano; lado a lado com o selo e os controles dentro da foto', () => {
    montar();
    expect(screen.getByText('15 dias depois')).toBeInTheDocument();
    expect(screen.getByText(/Rejuvenescimento/)).toBeInTheDocument();
    expect(screen.getByTestId('quadro-antes')).toBeInTheDocument();
    expect(screen.getByTestId('quadro-depois')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Zoom junto/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('Deslizar troca para a cortina, com um selo por foto e sem a chave de zoom junto', () => {
    montar();
    fireEvent.click(screen.getByRole('radio', { name: /Deslizar/ }));
    const cortina = screen.getByTestId('cortina');
    expect(within(cortina).getByText(/Antes · 05\/12/)).toBeInTheDocument();
    expect(within(cortina).getByText(/Depois · 20\/12/)).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Zoom junto/ })).not.toBeInTheDocument();
  });

  it('Trocar abre a folha sem a foto do outro lado e devolve a escolhida', () => {
    const p = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar a foto do antes' }));
    const folha = screen.getByRole('dialog', { name: 'Trocar a foto do antes' });
    expect(within(folha).queryByRole('button', { name: /20\/12\/2026/ })).not.toBeInTheDocument();
    fireEvent.click(within(folha).getByRole('button', { name: /10\/12\/2026/ }));
    expect(p.onTrocar).toHaveBeenCalledWith(0, c);
  });

  it('Esc fecha a folha primeiro e depois a comparação; baixar manda os 2 enquadramentos', () => {
    const p = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar a foto do depois' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Trocar a foto/ })).not.toBeInTheDocument();
    expect(p.onFechar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Baixar/ }));
    expect(p.onExportar).toHaveBeenCalledWith([{ z: 1, x: 0, y: 0, giro: 0, inclina: 0 }, { z: 1, x: 0, y: 0, giro: 0, inclina: 0 }]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(p.onFechar).toHaveBeenCalled();
  });

  it('Ajustar gira 90° e endireita só aquele lado, e o giro vai junto para a imagem baixada', () => {
    const p = montar();
    fireEvent.click(screen.getAllByRole('button', { name: 'Ajustar a foto do depois' })[0]);
    const folha = screen.getByRole('dialog', { name: 'Ajustar a foto do depois' });
    fireEvent.click(within(folha).getByRole('button', { name: /Girar 90/ }));
    fireEvent.change(within(folha).getByRole('slider', { name: 'Endireitar a foto do depois' }), { target: { value: '3.5' } });
    expect(within(folha).getByText('+3.5°')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Ajustar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Comparar fotos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Baixar/ }));
    expect(p.onExportar).toHaveBeenCalledWith([
      { z: 1, x: 0, y: 0, giro: 0, inclina: 0 },
      { z: 1, x: 0, y: 0, giro: 90, inclina: 3.5 },
    ]);
  });

  it('a foto que muda de lado leva o giro dela; a nova começa sem ajuste', () => {
    const onExportar = vi.fn();
    const base = { opcoes: [a, b, c], pacienteId: 'p', onFechar: vi.fn(), onTrocar: vi.fn(), onExportar };
    const { rerender } = render(<GaleriaComparar fotos={[a, c]} {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /Ajustar a foto do depois/i }));
    fireEvent.click(screen.getByRole('button', { name: /Girar/i }));
    rerender(<GaleriaComparar fotos={[c, b]} {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /^Baixar/ }));
    const [antes, depois] = onExportar.mock.calls[0][0];
    expect(antes.giro).not.toBe(0);
    expect(depois.giro).toBe(0);
  });
});
