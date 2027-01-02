import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { AnamneseFichasHome } from "./AnamneseFichasHome";

const h = vi.hoisted(() => ({ clinica: vi.fn() }));
vi.mock("../../services/api", () => ({
  anamneseApi: {
    listFichas: vi.fn(async () => [{ id: 5, nome: "Ficha Cinco", totalPerguntas: 1, editavel: true }]),
  },
  clinicaApi: { buscar: () => h.clinica() },
}));
vi.mock("../../contexts/useToast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("../../hooks/usePapel", () => ({ usePapel: () => ({ hasPerm: () => true, PERMISSOES: {} }) }));
vi.mock("../../rotas/useRotaAtual", () => ({ useRotaAtual: () => ({}) }));
vi.mock("./AnamneseDocumentoEditor.jsx", () => ({ AnamneseDocumentoEditor: () => null }));

afterEach(cleanup);
const abrir = async () => {
  render(<MemoryRouter><AnamneseFichasHome /></MemoryRouter>);
  await screen.findByText("Ficha Cinco");
  fireEvent.click(screen.getByRole("button", { name: /desativar|excluir|arquivar/i }));
  const confirmar = within(await screen.findByRole("dialog")).getByRole("button", { name: "Desativar" });
  await waitFor(() => expect(confirmar).toBeEnabled());
};

describe("desativar ficha", () => {
  it("avisa quando é a ficha padrão da clínica", async () => {
    h.clinica.mockResolvedValue({ anamnesePadraoId: 5 });
    await abrir();
    expect(screen.getByRole("alert")).toHaveTextContent("Esta é a ficha padrão da clínica");
  });
  it("ficha comum não mostra aviso", async () => {
    h.clinica.mockResolvedValue({ anamnesePadraoId: 9 });
    await abrir();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("sem conseguir conferir, diz que não conseguiu", async () => {
    h.clinica.mockRejectedValue(new Error("rede"));
    await abrir();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível conferir");
  });
});
