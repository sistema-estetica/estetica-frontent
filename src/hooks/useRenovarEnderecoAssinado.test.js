import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRenovarEnderecoAssinado, validadeDoEnderecoAssinado } from './useRenovarEnderecoAssinado.js';

const assinado = (segundos, sufixo = 'a') =>
  `https://conta.r2.cloudflarestorage.com/bucket/clinicas/1/logo.webp?X-Amz-Expires=${segundos}&X-Amz-Signature=${sufixo}`;

describe('validadeDoEnderecoAssinado', () => {
  it('lê os segundos de validade de um endereço assinado', () => {
    expect(validadeDoEnderecoAssinado(assinado(900))).toBe(900);
  });

  it('endereço sem assinatura, vazio ou inválido não vence', () => {
    expect(validadeDoEnderecoAssinado('https://cdn/logo.png')).toBeNull();
    expect(validadeDoEnderecoAssinado('/api/v1/clinica/logo')).toBeNull();
    expect(validadeDoEnderecoAssinado('')).toBeNull();
    expect(validadeDoEnderecoAssinado(undefined)).toBeNull();
    expect(validadeDoEnderecoAssinado('clinicas/1/logo.webp?X-Amz-Signature=a')).toBeNull();
    expect(validadeDoEnderecoAssinado('https://x/logo?X-Amz-Expires=abc&X-Amz-Signature=a')).toBeNull();
  });
});

describe('useRenovarEnderecoAssinado', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('pede endereço novo 1 minuto antes de o atual vencer, e não antes', () => {
    const renovar = vi.fn();
    renderHook(() => useRenovarEnderecoAssinado(assinado(900), renovar));

    vi.advanceTimersByTime(839_000);
    expect(renovar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it('endereço que não vence nunca dispara renovação', () => {
    const renovar = vi.fn();
    renderHook(() => useRenovarEnderecoAssinado('https://cdn/logo.png', renovar));

    vi.advanceTimersByTime(24 * 3600_000);
    expect(renovar).not.toHaveBeenCalled();
  });

  it('quando o endereço novo chega, a contagem recomeça a partir dele', () => {
    const renovar = vi.fn();
    const { rerender } = renderHook(({ url }) => useRenovarEnderecoAssinado(url, renovar), {
      initialProps: { url: assinado(900, 'a') },
    });

    vi.advanceTimersByTime(840_000);
    expect(renovar).toHaveBeenCalledTimes(1);
    rerender({ url: assinado(900, 'b') });
    vi.advanceTimersByTime(839_000);
    expect(renovar).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(renovar).toHaveBeenCalledTimes(2);
  });

  it('se a renovação não trouxe endereço novo, tenta de novo a cada minuto', () => {
    const renovar = vi.fn();
    renderHook(() => useRenovarEnderecoAssinado(assinado(900), renovar));

    vi.advanceTimersByTime(840_000);
    vi.advanceTimersByTime(60_000);
    vi.advanceTimersByTime(60_000);
    expect(renovar).toHaveBeenCalledTimes(3);
  });

  it('com a aba escondida não vai ao servidor; renova quando ela volta', () => {
    const renovar = vi.fn();
    const visibilidade = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderHook(() => useRenovarEnderecoAssinado(assinado(900), renovar));

    vi.advanceTimersByTime(840_000 + 5 * 60_000);
    expect(renovar).not.toHaveBeenCalled();
    visibilidade.mockReturnValue('visible');
    vi.advanceTimersByTime(60_000);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it('validade curta no servidor não vira enxurrada: espera pelo menos 30 segundos', () => {
    const renovar = vi.fn();
    renderHook(() => useRenovarEnderecoAssinado(assinado(60), renovar));

    vi.advanceTimersByTime(29_000);
    expect(renovar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it('ao desmontar, para de contar', () => {
    const renovar = vi.fn();
    const { unmount } = renderHook(() => useRenovarEnderecoAssinado(assinado(900), renovar));

    unmount();
    vi.advanceTimersByTime(3600_000);
    expect(renovar).not.toHaveBeenCalled();
  });
});
