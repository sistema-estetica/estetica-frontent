import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { criarUrlDaFoto, useLiberarUrlsDasFotos } from './urlsDasFotosDoMapa.js';

let n = 0;
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => `blob:${(n += 1)}`);
  URL.revokeObjectURL = vi.fn();
});

it('libera só a foto que saiu do mapa; a que continua em uso fica', () => {
  const a = criarUrlDaFoto(new Blob());
  const b = criarUrlDaFoto(new Blob());
  const c = criarUrlDaFoto(new Blob());
  const { rerender, unmount } = renderHook(({ f }) => useLiberarUrlsDasFotos(f), {
    initialProps: { f: { frontal: { displayUrl: a }, perfil: { displayUrl: b } } },
  });
  rerender({ f: { frontal: { displayUrl: c }, perfil: { displayUrl: b, extra: 1 } } });
  expect(URL.revokeObjectURL.mock.calls).toEqual([[a]]);
  unmount();
  expect(URL.revokeObjectURL.mock.calls.flat().sort()).toEqual([a, b, c].sort());
});

it('endereço de outro dono (foto original usada no Retorno) nunca é liberado', () => {
  const { rerender, unmount } = renderHook(({ f }) => useLiberarUrlsDasFotos(f), {
    initialProps: { f: { frontal: { displayUrl: 'blob:do-retorno' } } },
  });
  rerender({ f: {} });
  unmount();
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
});
