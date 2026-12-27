import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePatientsKpi } from "./usePatientsKpi.js";

const state = vi.hoisted(() => ({
  byRange: vi.fn(),
  list: vi.fn(),
  kpis: vi.fn(),
}));

vi.mock("../../contexts/OrgContext", () => ({
  useOrg: () => ({
    orgId: "org-1",
    fusoHorario: "America/Sao_Paulo",
    recarregarContextoOrg: () => {},
  }),
}));
vi.mock("../../services/api", () => ({
  pacientesApi: {
    list: (...args) => state.list(...args),
    kpis: (...args) => state.kpis(...args),
  },
  agendasApi: { byRange: (...args) => state.byRange(...args) },
}));
vi.mock("../../contexts/useAviso.js", () => ({ useAviso: () => {} }));

describe("indicadores da lista", () => {
  beforeEach(() => {
    state.byRange.mockReset();
    state.list.mockReset();
    state.kpis.mockReset();
  });

  it("usa pacientesApi.kpis() em 1 chamada e mapeia contadores, listas top 5 e agendamentos de hoje", async () => {
    state.kpis.mockResolvedValue({
      totalAtivos: 20,
      totalEmRisco: 4,
      totalPlanosAtivos: 7,
      totalNovos: 3,
      totalAniversariantes: 2,
      totalSemPlano: 5,
      semPlanoTop5: [{ id: "p1", nomeCompleto: "Maria Sem Plano", cpf: "11111111111" }],
      aniversariantesTop5: [{ id: "p2", nomeCompleto: "João Aniversário", cpf: "22222222222" }],
      agendamentosHoje: [
        {
          id: "ag-1",
          dataAgendamento: "2026-10-02",
          horaInicio: "09:00:00",
          horaFim: "09:30:00",
          pacienteId: "p1",
          pacienteNome: "Maria Sem Plano",
          profissionalRoleUserId: "ru-1",
          catalogoProcedimentoNome: "Botox",
        },
      ],
    });

    const tela = renderHook(() => usePatientsKpi({ authEnabled: true }));
    await waitFor(() => {
      expect(tela.result.current.totalAtivos).toBe(20);
    });
    expect(state.kpis).toHaveBeenCalledTimes(1);
    expect(state.list).not.toHaveBeenCalled();
    expect(state.byRange).not.toHaveBeenCalled();
    expect(tela.result.current.totalEmRisco).toBe(4);
    expect(tela.result.current.totalPlanosAtivos).toBe(7);
    expect(tela.result.current.totalNovos).toBe(3);
    expect(tela.result.current.totalAniversariantes).toBe(2);
    expect(tela.result.current.totalSemPlano).toBe(5);
    expect(tela.result.current.semPlanoList.map((p) => p.nome)).toEqual(["Maria Sem Plano"]);
    expect(tela.result.current.aniversariantesList.map((p) => p.nome)).toEqual(["João Aniversário"]);
    expect(tela.result.current.agendamentosHoje).toHaveLength(1);
    expect(tela.result.current.entradasHoje).toHaveLength(1);
  });

  it("fallback 404: sem agenda entra em risco e totalSemPlano vem de paginaSemPlano.totalElements (sem chamada #8)", async () => {
    const erro404 = Object.assign(new Error("Not Found"), { status: 404 });
    state.kpis.mockRejectedValue(erro404);
    state.byRange.mockResolvedValue([]);
    state.list.mockImplementation(async (opts) => {
      if (opts?.semAgendamentoFuturo === true)
        return { totalElements: 4, content: [] };
      if (opts?.statusPlano === "sem_plano" && opts.size === 50)
        return { totalElements: 2, content: [] };
      return { totalElements: 0, content: [] };
    });
    const tela = renderHook(() => usePatientsKpi({ authEnabled: true }));
    await waitFor(() => {
      expect(tela.result.current.totalEmRisco).toBe(4);
    });
    expect(tela.result.current.totalSemPlano).toBe(2);
    expect(Array.isArray(tela.result.current.semPlanoList)).toBe(true);
    expect(state.list).toHaveBeenCalledTimes(7);
  });
});
