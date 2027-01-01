import React from "react";
import * as tela from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeriadosPanel } from "./FeriadosPanel";

const duplo = vi.hoisted(() => ({ hoje: "", banco: [], sugestoes: vi.fn(), erro: vi.fn() }));

// Servidor de mentira que respeita o período pedido, como o real.
vi.mock("../../services/api.js", () => ({
  feriadosApi: {
    listar: async (inicio, fim) => duplo.banco.filter((f) => f.data >= inicio && f.data <= fim),
    criar: async (f) => {
      duplo.banco.push({ id: f.data, ...f });
    },
    desativar: vi.fn(),
    sugestoesNacionais: (...a) => duplo.sugestoes(...a),
  },
  getApiErrorToastMessage: () => "erro",
}));

const toast = { success: vi.fn(), error: duplo.erro };
vi.mock("../../contexts/useToast.js", () => ({ useToast: () => toast }));
vi.mock("../hooks/useAgoraDaClinica.js", () => ({
  useAgoraDaClinica: () => ({ pronto: true, hojeIso: duplo.hoje }),
}));

const DIAS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "12-25"];

beforeEach(() => {
  duplo.hoje = "2026-12-28";
  duplo.banco = [];
  duplo.erro.mockReset();
  duplo.sugestoes
    .mockReset()
    .mockImplementation(async (ano) => DIAS.map((d) => ({ data: `${ano}-${d}`, nome: `Nacional ${d}` })));
});

async function abrirSugestoes() {
  tela.render(<FeriadosPanel />);
  tela.fireEvent.click(await tela.screen.findByRole("button", { name: /sugestões nacionais/i }));
}

describe("FeriadosPanel: feriado de outro ano", () => {
  it.each(["2027-02-09", "2029-04-13"])("o feriado de %s aparece na lista depois de salvo", async (data) => {
    tela.render(<FeriadosPanel />);
    await tela.screen.findByText("Nenhum feriado cadastrado");
    tela.fireEvent.click(tela.screen.getByRole("button", { name: "Adicionar" }));
    const dialogo = await tela.screen.findByRole("dialog");
    tela.fireEvent.change(dialogo.querySelector('input[type="date"]'), { target: { value: data } });
    tela.fireEvent.change(tela.within(dialogo).getByPlaceholderText(/natal/i), { target: { value: "Carnaval" } });
    tela.fireEvent.click(tela.within(dialogo).getByRole("button", { name: "Adicionar" }));

    expect(await tela.screen.findByText(data.split("-").reverse().join("/"))).toBeInTheDocument();
  });

  it("depois do Natal sugere os oito feriados do ano que vem", async () => {
    await abrirSugestoes();
    expect(await tela.screen.findByText("01/01/2027")).toBeInTheDocument();
    expect(tela.screen.getByText("25/12/2027")).toBeInTheDocument();
    expect(tela.screen.getAllByText(/^Nacional/)).toHaveLength(8);
  });

  it("no meio do ano cada feriado aparece uma vez, na próxima data", async () => {
    duplo.hoje = "2027-05-01";
    duplo.banco = [{ id: "x", data: "2028-01-01", nome: "Ano Novo" }];
    await abrirSugestoes();
    expect(await tela.screen.findByText("01/05/2027")).toBeInTheDocument();
    expect(tela.screen.queryByText("21/04/2027")).toBeNull();
    expect(tela.screen.getByText("21/04/2028")).toBeInTheDocument();
    expect(tela.screen.queryByText("01/05/2028")).toBeNull();
    expect(tela.screen.getAllByText(/^Nacional/)).toHaveLength(8);
    expect(tela.screen.getByText("JÁ ADICIONADO")).toBeInTheDocument();
  });

  it("falha ao buscar sugestões avisa e fecha a janela", async () => {
    duplo.sugestoes.mockRejectedValue(new Error("x"));
    await abrirSugestoes();
    await tela.waitFor(() => expect(duplo.erro).toHaveBeenCalledWith("erro"));
    expect(tela.screen.queryByRole("dialog")).toBeNull();
  });
});
