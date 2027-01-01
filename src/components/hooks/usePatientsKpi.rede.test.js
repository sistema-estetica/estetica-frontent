import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePatientsKpi } from "./usePatientsKpi.js";

const state = vi.hoisted(() => ({
  byRange: vi.fn(),
  list: vi.fn(),
  kpis: vi.fn(),
  orgId: "org-1",
}));

vi.mock("../../contexts/OrgContext", () => ({
  useOrg: () => ({
    orgId: state.orgId,
    fusoHorario: "America/Sao_Paulo",
    recarregarContextoOrg: () => {},
  }),
}));
vi.mock("../../services/api", () => ({
  pacientesApi: {
    list: (...a) => state.list(...a),
    kpis: (...a) => state.kpis(...a),
  },
  agendasApi: { byRange: (...a) => state.byRange(...a) },
}));
vi.mock("../../contexts/useAviso.js", () => ({ useAviso: () => {} }));

const pac = (id) => ({ id: `p${id}`, nome: `Paciente ${id}` });
const erroStatus = (status) => Object.assign(new Error(`HTTP ${status}`), { status });

function respostasPadrao() {
  state.kpis.mockRejectedValue(erroStatus(404));
  state.list.mockImplementation(async (o = {}) => {
    if (o.order === "birthday_asc")
      return { totalElements: 9, content: [pac(1), pac(2)] };
    if (o.statusPlano === "sem_plano" && o.size === 50)
      return { totalElements: 8, content: [1, 2, 3, 4, 5, 6, 7].map(pac) };
    if (o.semAgendamentoFuturo) return { totalElements: 3, content: [] };
    if (o.statusPlano === "plano_ativo")
      return { totalElements: 4, content: [] };
    if (o.ehNovo) return { totalElements: 5, content: [] };
    if (o.ehAniversarianteMes) return { totalElements: 6, content: [] };
    return { totalElements: 10, content: [] };
  });
}

