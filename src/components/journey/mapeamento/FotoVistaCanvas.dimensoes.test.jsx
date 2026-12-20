import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FotoVistaCanvas } from './FotoVistaCanvas.jsx';

const transformCompProps = vi.hoisted(() => ({ last: null }));

vi.mock('react-zoom-pan-pinch', () => ({
  TransformWrapper: (props) => props.children({ state: {} }),
  TransformComponent: (props) => {
    transformCompProps.last = props;
    return <div data-testid="transform-component">{props.children}</div>;
  },
}));

vi.mock('../../ui/ProtectedPatientMedia.jsx', () => ({
  ProtectedPatientMedia: React.forwardRef((props, ref) => (
    <img
      ref={(el) => {
        if (el) {
          Object.defineProperty(el, 'naturalWidth', { value: 10, configurable: true });
          Object.defineProperty(el, 'naturalHeight', { value: 10, configurable: true });
          Object.defineProperty(el, 'complete', { value: true, configurable: true });
        }
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      alt="paciente"
      src={props.src}
      onLoad={props.onLoad}
    />
  )),
}));

vi.mock('./PontoQuantidadeModal.jsx', () => ({
  default: () => null,
  PontoQuantidadeModal: () => null,
}));
vi.mock('./MapaMarcacoesOverlay.jsx', () => ({ MapaMarcacoesOverlay: () => null }));
vi.mock('./TracadoEmProgresso.jsx', () => ({ TracadoEmProgresso: () => null }));

const base = {
  vistaAtual: 'frontal',
  foto: { displayUrl: 'https://exemplo.com/mini.jpg' },
  displayUrl: 'https://exemplo.com/mini.jpg',
  procedimentoArmado: { id: 'cat-1', nome: 'Toxina' },
  externalModo: 'ponto',
  readOnly: false,
  configMarcacao: { confirmarDose: false },
};

describe('FotoVistaCanvas - dimensões com imagem pequena (10x10)', () => {
  beforeEach(() => {
    transformCompProps.last = null;
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 320, bottom: 320, width: 320, height: 320, x: 0, y: 0,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fillViewport={false}: aplica piso maxWidth=320px, aspectRatio 10 / 10, min-w e TransformComponent sem height 100%', async () => {
    const { container } = render(<FotoVistaCanvas {...base} fillViewport={false} />);
    const img = container.querySelector('img');
    fireEvent.load(img);

    const area = container.querySelector('.mapa-area-desenho');
    expect(area).not.toBeNull();

    await waitFor(() => {
      expect(area.style.maxWidth).toBe('320px');
    });
    expect(area.style.maxWidth).not.toBe('10px');
    expect(area.style.aspectRatio).toBe('10 / 10');
    expect(area.classList.contains('min-w-[min(100%,280px)]')).toBe(true);

    expect(transformCompProps.last.wrapperClass).toBe('!w-full');
    expect(transformCompProps.last.contentClass).toBe('!w-full flex items-center justify-center');
    expect(transformCompProps.last.wrapperStyle).toEqual({ width: '100%' });
    expect(transformCompProps.last.contentStyle).toEqual({ width: '100%' });
    expect(transformCompProps.last.wrapperStyle).not.toHaveProperty('height');
    expect(transformCompProps.last.contentStyle).not.toHaveProperty('height');
  });

  it('fillViewport={true}: remove maxWidth e aspectRatio e força 100% x 100% no TransformComponent', async () => {
    const { container } = render(<FotoVistaCanvas {...base} fillViewport={true} />);
    const img = container.querySelector('img');
    fireEvent.load(img);

    const area = container.querySelector('.mapa-area-desenho');
    expect(area).not.toBeNull();

    await waitFor(() => {
      expect(transformCompProps.last).not.toBeNull();
    });
    expect(area.style.maxWidth).toBe('');
    expect(area.style.aspectRatio).toBe('');
    expect(area.classList.contains('h-full')).toBe(true);
    expect(area.classList.contains('w-full')).toBe(true);
    expect(area.classList.contains('min-w-[min(100%,280px)]')).toBe(false);

    expect(transformCompProps.last.wrapperClass).toBe('!w-full !h-full');
    expect(transformCompProps.last.contentClass).toBe('!w-full !h-full flex items-center justify-center');
    expect(transformCompProps.last.wrapperStyle).toEqual({ width: '100%', height: '100%' });
    expect(transformCompProps.last.contentStyle).toEqual({ width: '100%', height: '100%' });
  });
});
