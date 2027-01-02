import { createElement, useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePatientState } from './usePatientState.js';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { notifyCacheOrgChanged } from '../../services/orgCacheBus.js';

const state = vi.hoisted(() => ({
  list: vi.fn(),
  search: vi.fn(),
}));

vi.mock('../../contexts/OrgContext', () => ({
  useOrg: () => ({ fusoHorario: 'America/Sao_Paulo', recarregarContextoOrg: () => {} }),
}));
vi.mock('../../services/api', () => ({
  pacientesApi: {
    list: (...a) => state.list(...a),
    search: (...a) => state.search(...a),
  },
  patientListSortToApiParam: () => 'nome_asc',
}));

const pac = (id, nome) => ({ id, nomeCompleto: nome, cpf: `000000000${id.slice(-2)}`.slice(-11) });
const passar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function montar(initialEntry = '/pacientes') {
  const canal = criarAvisosFalsos();
  function Wrapper({ children }) {
    const [roteador] = useState(() =>
      createMemoryRouter(
        [{ path: '*', element: createElement(canal.Wrapper, null, children) }],
        { initialEntries: [initialEntry] },
      ),
    );
    return createElement(RouterProvider, { router: roteador });
  }
  return renderHook(() => usePatientState({ authEnabled: true }), { wrapper: Wrapper });
}

describe('usePatientState · debounce 300ms e boot sem search duplicado', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
    state.list.mockReset();
    state.search.mockReset();
    state.list.mockResolvedValue({
      content: [pac('p01', 'Ana'), pac('p02', 'Bia')],
      first: true,
      last: true,
      totalPages: 1,
      number: 0,
      totalElements: 2,
    });
    state.search.mockResolvedValue({ content: [pac('p01', 'Ana')] });
  });

  afterEach(() => {
    vi.useRealTimers();
    notifyCacheOrgChanged('');
  });

  it('boot em /pacientes sem filtros faz 1 list e 0 search("") e popula patients + patientListItems', async () => {
    const { result } = montar('/pacientes');
    await passar(50);

    expect(state.list).toHaveBeenCalledTimes(1);
    expect(state.search).not.toHaveBeenCalled();
    expect(result.current.patientListItems.map((p) => p.nome)).toEqual(['Ana', 'Bia']);
    expect(result.current.patients.map((p) => p.nome)).toEqual(['Ana', 'Bia']);
  });

  it('boot com filtro (?filtro=novos) ou página > 0 (?pagina=2) chama refreshPatients uma vez sem sobrescrever patients', async () => {
    state.list.mockResolvedValue({
      content: [pac('p99', 'Filtrado')],
      first: true,
      last: true,
      totalPages: 1,
      number: 0,
      totalElements: 1,
    });
    state.search.mockResolvedValue({ content: [pac('p01', 'Catalogo')] });

    const r1 = montar('/pacientes?filtro=novos');
    await passar(50);
    expect(state.list).toHaveBeenCalledTimes(1);
    expect(state.search).toHaveBeenCalledTimes(1);
    expect(state.search).toHaveBeenCalledWith('');
    expect(r1.result.current.patientListItems.map((p) => p.nome)).toEqual(['Filtrado']);
    expect(r1.result.current.patients.map((p) => p.nome)).toEqual(['Catalogo']);
    r1.unmount();

    state.list.mockClear();
    state.search.mockClear();
    const r2 = montar('/pacientes?pagina=2');
    await passar(50);
    expect(state.list).toHaveBeenCalledTimes(1);
    expect(state.search).toHaveBeenCalledTimes(1);
    expect(state.search).toHaveBeenCalledWith('');
    r2.unmount();
  });

  it('debounce 300ms mantém patientSearchQuery síncrono, colapsa teclas em 1 search e limpa "" imediatamente', async () => {
    const { result } = montar('/pacientes');
    await passar(50);
    state.list.mockClear();
    state.search.mockClear();

    act(() => result.current.setPatientSearchQuery('M'));
    expect(result.current.patientSearchQuery).toBe('M');
    await passar(100);
    act(() => result.current.setPatientSearchQuery('Ma'));
    expect(result.current.patientSearchQuery).toBe('Ma');
    await passar(100);
    act(() => result.current.setPatientSearchQuery('Mar'));
    expect(result.current.patientSearchQuery).toBe('Mar');

    await passar(299);
    expect(state.search).not.toHaveBeenCalled();

    await passar(1);
    expect(state.search).toHaveBeenCalledTimes(1);
    expect(state.search).toHaveBeenCalledWith('Mar', expect.objectContaining({ page: 0, size: 20 }));

    // Bypass imediato quando limpa para ''
    state.list.mockClear();
    act(() => result.current.setPatientSearchQuery(''));
    expect(result.current.patientSearchQuery).toBe('');
    await passar(0);
    expect(state.list).toHaveBeenCalledTimes(1);
  });
});
