import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useConfirmacaoForaDisp } from './ConfirmacaoForaDispModal.jsx';

it('pergunta o que foi pedido e, sem pedido, a de fora do horário', async () => {
  const { result } = renderHook(() => useConfirmacaoForaDisp());
  const tela = render(null);
  const abrir = (...args) => {
    let r;
    act(() => { r = result.current.abrirConfirmacao(...args); });
    tela.rerender(result.current.modal);
    return r;
  };
  let resposta;
  resposta = abrir({ titulo: 'Dia de feriado', texto: 'É feriado. Confirmar mesmo assim?' });
  expect(screen.getByRole('dialog', { name: 'Dia de feriado' })).toHaveTextContent('É feriado.');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  expect(await resposta).toBe(true);

  resposta = abrir();
  expect(screen.getByRole('dialog', { name: 'Fora do horário do profissional' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(await resposta).toBe(false);
});
