import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfirmarTrocaPacienteConsultaModal } from './ConfirmarTrocaPacienteConsultaModal.jsx';

describe('ConfirmarTrocaPacienteConsultaModal', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('não renderiza quando open=false ou consultaAberta=null', () => {
    const { rerender } = render(
      <ConfirmarTrocaPacienteConsultaModal
        open={false}
        consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm: '2026-10-06T12:00:00.000Z' }}
        totalOutrasAbertas={1}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={vi.fn()}
        onConfirmarNova={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(
      <ConfirmarTrocaPacienteConsultaModal
        open
        consultaAberta={null}
        totalOutrasAbertas={0}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={vi.fn()}
        onConfirmarNova={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('abre na camada ViewportDialogLayerContext=235 acima de AgendaDaySheet e ToleranciaModal', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-06T12:15:00.000Z'));

    render(
      <ConfirmarTrocaPacienteConsultaModal
        open
        consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm: '2026-10-06T12:00:00.000Z' }}
        totalOutrasAbertas={1}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={vi.fn()}
        onConfirmarNova={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.parentElement?.style.zIndex).toBe('235');
    expect(dialog).toHaveTextContent('Maria Souza');
    expect(dialog).toHaveTextContent('há 15 min');
    expect(dialog).toHaveTextContent('Carlos Eduardo');
    expect(dialog).not.toHaveTextContent('outra');
  });

  it('formata tempo em horas e minutos quando >= 60 min', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-06T13:05:00.000Z'));

    render(
      <ConfirmarTrocaPacienteConsultaModal
        open
        consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm: '2026-10-06T12:00:00.000Z' }}
        totalOutrasAbertas={1}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={vi.fn()}
        onConfirmarNova={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveTextContent('há 1h05');
  });

  it.each([null, undefined, '', 'data-invalida'])(
    'omite o tempo decorrido sem exibir NaN quando iniciadoEm=%s',
    (iniciadoEm) => {
      render(
        <ConfirmarTrocaPacienteConsultaModal
          open
          consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm }}
          totalOutrasAbertas={1}
          novoPacienteNome="Carlos Eduardo"
          onVoltarParaAberta={vi.fn()}
          onConfirmarNova={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog.textContent).not.toMatch(/NaN/);
      expect(dialog.textContent).not.toMatch(/há /);
    },
  );

  it('indica quantidade adicional quando totalOutrasAbertas > 1', () => {
    const { rerender } = render(
      <ConfirmarTrocaPacienteConsultaModal
        open
        consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm: null }}
        totalOutrasAbertas={2}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={vi.fn()}
        onConfirmarNova={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('(+ 1 outra)');

    rerender(
      <ConfirmarTrocaPacienteConsultaModal
        open
        consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm: null }}
        totalOutrasAbertas={3}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={vi.fn()}
        onConfirmarNova={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('(+ 2 outras)');
  });

  it('dispara callbacks corretos para voltar, confirmar nova, cancelar e Escape', () => {
    const onVoltarParaAberta = vi.fn();
    const onConfirmarNova = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmarTrocaPacienteConsultaModal
        open
        consultaAberta={{ id: 'c1', pacienteNome: 'Maria Souza', iniciadoEm: '2026-10-06T12:00:00.000Z' }}
        totalOutrasAbertas={1}
        novoPacienteNome="Carlos Eduardo"
        onVoltarParaAberta={onVoltarParaAberta}
        onConfirmarNova={onConfirmarNova}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Voltar para Maria Souza' }));
    expect(onVoltarParaAberta).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar também para Carlos Eduardo' }));
    expect(onConfirmarNova).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onVoltarParaAberta).toHaveBeenCalledTimes(1);
    expect(onConfirmarNova).toHaveBeenCalledTimes(1);
  });
});
