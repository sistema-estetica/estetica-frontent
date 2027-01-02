import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { AnamneseCatalogoPicker } from './AnamneseCatalogoPicker';

describe('AnamneseCatalogoPicker', () => {
  it('busca, seleciona catálogo e permite texto livre sem limpar chips', async () => {
    const user = userEvent.setup();
    const searchFn = vi.fn().mockResolvedValue([{ id: 'a1', nome: 'Amoxicilina' }]);
    const onChange = vi.fn();

    const { rerender } = render(
      <AnamneseCatalogoPicker
        searchFn={searchFn}
        catalogoItens={[]}
        textosLivres={[]}
        onChange={onChange}
        hideAusencia
      />,
    );

    await user.type(screen.getByPlaceholderText('Buscar no catálogo…'), 'am');
    await waitFor(() => expect(searchFn).toHaveBeenCalledWith('am', { signal: expect.any(AbortSignal) }), { timeout: 2000 });
    await user.click(await screen.findByRole('button', { name: 'Amoxicilina' }));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      catalogoItens: [expect.objectContaining({ id: 'a1', nome: 'Amoxicilina' })],
      textosLivres: [],
    }));

    rerender(
      <AnamneseCatalogoPicker
        searchFn={searchFn}
        catalogoItens={[{ id: 'a1', nome: 'Amoxicilina', fonte: 'catalogo' }]}
        textosLivres={[]}
        onChange={onChange}
        hideAusencia
      />,
    );

    expect(screen.getByText('Amoxicilina').closest('[data-chip="catalogo"]')).toBeTruthy();

    await user.click(screen.getAllByRole('button', { name: /Não encontrei/i })[0]);
    await user.type(screen.getByPlaceholderText('Descreva o item…'), 'remédio amarelo');
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      catalogoItens: [expect.objectContaining({ id: 'a1' })],
      textosLivres: [expect.objectContaining({ texto: 'remédio amarelo', fonte: 'livre' })],
    }));
  }, 15000);

  it('resposta atrasada da busca anterior não troca a lista da busca atual', async () => {
    const user = userEvent.setup();
    const pedidos = {};
    const searchFn = vi.fn((q, { signal }) => new Promise((resolver) => {
      pedidos[q] = { resolver, signal };
    }));
    render(<AnamneseCatalogoPicker searchFn={searchFn} hideAusencia />);
    const campo = screen.getByPlaceholderText('Buscar no catálogo…');

    await user.type(campo, 'am');
    await waitFor(() => expect(pedidos.am).toBeTruthy(), { timeout: 2000 });
    await user.type(campo, 'o');
    expect(pedidos.am.signal.aborted).toBe(true);
    await waitFor(() => expect(pedidos.amo).toBeTruthy(), { timeout: 2000 });

    pedidos.amo.resolver([{ id: '2', nome: 'Amoxicilina' }]);
    expect(await screen.findByRole('button', { name: 'Amoxicilina' })).toBeInTheDocument();
    pedidos.am.resolver([{ id: '1', nome: 'Ambroxol' }]);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('button', { name: 'Ambroxol' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Amoxicilina' })).toBeInTheDocument();
  }, 15000);

  it('distinguie chip de catálogo e chip de texto', () => {
    render(
      <AnamneseCatalogoPicker
        catalogoItens={[{ id: '1', nome: 'Dipirona' }]}
        textosLivres={[{ idLocal: 't1', texto: 'comprimido rosa', fonte: 'livre' }]}
        readOnly
      />,
    );
    expect(screen.getByText('Dipirona').closest('[data-chip="catalogo"]')).toBeTruthy();
    expect(screen.getByText('comprimido rosa').closest('[data-chip="livre"]')).toBeTruthy();
  });
});
