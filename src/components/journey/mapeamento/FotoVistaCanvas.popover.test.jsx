// Popover de dose do ponto: abre fora da área cortada da foto (document.body) e o toque dentro dele não o fecha.
import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FotoVistaCanvas } from './FotoVistaCanvas.jsx';

vi.mock('react-zoom-pan-pinch', () => ({
  TransformWrapper: (props) => props.children({ state: {} }),
  TransformComponent: ({ children }) => <div>{children}</div>,
}));
vi.mock('../../ui/ProtectedPatientMedia.jsx', () => ({
  ProtectedPatientMedia: React.forwardRef((props, ref) => (
    <img ref={ref} alt="paciente" src={props.src} width={100} height={100} />
  )),
}));
vi.mock('./MapaMarcacoesOverlay.jsx', () => ({
  MapaMarcacoesOverlay: ({ pontos, onMarkerPointerDown }) => (
    <>
      {pontos.map((p) => (
        <button key={p.localId} type="button" data-testid={`marcador-${p.localId}`} onPointerDown={(e) => onMarkerPointerDown(e, p)}>
          marcador
        </button>
      ))}
    </>
  ),
}));
vi.mock('./TracadoEmProgresso.jsx', () => ({ TracadoEmProgresso: () => null }));

const PONTO = { localId: 'p1', posX: 50, posY: 80, quantidade: 2, tamanho: 1, ordem: 1 };
const base = {
  vistaAtual: 'frontal',
  foto: { displayUrl: 'https://exemplo.com/foto.jpg' },
  displayUrl: 'https://exemplo.com/foto.jpg',
  procedimentoArmado: { id: 'cat-1', nome: 'Toxina' },
  pontosVista: [{ catalogoId: 'cat-1', nome: 'Toxina', pontos: [PONTO] }],
  readOnly: false,
};

function montar(props = {}) {
  const onEditarPonto = vi.fn();
  const onRemovePonto = vi.fn();
  const r = render(<FotoVistaCanvas {...base} onEditarPonto={onEditarPonto} onRemovePonto={onRemovePonto} {...props} />);
  return { ...r, onEditarPonto, onRemovePonto, area: r.container.querySelector('.touch-none') };
}

describe('FotoVistaCanvas - popover de dose do ponto', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0,
    });
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('abre em document.body, fora da área da foto que corta o que passa da borda', () => {
    const q = montar();
    fireEvent.pointerDown(q.getByTestId('marcador-p1'));
    const popover = screen.getByRole('dialog');
    expect(q.area.contains(popover)).toBe(false);
    expect(popover.closest('.overflow-hidden')).toBeNull();
    expect(getComputedStyle(popover).position).toBe('fixed');
  });

  it('tocar dentro do popover não o fecha, e Salvar grava a dose', () => {
    const q = montar();
    fireEvent.pointerDown(q.getByTestId('marcador-p1'));
    const salvar = screen.getByRole('button', { name: 'Salvar' });
    fireEvent.pointerDown(salvar);
    expect(screen.queryByRole('dialog')).not.toBeNull();
    fireEvent.click(salvar);
    expect(q.onEditarPonto).toHaveBeenCalledTimes(1);
    expect(q.onEditarPonto.mock.calls[0][3]).toMatchObject({ quantidade: 2 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('tocar na foto fora do popover fecha', () => {
    const q = montar();
    fireEvent.pointerDown(q.getByTestId('marcador-p1'));
    expect(screen.queryByRole('dialog')).not.toBeNull();
    fireEvent.pointerDown(q.area, { clientX: 10, clientY: 10, pointerId: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
