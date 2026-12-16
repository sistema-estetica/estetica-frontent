import React from "react";
import * as tela from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeriadosPanel } from "./FeriadosPanel";

const duplo = vi.hoisted(() => ({ listar: vi.fn() }));

vi.mock("../../services/api.js", () => ({
  feriadosApi: {
    listar: (...a) => duplo.listar(...a),
    criar: vi.fn(),
    desativar: vi.fn(),
    sugestoesNacionais: vi.fn().mockResolvedValue([]),
  },
  getApiErrorToastMessage: () => "erro",
}));

vi.mock("../../contexts/useToast.js", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

vi.mock("../hooks/useAgoraDaClinica.js", () => ({
  useAgoraDaClinica: () => ({ pronto: true, hojeIso: "2026-12-16" }),
}));

beforeEach(() => {
  duplo.listar.mockReset().mockResolvedValue([]);
});

async function abrirAdicionar() {
  const montado = tela.render(<FeriadosPanel />);
  const botoes = await tela.screen.findAllByRole("button", { name: /adicionar/i });
  tela.fireEvent.click(botoes[0]);
  const titulo = await tela.screen.findByRole("heading", { name: "Adicionar feriado" });
  return { ...montado, titulo };
}

describe("FeriadosPanel: modal fora do painel", () => {
  it("abre o modal Adicionar feriado em document.body, fora do painel (que tem transform)", async () => {
    const { container, titulo } = await abrirAdicionar();
    expect(container.contains(titulo)).toBe(false);
    expect(document.body.contains(titulo)).toBe(true);
  });

  it("o modal é um diálogo com nome e fecha com Esc mesmo com o foco num campo", async () => {
    await abrirAdicionar();
    const dialogo = tela.screen.getByRole("dialog", { name: "Adicionar feriado" });
    expect(dialogo.getAttribute("aria-modal")).toBe("true");

    const nome = tela.within(dialogo).getByPlaceholderText(/natal/i);
    nome.focus();
    tela.fireEvent.keyDown(nome, { key: "Escape" });

    await tela.waitFor(() => expect(tela.screen.queryByRole("dialog")).toBeNull());
  });

  it("clicar no fundo fecha o modal", async () => {
    await abrirAdicionar();
    const fundo = document.body.querySelector('[aria-hidden="true"].absolute.inset-0');
    tela.fireEvent.click(fundo);
    await tela.waitFor(() => expect(tela.screen.queryByRole("dialog")).toBeNull());
  });
});
