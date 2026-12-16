// Caneta no tablet: a palma apoiada chega como toque junto da caneta. Só a caneta desenha;
// a palma não vira "2º dedo", não marca ponto e o cancelamento dela não apaga o traço.
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FotoVistaCanvas } from './FotoVistaCanvas.jsx';
import { esquecerCaneta } from '../../../utils/canetaETouch.js';

const wrapperProps = vi.hoisted(() => ({ last: null }));

vi.mock('react-zoom-pan-pinch', () => ({
  TransformWrapper: (props) => {
    wrapperProps.last = props;
    return props.children({ state: {} });
  },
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
  externalModo: 'traco',
  readOnly: false,
  configMarcacao: { confirmarDose: false },
};

function montar(props = {}) {
  const onAddPonto = vi.fn();
  const r = render(<FotoVistaCanvas {...base} onAddPonto={onAddPonto} {...props} />);
  return { ...r, onAddPonto, area: r.container.querySelector('.touch-none') };
}

const ev = (x, y, id, pointerType) => ({ clientX: x, clientY: y, pointerId: id, pointerType });
const caneta = (x, y) => ev(x, y, 7, 'pen');
const palma = (x, y) => ev(x, y, 3, 'touch');
const dedo = (x, y, id = 1) => ev(x, y, id, 'touch');

describe('FotoVistaCanvas - caneta e palma da mão', () => {
  beforeEach(() => {
    esquecerCaneta();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0,
    });
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
  });
  afterEach(() => { esquecerCaneta(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const vivos = (q) => Number(q.getByTestId('ao-vivo').getAttribute('data-n'));

  it('palma pousa durante o traço da caneta: o traço continua e é salvo', async () => {
    const q = montar();
    fireEvent.pointerDown(q.area, caneta(10, 10));
    fireEvent.pointerMove(q.area, caneta(40, 40));
    await waitFor(() => expect(vivos(q)).toBe(2));
    fireEvent.pointerDown(q.area, palma(90, 90)); // antes: "2 dedos" e o traço sumia
    fireEvent.pointerMove(q.area, palma(92, 95)); // a palma se mexendo não entra no desenho
    fireEvent.pointerMove(q.area, caneta(80, 80));
    await waitFor(() => expect(vivos(q)).toBe(3));
    fireEvent.pointerUp(q.area, palma(92, 95)); // a palma soltando não encerra o traço
    expect(q.onAddPonto).not.toHaveBeenCalled();
    fireEvent.pointerUp(q.area, caneta(80, 80));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
    const tracado = q.onAddPonto.mock.calls[0][1];
    expect(tracado.tipoGeometria).toBe('traco');
    expect(tracado.vertices.every((v) => v.x <= 80 && v.y <= 80)).toBe(true);
  });

  it('palma pousa ANTES da caneta: a caneta assume e o traço dela é salvo', async () => {
    const q = montar();
    fireEvent.pointerDown(q.area, palma(90, 90));
    await waitFor(() => expect(vivos(q)).toBe(1));
    fireEvent.pointerDown(q.area, caneta(10, 10));
    fireEvent.pointerMove(q.area, caneta(40, 40));
    fireEvent.pointerMove(q.area, caneta(70, 70));
    await waitFor(() => expect(vivos(q)).toBe(3));
    fireEvent.pointerUp(q.area, caneta(70, 70));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
    expect(q.onAddPonto.mock.calls[0][1].vertices[0].x).toBeCloseTo(10, 0);
  });

  it('o tablet cancela o toque da palma: o traço da caneta não é apagado', async () => {
    const q = montar();
    fireEvent.pointerDown(q.area, caneta(10, 10));
    fireEvent.pointerDown(q.area, palma(90, 90));
    fireEvent.pointerMove(q.area, caneta(50, 50));
    await waitFor(() => expect(vivos(q)).toBe(2));
    fireEvent.pointerCancel(q.area, palma(90, 90));
    fireEvent.pointerMove(q.area, caneta(80, 80));
    fireEvent.pointerUp(q.area, caneta(80, 80));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
  });

  it('modo ponto: depois da caneta, o toque da palma não marca ponto; a caneta marca', async () => {
    const q = montar({ externalModo: 'ponto' });
    fireEvent.pointerDown(q.area, caneta(20, 40));
    fireEvent.pointerUp(q.area, caneta(20, 40));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
    fireEvent.pointerDown(q.area, palma(90, 90));
    fireEvent.pointerUp(q.area, palma(90, 90));
    fireEvent.pointerDown(q.area, caneta(60, 60));
    fireEvent.pointerUp(q.area, caneta(60, 60));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(2));
    expect(q.onAddPonto.mock.calls.map((c) => Math.round(c[1].posX))).toEqual([20, 60]);
  });

  it('sem caneta nada muda: dois dedos continuam descartando o traço (pinça) e um dedo desenha', async () => {
    const q = montar();
    fireEvent.pointerDown(q.area, dedo(10, 10, 1));
    fireEvent.pointerMove(q.area, dedo(40, 40, 1));
    await waitFor(() => expect(vivos(q)).toBe(2));
    fireEvent.pointerDown(q.area, dedo(60, 60, 2));
    await waitFor(() => expect(vivos(q)).toBe(0));
    fireEvent.pointerUp(q.area, dedo(40, 40, 1));
    fireEvent.pointerUp(q.area, dedo(60, 60, 2));
    expect(q.onAddPonto).not.toHaveBeenCalled();

    fireEvent.pointerDown(q.area, dedo(10, 10, 5));
    fireEvent.pointerMove(q.area, dedo(40, 40, 5));
    fireEvent.pointerMove(q.area, dedo(80, 80, 5));
    fireEvent.pointerUp(q.area, dedo(80, 80, 5));
    await waitFor(() => expect(q.onAddPonto).toHaveBeenCalledTimes(1));
  });
});