describe("usePatientsKpi (rede)", () => {
  beforeEach(() => {
    state.orgId = "org-1";
    state.list.mockReset();
    state.byRange.mockReset();
    state.kpis.mockReset();
    state.byRange.mockResolvedValue([]);
    respostasPadrao();
  });

  it("estado inicial sem auth: tudo vazio, sem chamadas, loading falso", async () => {
    const { result } = renderHook(() => usePatientsKpi());
    await Promise.resolve();
    const r = result.current;
    expect(r.totalAtivos).toBeNull();
    expect(r.totalEmRisco).toBeNull();
    expect(r.totalPlanosAtivos).toBeNull();
    expect(r.totalNovos).toBeNull();
    expect(r.totalAniversariantes).toBeNull();
    expect(r.totalSemPlano).toBeNull();
    expect(r.aniversariantesList).toEqual([]);
    expect(r.agendamentosHoje).toEqual([]);
    expect(r.entradasHoje).toEqual([]);
    expect(r.semPlanoList).toEqual([]);
    expect(r.loading).toBe(false);
    expect(typeof r.refresh).toBe("function");
    expect(typeof r.recarregarAgendaHoje).toBe("function");
    expect(typeof r.ensureEntradasHojeLoaded).toBe("function");
    expect(state.kpis).not.toHaveBeenCalled();
    expect(state.list).not.toHaveBeenCalled();
    expect(state.byRange).not.toHaveBeenCalled();
  });

  it("caminho principal pacientesApi.kpis(): 1 chamada sem cair no fallback", async () => {
    state.kpis.mockResolvedValue({
      totalAtivos: 15,
      totalEmRisco: 2,
      totalPlanosAtivos: 6,
      totalNovos: 4,
      totalAniversariantes: 3,
      totalSemPlano: 9,
      semPlanoTop5: [1, 2, 3, 4, 5].map(pac),
      aniversariantesTop5: [pac(1), pac(2)],
      agendamentosHoje: [],
    });
    const { result } = renderHook(() => usePatientsKpi({ authEnabled: true }));
    await waitFor(() => expect(result.current.totalAtivos).toBe(15));
    expect(state.kpis).toHaveBeenCalledTimes(1);
    expect(state.list).not.toHaveBeenCalled();
    expect(state.byRange).not.toHaveBeenCalled();
    expect(result.current.totalSemPlano).toBe(9);
    expect(result.current.semPlanoList).toHaveLength(5);
    expect(result.current.aniversariantesList).toHaveLength(2);
    expect(result.current.loading).toBe(false);
  });

  it.each([400, 404, 405])(
    "fallback retrocompatível em status %i: cai nas 7 buscas de pacientes + 1 agenda de hoje (defesa B7)",
    async (status) => {
      state.kpis.mockRejectedValue(erroStatus(status));
      const { result } = renderHook(() => usePatientsKpi({ authEnabled: true }));
      await waitFor(() => expect(result.current.totalSemPlano).toBe(8));
      const r = result.current;
      expect(r.totalAtivos).toBe(10);
      expect(r.totalEmRisco).toBe(3);
      expect(r.totalPlanosAtivos).toBe(4);
      expect(r.totalNovos).toBe(5);
      expect(r.totalAniversariantes).toBe(6);
      expect(r.aniversariantesList).toHaveLength(2);
      expect(r.semPlanoList).toHaveLength(5);
      expect(r.loading).toBe(false);
      const args = state.list.mock.calls.map((c) => c[0]);
      expect(args).toHaveLength(7);
      expect(args).toEqual(
        expect.arrayContaining([
          { size: 1 },
          { semAgendamentoFuturo: true, size: 1 },
          { size: 1, statusPlano: "plano_ativo" },
          { size: 1, ehNovo: true },
          { size: 1, ehAniversarianteMes: true },
          { size: 50, statusPlano: "sem_plano" },
          { size: 5, order: "birthday_asc" },
        ]),
      );
      expect(args).not.toContainEqual({ statusPlano: "sem_plano", size: 1 });
      expect(state.byRange).toHaveBeenCalledTimes(1);
      const [de, ate, opts] = state.byRange.mock.calls[0];
      expect(de).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(ate).toBe(de);
      expect(opts).toEqual({ excluirCancelado: true });
    },
  );

  it("ativo=false no mount nao dispara chamadas; ao virar ativo=true busca os KPIs", async () => {
    state.kpis.mockResolvedValue({
      totalAtivos: 12,
      totalEmRisco: 1,
      totalPlanosAtivos: 5,
      totalNovos: 2,
      totalAniversariantes: 1,
      totalSemPlano: 3,
      semPlanoTop5: [],
      aniversariantesTop5: [],
      agendamentosHoje: [],
    });
    const { result, rerender } = renderHook((p) => usePatientsKpi(p), {
      initialProps: { authEnabled: true, ativo: false },
    });
    await Promise.resolve();
    expect(state.kpis).not.toHaveBeenCalled();
    expect(state.list).not.toHaveBeenCalled();
    expect(state.byRange).not.toHaveBeenCalled();

    rerender({ authEnabled: true, ativo: true });
    await waitFor(() => expect(result.current.totalAtivos).toBe(12));
    expect(state.kpis).toHaveBeenCalledTimes(1);
  });

  it("ensureEntradasHojeLoaded busca sob demanda quando nao carregado e reaproveita cache na mesma org", async () => {
    state.byRange.mockResolvedValue([
      {
        id: "ag-hoje",
        dataAgendamento: "2026-10-02",
        horaInicio: "10:00:00",
        horaFim: "10:30:00",
        pacienteId: "p1",
        pacienteNome: "Maria",
        profissionalRoleUserId: "ru-1",
        catalogoProcedimentoNome: "Botox",
      },
    ]);
    const { result } = renderHook(() => usePatientsKpi({ authEnabled: true, ativo: false }));
    expect(state.byRange).not.toHaveBeenCalled();

    const primeira = await act(() => result.current.ensureEntradasHojeLoaded());
    expect(state.byRange).toHaveBeenCalledTimes(1);
    expect(primeira).toHaveLength(1);

    const segunda = await act(() => result.current.ensureEntradasHojeLoaded());
    expect(state.byRange).toHaveBeenCalledTimes(1);
    expect(segunda).toHaveLength(1);
  });

  it("auth desligada depois de carregar: zera totais, listas e o total sem plano", async () => {
    const { result, rerender } = renderHook((p) => usePatientsKpi(p), {
      initialProps: { authEnabled: true },
    });
    await waitFor(() => expect(result.current.totalSemPlano).toBe(8));
    rerender({ authEnabled: false });
    await waitFor(() => expect(result.current.totalSemPlano).toBeNull());
    const r = result.current;
    expect(r.totalAtivos).toBeNull();
    expect(r.totalEmRisco).toBeNull();
    expect(r.totalPlanosAtivos).toBeNull();
    expect(r.totalNovos).toBeNull();
    expect(r.totalAniversariantes).toBeNull();
    expect(r.aniversariantesList).toEqual([]);
    expect(r.agendamentosHoje).toEqual([]);
    expect(r.entradasHoje).toEqual([]);
    expect(r.semPlanoList).toEqual([]);
    expect(r.loading).toBe(false);
  });

  it("carga normal: chamada que falha vira null so naquele campo (sem plano e agenda incluidos)", async () => {
    state.list.mockImplementation(async (o = {}) => {
      if (o.statusPlano === "sem_plano") throw new Error("x");
      if (o.order === "birthday_asc")
        return { totalElements: 1, content: [pac(1)] };
      return { totalElements: 2, content: [] };
    });
    state.byRange.mockRejectedValue(new Error("y"));
    const { result } = renderHook(() => usePatientsKpi({ authEnabled: true }));
    await waitFor(() => expect(result.current.totalAtivos).toBe(2));
    const r = result.current;
    expect(r.totalSemPlano).toBeNull();
    expect(r.semPlanoList).toEqual([]);
    expect(r.aniversariantesList).toHaveLength(1);
    expect(r.agendamentosHoje).toEqual([]);
    expect(r.loading).toBe(false);
  });

  it("refresh silencioso: falha mantem o que esta na tela e nao liga loading", async () => {
    const { result } = renderHook(() => usePatientsKpi({ authEnabled: true }));
    await waitFor(() => expect(result.current.totalSemPlano).toBe(8));
    state.list.mockRejectedValue(new Error("x"));
    state.byRange.mockRejectedValue(new Error("y"));
    await result.current.refresh({ silencioso: true });
    await waitFor(() => expect(state.list).toHaveBeenCalledTimes(14));
    expect(result.current.totalSemPlano).toBe(8);
    expect(result.current.totalAtivos).toBe(10);
    expect(result.current.semPlanoList).toHaveLength(5);
    expect(result.current.loading).toBe(false);
  });

  it("recarregarAgendaHoje: sem auth nao busca; com auth busca so a agenda", async () => {
    const sem = renderHook(() => usePatientsKpi());
    await sem.result.current.recarregarAgendaHoje();
    expect(state.byRange).not.toHaveBeenCalled();
    const com = renderHook(() => usePatientsKpi({ authEnabled: true }));
    await waitFor(() => expect(com.result.current.totalSemPlano).toBe(8));
    state.list.mockClear();
    state.byRange.mockClear();
    await com.result.current.recarregarAgendaHoje();
    expect(state.byRange).toHaveBeenCalledTimes(1);
    expect(state.list).not.toHaveBeenCalled();
    state.byRange.mockRejectedValue(new Error("z"));
    await com.result.current.recarregarAgendaHoje();
    expect(com.result.current.agendamentosHoje).toEqual([]);
  });

  it("bump novo dispara nova busca completa", async () => {
    const { result, rerender } = renderHook((p) => usePatientsKpi(p), {
      initialProps: { authEnabled: true, bump: 0 },
    });
    await waitFor(() => expect(result.current.totalSemPlano).toBe(8));
    rerender({ authEnabled: true, bump: 1 });
    await waitFor(() => expect(state.list).toHaveBeenCalledTimes(14));
    expect(state.byRange).toHaveBeenCalledTimes(2);
  });
});
