import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHojeDaClinica } from './useAgoraDaClinica.js';

const orgState = vi.hoisted(() => ({ fusoHorario: null }));

vi.mock('../../contexts/OrgContext', () => ({
  useOrg: () => ({ fusoHorario: orgState.fusoHorario, recarregarContextoOrg: vi.fn() }),
}));

describe('useHojeDaClinica', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    orgState.fusoHorario = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('retorna pronto=false e campos nulos enquanto fuso não está carregado', () => {
    const { result } = renderHook(() => useHojeDaClinica());
    expect(result.current).toEqual({ pronto: false, fuso: null, hojeIso: null });
  });

  it('não re-renderiza com ticks de 30s nem no loop horário dentro do mesmo dia', () => {
    // 10:00 em Brasília (13:00 UTC)
    vi.setSystemTime(new Date('2026-10-01T13:00:00Z'));
    orgState.fusoHorario = 'America/Sao_Paulo';

    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useHojeDaClinica();
    });

    expect(result.current).toEqual({
      pronto: true,
      fuso: 'America/Sao_Paulo',
      hojeIso: '2026-10-01',
    });
    const rendersAposMontagem = renders;

    // 5 minutos (seriam 10 ticks de 30s no hook antigo) → 0 re-renders
    act(() => {
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(renders).toBe(rendersAposMontagem);

    // 3 horas dentro do mesmo dia (3 disparos do loop limitado a 1h) → 0 re-renders
    act(() => {
      vi.advanceTimersByTime(3 * 3600_000);
    });
    expect(renders).toBe(rendersAposMontagem);
    expect(result.current.hojeIso).toBe('2026-10-01');
  });

  it('atualiza hojeIso automaticamente na virada de meia-noite no fuso da clínica', () => {
    // 23:59:30 em Brasília (02:59:30 UTC de 02/10)
    vi.setSystemTime(new Date('2026-10-02T02:59:30Z'));
    orgState.fusoHorario = 'America/Sao_Paulo';

    const { result } = renderHook(() => useHojeDaClinica());
    expect(result.current.hojeIso).toBe('2026-10-01');

    act(() => {
      vi.advanceTimersByTime(29_000);
    });
    expect(result.current.hojeIso).toBe('2026-10-01');

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.hojeIso).toBe('2026-10-02');
  });

  it('sincroniza hojeIso ao voltar de hibernação via visibilitychange', () => {
    // 22:00 em Brasília (01:00 UTC de 02/10)
    vi.setSystemTime(new Date('2026-10-02T01:00:00Z'));
    orgState.fusoHorario = 'America/Sao_Paulo';

    const { result } = renderHook(() => useHojeDaClinica());
    expect(result.current.hojeIso).toBe('2026-10-01');

    // Simula máquina hibernada: relógio salta para 09:00 do dia seguinte sem disparar timers
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'));
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.hojeIso).toBe('2026-10-02');
  });

  it('recalcula imediatamente quando o fuso da clínica muda atravessando meia-noite', () => {
    // 01:30 UTC de 02/10 = 22:30 de 01/10 em SP; 03:30 UTC de 02/10 = 00:30 de 02/10 em SP e 22:30 de 01/10 no Acre
    vi.setSystemTime(new Date('2026-10-02T03:30:00Z'));
    orgState.fusoHorario = 'America/Rio_Branco';

    const { result, rerender } = renderHook(() => useHojeDaClinica());
    expect(result.current.hojeIso).toBe('2026-10-01');

    orgState.fusoHorario = 'America/Sao_Paulo';
    rerender();
    expect(result.current.hojeIso).toBe('2026-10-02');
  });
});
