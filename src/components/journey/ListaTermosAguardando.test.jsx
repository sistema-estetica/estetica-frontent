import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { ListaTermosAguardando } from './ListaTermosAguardando.jsx';

describe('ListaTermosAguardando', () => {
  it('troca o termo ao clicar em qualquer lugar do cartão não aberto, sem disparar duplo clique no botão', () => {
    const onAbrir = vi.fn();
    render(
      <ListaTermosAguardando
        ids={['t1', 't2']}
        termoAbertoId="t1"
        idsFilaExigida={new Set()}
        tituloDe={(id) => (id === 't1' ? 'Sutura' : 'LED')}
        onAbrir={onAbrir}
      />,
    );

    // Clicar no cartão já aberto não chama onAbrir
    fireEvent.click(screen.getByText('Sutura'));
    expect(onAbrir).not.toHaveBeenCalled();

    // Clicar no título do outro termo já abre
    fireEvent.click(screen.getByText('LED'));
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(onAbrir).toHaveBeenLastCalledWith('t2');

    // Clicar no botão "Ler e Assinar" chama apenas uma vez (stopPropagation)
    onAbrir.mockClear();
    const btn = screen.getByRole('button', { name: 'Ler e Assinar' });
    fireEvent.click(btn);
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(onAbrir).toHaveBeenLastCalledWith('t2');
    expect(btn.closest('.rounded-xl')?.querySelectorAll('button button')).toHaveLength(0);
  });
});
