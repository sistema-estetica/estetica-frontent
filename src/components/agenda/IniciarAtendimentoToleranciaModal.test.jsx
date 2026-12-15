import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IniciarAtendimentoToleranciaModal } from './IniciarAtendimentoToleranciaModal.jsx';

afterEach(() => {
  cleanup();
});

describe('IniciarAtendimentoToleranciaModal — variant otherDay', () => {
  it('exibe título, horário previsto, indicação de futuro, data DD/MM/AAAA e trava anti-duplo-clique', () => {
    const onCancel = vi.fn();
    const onStartAnyway = vi.fn();

    render(
      <IniciarAtendimentoToleranciaModal
        variant="otherDay"
        scheduledDateLabel="15/10/2026"
        scheduledTimeLabel="14:30"
        isPastDay={false}
        onCancel={onCancel}
        onStartAnyway={onStartAnyway}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-labelledby')).toBe('ini-tol-other-day-title');
    expect(screen.getByRole('heading', { name: /Agendamento de outro dia/i }).id).toBe(
      'ini-tol-other-day-title',
    );
    expect(screen.getByText(/14:30 \(agendamento futuro\)/)).toBeTruthy();
    expect(
      screen.getByText('Este agendamento é de 15/10/2026. Iniciar mesmo assim?'),
    ).toBeTruthy();

    const startBtn = screen.getByRole('button', { name: 'Iniciar atendimento' });
    expect(startBtn.disabled).toBe(false);

    fireEvent.click(startBtn);
    expect(onStartAnyway).toHaveBeenCalledTimes(1);
    expect(startBtn.disabled).toBe(true);

    // Segundo clique não deve disparar novamente
    fireEvent.click(startBtn);
    expect(onStartAnyway).toHaveBeenCalledTimes(1);
  });

  it('indica agendamento passado quando isPastDay=true e permite cancelar', () => {
    const onCancel = vi.fn();
    const onStartAnyway = vi.fn();

    render(
      <IniciarAtendimentoToleranciaModal
        variant="otherDay"
        scheduledDateLabel="01/10/2026"
        scheduledTimeLabel="09:00"
        isPastDay
        onCancel={onCancel}
        onStartAnyway={onStartAnyway}
      />,
    );

    expect(screen.getByText(/09:00 \(agendamento passado\)/)).toBeTruthy();
    expect(
      screen.getByText('Este agendamento é de 01/10/2026. Iniciar mesmo assim?'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onStartAnyway).not.toHaveBeenCalled();
  });

  it('mantém variante late acionando onStartAnyway com trava anti-duplo-clique', () => {
    const onStartAnyway = vi.fn();

    render(
      <IniciarAtendimentoToleranciaModal
        variant="late"
        scheduledTimeLabel="09:00"
        nowTimeLabel="09:45"
        atrasoTexto="45 min de atraso"
        onStartAnyway={onStartAnyway}
      />,
    );

    const startBtn = screen.getByRole('button', { name: 'Iniciar atendimento' });
    fireEvent.click(startBtn);
    fireEvent.click(startBtn);
    expect(onStartAnyway).toHaveBeenCalledTimes(1);
    expect(startBtn.disabled).toBe(true);
  });
});
