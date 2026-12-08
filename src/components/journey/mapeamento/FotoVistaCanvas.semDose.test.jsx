// "Registrar dose" desligado: o ponto e o traço são gravados sem dose (quantidade null) e a janela da dose não abre,
// mesmo com "Confirmar a cada clique" ligado.
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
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
vi.mock('./PontoQuantidadeModal.jsx', () => ({
  default: ({ open }) => <div data-testid="dose" data-open={String(Boolean(open))} />,
  PontoQuantidadeModal: ({ open }) => <div data-testid="dose" data-open={String(Boolean(open))} />,
}));
vi.mock('./MapaMarcacoesOverlay.jsx', () => ({ MapaMarcacoesOverlay: () => null }));
vi.mock('./TracadoEmProgresso.jsx', () => ({
  TracadoEmProgresso: ({ vertices }) => <div data-testid="ao-vivo" data-n={vertices.length} />,
}));

const base = {
  vistaAtual: 'frontal',
  foto: { displayUrl: 'https://exemplo.com/foto.jpg' },
  displayUrl: 'https://exemplo.com/foto.jpg',
  procedimentoArmado: { id: 'cat-1', nome: 'Fio' },
  readOnly: false,
};

function montar(props = {}) {
  const onAddPonto = vi.fn();
  const r = render(<FotoVistaCanvas {...base} onAddPonto={onAddPonto} {...props} />);
  return { ...r, onAddPonto, area: r.container.querySelector('.touch-none') };
}
const ev = (x, y, id) => ({ clientX: x, clientY: y, pointerId: id });

describe('FotoVistaCanvas - registrar dose desligado', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0,
    });
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('ponto sem dose: grava com quantidade null e não abre a janela, mesmo com confirmar ligado', async () => {
    const q = montar({ externalModo: 'ponto', configMarcacao: { confirmarDose: true, dosePadrao: 2, registrarDose: false } });
    fireEvent.pointerDown(q.area, ev(20, 40, 1));
    fireEvent.pointerUp(q.area, ev(20, 40, 1));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
    expect(q.onAddPonto.mock.calls[0][1].quantidade).toBeNull();
    expect(q.getByTestId('dose').getAttribute('data-open')).toBe('false');
  });

  it('traço sem dose: grava com quantidade null', async () => {
    const q = montar({ externalModo: 'traco', configMarcacao: { confirmarDose: true, registrarDose: false } });
    fireEvent.pointerDown(q.area, ev(10, 10, 1));
    fireEvent.pointerMove(q.area, ev(40, 40, 1));
    fireEvent.pointerMove(q.area, ev(80, 80, 1));
    await waitFor(() => expect(Number(q.getByTestId('ao-vivo').getAttribute('data-n'))).toBeGreaterThan(1));
    fireEvent.pointerUp(q.area, ev(80, 80, 1));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
    expect(q.onAddPonto.mock.calls[0][1].quantidade).toBeNull();
  });

  it('dose ligada (padrão): grava a dose padrão', async () => {
    const q = montar({ externalModo: 'ponto', configMarcacao: { confirmarDose: false, dosePadrao: 2 } });
    fireEvent.pointerDown(q.area, ev(20, 40, 1));
    fireEvent.pointerUp(q.area, ev(20, 40, 1));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
    expect(q.onAddPonto.mock.calls[0][1].quantidade).toBe(2);
  });
});
