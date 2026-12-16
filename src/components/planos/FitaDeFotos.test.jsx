import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

vi.mock('../patients/GaleriaArquivoImage.jsx', () => ({ GaleriaArquivoImage: ({ fotoId }) => <span data-testid="mini">{fotoId}</span> }));

const { FitaDeFotos } = await import('./FitaDeFotos.jsx');
const { inicioDaJanela, quantasCabem } = await import('./fitaDeFotosJanela.js');

const fotos = Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, serverId: `f${i}`, url: `u${i}`, dataReferencia: i < 15 ? '2026-11-10' : '2026-11-20' }));

describe('FitaDeFotos', () => {
  it('conta quantas cabem (com lugar para as setas) e mantém a foto atual à vista', () => {
    expect(quantasCabem(0)).toBe(8);
    expect(quantasCabem(320)).toBe(3);
    expect(quantasCabem(1000)).toBe(15);
    expect(inicioDaJanela(0, 8, 30)).toBe(0);
    expect(inicioDaJanela(15, 8, 30)).toBe(11);
    expect(inicioDaJanela(29, 8, 30)).toBe(22);
    expect(inicioDaJanela(2, 8, 5)).toBe(0);
  });

  it('com muitas fotos carrega só as que cabem, e as setas passam de página sem trocar a foto', () => {
    const onEscolher = vi.fn();
    render(<FitaDeFotos fotos={fotos} indice={0} onEscolher={onEscolher} pacienteId="p" />);
    expect(screen.getAllByTestId('mini')).toHaveLength(8);
    expect(screen.getByText('1 a 8 de 30 fotos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fotos anteriores' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Próximas fotos' }));
    expect(screen.getByText('9 a 16 de 30 fotos')).toBeInTheDocument();
    expect(onEscolher).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: /^Foto 10 de 30/ }));
    expect(onEscolher).toHaveBeenCalledWith(9);
  });

  it('a janela acompanha a foto atual (setas do teclado) e some com uma foto só', () => {
    const { rerender, container } = render(<FitaDeFotos fotos={fotos} indice={0} onEscolher={() => {}} pacienteId="p" />);
    rerender(<FitaDeFotos fotos={fotos} indice={20} onEscolher={() => {}} pacienteId="p" />);
    expect(screen.getByRole('option', { selected: true })).toHaveAccessibleName(/^Foto 21 de 30 · 20\/11\/2026/);
    rerender(<FitaDeFotos fotos={fotos.slice(0, 1)} indice={0} onEscolher={() => {}} pacienteId="p" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('poucas fotos: todas à vista, sem setas nem contagem', () => {
    render(<FitaDeFotos fotos={fotos.slice(0, 4)} indice={1} onEscolher={() => {}} pacienteId="p" />);
    expect(screen.getAllByTestId('mini')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Próximas fotos' })).not.toBeInTheDocument();
  });
});
