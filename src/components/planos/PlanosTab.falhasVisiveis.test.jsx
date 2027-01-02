import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanosTab } from "./PlanosTab.jsx";

const h = vi.hoisted(() => ({ tl: null, erro: null }));

vi.mock("../../services/api.js", () => ({
  planejamentosApi: {
    listarPorPaciente: vi.fn(),
    detalhe: vi.fn(),
    criar: vi.fn(),
    adicionarItem: vi.fn(),
    salvar: vi.fn(),
  },
  procedimentosApi: { byPaciente: vi.fn().mockResolvedValue([]) },
  pacientesGaleriaApi: { list: vi.fn().mockResolvedValue([]) },
  pacientesApi: { get: vi.fn().mockResolvedValue({}) },
  termosApi: { resolver: vi.fn().mockResolvedValue({ faltantes: [] }) },
  getApiErrorDetail: () => "",
}));
vi.mock("../../hooks/useProcedimentosOptions.js", () => ({
  useProcedimentosOptions: () => ({ options: [], loading: false }),
}));
vi.mock("../../contexts/useToast.js", () => ({
  useToast: () => ({ error: (...a) => h.erro(...a), success: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));
vi.mock("./PlanoVisitasTimeline.jsx", () => ({
  PlanoVisitasTimeline: (p) => {
    h.tl = p;
    return null;
  },
}));

const { planejamentosApi } = await import("../../services/api.js");

const plano = {
  id: "00000000-0000-0000-0000-000000000001",
  statusCodigo: "ativo",
  itens: [{ id: "a", catalogoNome: "Botox" }],
};

async function esperar() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
}

const C1 = "10000000-0000-4000-8000-000000000001";
const C2 = "10000000-0000-4000-8000-000000000002";
const avaliados = [{ catalogoProcedimentoSaudeId: C1 }, { catalogoProcedimentoSaudeId: C2 }];
const OBS = /Paciente sensível/;

describe("PlanosTab · falha não passa calada", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.erro = vi.fn();
    planejamentosApi.listarPorPaciente.mockResolvedValue([plano]);
    planejamentosApi.detalhe.mockResolvedValue(plano);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("Puxar Procedimentos: avisa, e a nova tentativa não repete o que já entrou", async () => {
    planejamentosApi.adicionarItem.mockResolvedValueOnce({}).mockRejectedValueOnce(new TypeError("x")).mockResolvedValue({});
    render(<PlanosTab variant="consulta" pacienteId="p1" paciente={{ status: "ativo" }} procedimentosAvaliados={avaliados} />);
    await esperar();
    fireEvent.click(screen.getByRole("button", { name: /puxar procedimentos/i }));
    await esperar();
    expect(h.erro).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/A última tentativa falhou/)).toBeTruthy();

    planejamentosApi.detalhe.mockResolvedValue({
      ...plano,
      itens: [...plano.itens, { id: "20000000-0000-4000-8000-000000000001", catalogoProcedimentoSaudeId: C1 }],
    });
    fireEvent.click(screen.getByRole("button", { name: /tentar de novo/i }));
    await esperar();
    expect(planejamentosApi.adicionarItem.mock.calls.map((c) => c[1].catalogoProcedimentoSaudeId)).toEqual([C1, C2, C2]);
    expect(screen.queryByText(/A última tentativa falhou/)).toBeNull();
  });

  it("plano que nasceu com a avaliação: a lista velha da tela não repete o procedimento", async () => {
    const jaNoServidor = {
      ...plano,
      itens: [{ id: "20000000-0000-4000-8000-000000000001", catalogoProcedimentoSaudeId: C1 }],
    };
    planejamentosApi.listarPorPaciente.mockResolvedValueOnce([]).mockResolvedValue([jaNoServidor]);
    planejamentosApi.detalhe.mockResolvedValue(jaNoServidor);
    planejamentosApi.criar.mockRejectedValue(Object.assign(new Error("PLANO_ATIVO_EXISTENTE"), { status: 409 }));
    const onLimpar = vi.fn();
    const aba = (extra) => <PlanosTab variant="consulta" pacienteId="p1" paciente={{ status: "ativo" }} {...extra} />;
    // A aba já estava aberta, sem plano, quando a avaliação foi salva.
    const { rerender } = render(aba({}));
    await esperar();
    rerender(
      aba({
        procedimentosAvaliados: [avaliados[0]],
        destinoAvaliacao: "plano",
        onLimparProcedimentosAvaliados: onLimpar,
      }),
    );
    await esperar();
    expect(planejamentosApi.criar).toHaveBeenCalled();
    expect(planejamentosApi.adicionarItem).not.toHaveBeenCalled();
    expect(onLimpar).toHaveBeenCalled();
  });

  it("observação que não grava: pergunta antes de sair e segue pendente se a pessoa ficar", async () => {
    planejamentosApi.salvar.mockRejectedValue(new TypeError("x"));
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onVoltar = vi.fn();
    render(<PlanosTab variant="consulta" pacienteId="p1" paciente={{ status: "ativo" }} onVoltar={onVoltar} />);
    await esperar();
    fireEvent.change(screen.getByPlaceholderText(OBS), { target: { value: "alergia" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao hub" }));
    await esperar();
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(onVoltar).not.toHaveBeenCalled();
    expect(screen.getByText("Não foi salvo. Tentar de novo")).toBeTruthy();
    expect(screen.getByPlaceholderText(OBS).value).toBe("alergia");

    confirmar.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao hub" }));
    await esperar();
    expect(onVoltar).toHaveBeenCalledTimes(1);
  });
});
