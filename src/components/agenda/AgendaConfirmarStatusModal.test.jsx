import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AgendaConfirmarStatusModal, TRAVA_TOQUE_DUPLO_MS } from './AgendaConfirmarStatusModal.jsx';

const itens = [
  { agendaId: 'ag-1', pacienteNome: 'Maria Souza', procedimentoNome: 'Botox', horaInicio: '14:00:00' },
];

function desenhar(props = {}) {
  const onConfirmar = vi.fn();
  const onVoltar = vi.fn();
  render(
    <AgendaConfirmarStatusModal
      open
      acao="nao_compareceu"
      items={itens}
      onConfirmar={onConfirmar}
      onVoltar={onVoltar}
      {...props}
    />,
  );
  return { onConfirmar, onVoltar };
}

describe('AgendaConfirmarStatusModal', () => {
  it('fechada não desenha nada', () => {
    desenhar({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fica na camada acima do resumo do dia e do detalhe da semana', () => {
    desenhar();
    expect(screen.getByRole('dialog').closest('.fixed').style.zIndex).toBe('230');
  });

  it('mostra a hora sem os segundos', () => {
    desenhar();
    expect(screen.getByText('14:00')).toBeInTheDocument();
  });

  it('Esc volta sem confirmar e não chega às janelas de baixo', () => {
    const { onConfirmar, onVoltar } = desenhar();
    const janelaDeBaixo = vi.fn();
    window.addEventListener('keydown', janelaDeBaixo);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    window.removeEventListener('keydown', janelaDeBaixo);

    expect(onVoltar).toHaveBeenCalledTimes(1);
    expect(onConfirmar).not.toHaveBeenCalled();
    expect(janelaDeBaixo).not.toHaveBeenCalled();
  });

  it('toque no fundo logo depois de abrir é ignorado; depois da trava, volta', () => {
    vi.useFakeTimers();
    try {
      const { onVoltar } = desenhar();
      const fundo = screen.getByRole('dialog').parentElement.querySelector('[aria-hidden="true"]');
      fireEvent.click(fundo);
      expect(onVoltar).not.toHaveBeenCalled();

      vi.advanceTimersByTime(TRAVA_TOQUE_DUPLO_MS + 10);
      fireEvent.click(fundo);
      expect(onVoltar).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gravando: botões travados e Esc não fecha', () => {
    const { onConfirmar, onVoltar } = desenhar({ gravando: true });
    expect(screen.getByRole('button', { name: 'Gravando…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onVoltar).not.toHaveBeenCalled();
    expect(onConfirmar).not.toHaveBeenCalled();
  });
});
