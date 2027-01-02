import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FeriadosPanel } from "./FeriadosPanel";

const h = vi.hoisted(() => ({ criar: vi.fn(), erro: vi.fn() }));
vi.mock("../../services/api.js", () => ({
  feriadosApi: {
    listar: vi.fn().mockResolvedValue([]),
    criar: (...a) => h.criar(...a),
    sugestoesNacionais: vi.fn(async (ano) => [{ data: `${ano}-12-25`, nome: "Natal" }]),
  },
  getApiErrorToastMessage: () => "erro",
}));
vi.mock("../../contexts/useToast.js", () => ({
  useToast: () => ({ success: vi.fn(), error: h.erro }),
}));
vi.mock("../hooks/useAgoraDaClinica.js", () => ({
  useAgoraDaClinica: () => ({ pronto: true, hojeIso: "2026-12-16" }),
}));

it("duplo toque na sugestão manda um cadastro só; depois de falhar dá para tentar de novo", async () => {
  let falhar;
  h.criar.mockImplementationOnce(() => new Promise((_, rej) => { falhar = rej; }));
  render(<FeriadosPanel />);
  fireEvent.click(screen.getByRole("button", { name: /Sugestões nacionais/ }));
  const natal = await screen.findByRole("button", { name: /Natal/ });
  fireEvent.click(natal);
  fireEvent.click(natal);
  expect(h.criar).toHaveBeenCalledTimes(1);

  await act(async () => falhar({ status: 409 }));
  expect(h.erro).toHaveBeenCalledWith("Esse feriado já está cadastrado");
  h.criar.mockResolvedValue({});
  fireEvent.click(natal);
  await waitFor(() => expect(h.criar).toHaveBeenCalledTimes(2));
});
