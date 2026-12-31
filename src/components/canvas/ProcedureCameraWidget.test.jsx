/** Widget flutuante da câmera: só "Tirar foto"; sem botão de upload de arquivos. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProcedureCameraWidget } from './ProcedureCameraWidget.jsx';

describe('ProcedureCameraWidget', () => {
  it('mostra Tirar foto e não oferece Upload nem seletor de arquivo', () => {
    const { container } = render(<ProcedureCameraWidget visible openPhotoModal={() => {}} />);
    expect(screen.getByRole('button', { name: 'Tirar foto durante o procedimento' })).toBeInTheDocument();
    expect(screen.queryByText('Upload')).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('posiciona o FAB abaixo do painel lateral (z-[25]) sem sobrepor a barra direita nem a bottom bar mobile', () => {
    render(<ProcedureCameraWidget visible openPhotoModal={() => {}} />);
    const botao = screen.getByRole('button', { name: 'Tirar foto durante o procedimento' });
    const flutuante = botao.parentElement;

    expect(flutuante.className).toContain('z-[25]');
    expect(flutuante.className).toContain('bottom-[72px]');
    expect(flutuante.className).toContain('sm:bottom-6');
    expect(flutuante.className).toContain('sm:right-[92px]');
    expect(flutuante.className).not.toContain('z-[55]');
    expect(flutuante.className).not.toContain('top-1/2');
  });

  it('mantém o modal da câmera em z-[60] quando aberto', () => {
    const { container } = render(
      <ProcedureCameraWidget
        visible
        photoModalOpen
        openPhotoModal={() => {}}
        closePhotoModal={() => {}}
        videoRef={{ current: null }}
      />,
    );
    const fundoModal = container.querySelector('.z-\\[60\\]');
    expect(fundoModal).toBeInTheDocument();
    expect(fundoModal.className).toContain('fixed');
    expect(fundoModal.className).toContain('inset-0');
  });
});
