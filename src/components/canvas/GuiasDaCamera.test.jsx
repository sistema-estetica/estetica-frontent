import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

vi.mock('../../services/api.js', () => ({
  pacientesGaleriaApi: { list: vi.fn(async () => ({ fotos: [] })), fetchArquivoBlob: vi.fn() },
}));

const { ProcedureCameraWidget } = await import('./ProcedureCameraWidget.jsx');

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const abrir = (extra = {}) =>
  render(
    <ProcedureCameraWidget
      visible
      photoModalOpen
      closePhotoModal={vi.fn()}
      openPhotoModal={vi.fn()}
      fotosDaSessao={[{ url: 'blob:antes', meta: { categoria: 'antes' } }]}
      {...extra}
    />,
  );

describe('Guias da câmera (complemento: nada muda se ficarem desligadas)', () => {
  it('desligadas por padrão: sem grade e sem foto fantasma', () => {
    abrir();
    expect(screen.getByRole('button', { name: /Grade/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('foto-fantasma')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capturar' })).toBeInTheDocument();
  });

  it('foto fantasma mostra a foto anterior por cima, com transparência ajustável, e lembra a escolha', () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: /Foto fantasma/ }));
    const fantasma = screen.getByTestId('foto-fantasma');
    expect(fantasma).toHaveAttribute('src', 'blob:antes');
    expect(fantasma.style.opacity).toBe('0.4');
    fireEvent.change(screen.getByRole('slider', { name: 'Transparência da foto fantasma' }), { target: { value: '60' } });
    expect(screen.getByTestId('foto-fantasma').style.opacity).toBe('0.6');
    expect(JSON.parse(localStorage.getItem('esteli_camera_guias'))).toMatchObject({ fantasma: true, opacidade: 60 });
  });

  it('sem foto anterior, a foto fantasma fica desabilitada', () => {
    abrir({ fotosDaSessao: [] });
    expect(screen.getByRole('button', { name: /Foto fantasma/ })).toBeDisabled();
  });

  it('com a prévia da foto tirada, as guias saem da frente', () => {
    localStorage.setItem('esteli_camera_guias', JSON.stringify({ grade: true, fantasma: true, opacidade: 40 }));
    abrir({ photoPreviewUrl: 'blob:previa' });
    expect(screen.queryByTestId('foto-fantasma')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
  });
});
