import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanoEncerrarConfirmModal } from './PlanoEncerrarConfirmModal.jsx';

describe('PlanoEncerrarConfirmModal', () => {
  afterEach(cleanup);

  it('não renderiza quando open=false', () => {
    const { container } = render(
      <PlanoEncerrarConfirmModal open={false} onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('exibe nota discreta quando agendamentosFuturosCount=0', () => {
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={0}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Cancelar plano?' })).toBeTruthy();
    expect(
      screen.getByText(/O plano deixará de estar ativo e o tratamento será interrompido/i),
    ).toBeTruthy();
    expect(
      screen.getByText('Agendamentos existentes na Agenda não são cancelados automaticamente.'),
    ).toBeTruthy();
    expect(screen.queryByText(/vinculado/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Manter plano' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar plano' })).toBeTruthy();
  });

  it('exibe alerta âmbar no singular quando agendamentosFuturosCount=1', () => {
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={1}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    const alerta = screen.getByText(
      '1 agendamento futuro vinculado não será cancelado automaticamente. Se necessário, cancele-o na Agenda.',
    );
    expect(alerta.className).toContain('bg-amber-50');
    expect(alerta.className).toContain('border-amber-200');
  });

  it('exibe alerta âmbar no plural quando agendamentosFuturosCount>1', () => {
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={3}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    const alerta = screen.getByText(
      '3 agendamentos futuros vinculados não serão cancelados automaticamente. Se necessário, cancele-os na Agenda.',
    );
    expect(alerta.className).toContain('bg-amber-50');
  });

  it('aciona onCancel em Manter plano, Fechar, Escape e backdrop, e onConfirm em Cancelar plano', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={2}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Manter plano' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onCancel).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(3);

    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onCancel).toHaveBeenCalledTimes(4);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar plano' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
