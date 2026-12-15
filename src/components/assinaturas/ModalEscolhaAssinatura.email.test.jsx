import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModalEscolhaAssinatura } from './ModalEscolhaAssinatura.jsx';

describe('ModalEscolhaAssinatura · por e-mail', () => {
  it('mostra "Por e-mail" só quando a opção e o handler existem', () => {
    const escolherEmail = vi.fn();
    const { rerender } = render(
      <ModalEscolhaAssinatura open onClose={() => {}} opcoes={{ qrCode: true, email: true }} onSelectQrCode={() => {}} />,
    );
    expect(screen.queryByText('Por e-mail')).toBeNull();
    rerender(
      <ModalEscolhaAssinatura
        open
        onClose={() => {}}
        opcoes={{ qrCode: true, email: true }}
        onSelectQrCode={() => {}}
        onSelectEmail={escolherEmail}
      />,
    );
    fireEvent.click(screen.getByText('Por e-mail'));
    expect(escolherEmail).toHaveBeenCalledTimes(1);
  });
});
