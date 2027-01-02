import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { useConfirmarRemocaoFoto } from './useConfirmarRemocaoFoto.jsx';

const blob = new Blob(['a']);
const f1 = { url: 'blob:1', blob };
const f2 = { url: 'blob:2', meta: { fotoId: 'id2' } };

function Tela({ fotos, remover }) {
  const { pedir, janelaRemoverFoto } = useConfirmarRemocaoFoto({ procedimento: fotos }, { procedimento: remover });
  return (
    <>
      {fotos.map((f, i) => <button key={f.url} type="button" onClick={() => pedir('procedimento', i)}>{`lixeira ${i}`}</button>)}
      {janelaRemoverFoto}
    </>
  );
}
const confirmar = () => screen.getByRole('button', { name: 'Remover foto' });

describe('useConfirmarRemocaoFoto', () => {
  it('a lixeira pergunta antes; só o Remover foto remove', async () => {
    const user = userEvent.setup();
    const remover = vi.fn();
    render(<Tela fotos={[f1, f2]} remover={remover} />);
    await user.click(screen.getByText('lixeira 1'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Remover esta foto?');
    expect(remover).not.toHaveBeenCalled();
    await user.click(confirmar());
    expect(remover).toHaveBeenCalledExactlyOnceWith(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['Cancelar', (user) => user.click(screen.getByRole('button', { name: 'Cancelar' }))],
    ['Esc', (user) => user.keyboard('{Escape}')],
    ['toque fora', (user) => user.click(screen.getByRole('dialog').parentElement)],
  ])('%s fecha sem remover', async (_nome, sair) => {
    const user = userEvent.setup();
    const remover = vi.fn();
    render(<Tela fotos={[f1]} remover={remover} />);
    await user.click(screen.getByText('lixeira 0'));
    await sair(user);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(remover).not.toHaveBeenCalled();
  });

  it('lista mudou com a janela aberta: remove a foto escolhida, não a que ocupou o lugar', async () => {
    const user = userEvent.setup();
    const remover = vi.fn();
    const { rerender } = render(<Tela fotos={[f1, f2]} remover={remover} />);
    await user.click(screen.getByText('lixeira 0'));
    rerender(<Tela fotos={[f2, { url: 'https://r2/1', blob, meta: { fotoId: 'id1' } }]} remover={remover} />);
    await user.click(confirmar());
    expect(remover).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('foto que já saiu da lista: nada é removido', async () => {
    const user = userEvent.setup();
    const remover = vi.fn();
    const { rerender } = render(<Tela fotos={[f1, f2]} remover={remover} />);
    await user.click(screen.getByText('lixeira 0'));
    rerender(<Tela fotos={[f2]} remover={remover} />);
    await user.click(confirmar());
    expect(remover).not.toHaveBeenCalled();
  });
});
