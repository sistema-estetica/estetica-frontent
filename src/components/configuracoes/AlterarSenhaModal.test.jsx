import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AlterarSenhaModal from "./AlterarSenhaModal";

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  entrar: vi.fn(),
  gravar: vi.fn(),
  sucesso: vi.fn(),
}));
vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: m.getSession,
      signInWithPassword: m.entrar,
      updateUser: m.gravar,
    },
  },
}));
vi.mock("../../contexts/useToast.js", () => ({
  useToast: () => ({ success: m.sucesso }),
}));

const aoFechar = vi.fn();
const digitar = (rotulo, value) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
const salvar = () =>
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
const preencher = (atual, nova, repetida = nova) => {
  digitar("Senha atual", atual);
  digitar("Nova senha", nova);
  digitar("Repita a nova senha", repetida);
  salvar();
};

beforeEach(() => {
  vi.resetAllMocks();
  m.getSession.mockResolvedValue({
    data: { session: { user: { email: "marina@clinica.com" } } },
  });
  m.entrar.mockResolvedValue({ error: null });
  m.gravar.mockResolvedValue({ error: null });
  render(<AlterarSenhaModal onClose={aoFechar} />);
});

describe("Alterar senha em Meu Perfil", () => {
  it("confere a atual, grava a nova, avisa e fecha", async () => {
    preencher("antiga-1", "nova-forte-2");
    await waitFor(() => expect(aoFechar).toHaveBeenCalledTimes(1));
    expect(m.entrar).toHaveBeenCalledWith({
      email: "marina@clinica.com",
      password: "antiga-1",
    });
    expect(m.gravar).toHaveBeenCalledWith({ password: "nova-forte-2" });
    expect(m.sucesso).toHaveBeenCalledWith(
      expect.stringContaining("Senha alterada"),
    );
  });

  it.each([
    ["", "nova-forte-2", undefined, "Digite a sua senha atual."],
    ["antiga-1", "abc", undefined, /não cumpre as regras/],
    ["antiga-1", "senha123", undefined, /não cumpre as regras/],
    ["antiga-1", "nova-forte-2", "outra", /não são iguais/],
    ["antiga-1", "antiga-1", undefined, /diferente da atual/],
  ])("barra antes do servidor: %s / %s / %s", (atual, nova, rep, texto) => {
    preencher(atual, nova, rep);
    expect(screen.getByRole("alert")).toHaveTextContent(texto);
    expect(m.entrar).not.toHaveBeenCalled();
    expect(m.gravar).not.toHaveBeenCalled();
  });

  it.each([
    [
      { code: "invalid_credentials", status: 400 },
      "A senha atual está incorreta.",
    ],
    [{ code: "over_request_rate_limit", status: 429 }, /Muitas tentativas/],
    [{ name: "AuthRetryableFetchError", status: 0 }, /Confira a conexão/],
    [{ status: 500 }, /Confira a conexão/],
  ])(
    "atual não conferida (%o): não grava e diz o motivo certo",
    async (error, texto) => {
      m.entrar.mockResolvedValue({ error });
      preencher("antiga-1", "nova-forte-2");
      expect(await screen.findByRole("alert")).toHaveTextContent(texto);
      expect(m.gravar).not.toHaveBeenCalled();
      expect(aoFechar).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ code: "weak_password", status: 422 }, /não foi aceita/],
    [{ name: "AuthSessionMissingError", status: 400 }, /Sua sessão venceu/],
    [{ status: 403 }, /Sua sessão venceu/],
  ])("gravação recusada (%o): fica na janela", async (error, texto) => {
    m.gravar.mockResolvedValue({ error });
    preencher("antiga-1", "nova-forte-2");
    expect(await screen.findByRole("alert")).toHaveTextContent(texto);
    expect(aoFechar).not.toHaveBeenCalled();
    expect(m.sucesso).not.toHaveBeenCalled();
  });

  it("enquanto salva não fecha nem envia duas vezes", async () => {
    let soltar;
    m.entrar.mockReturnValue(new Promise((r) => (soltar = r)));
    preencher("antiga-1", "nova-forte-2");
    await waitFor(() => expect(m.entrar).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.submit(screen.getByRole("dialog"));
    expect(aoFechar).not.toHaveBeenCalled();
    soltar({ error: null });
    await waitFor(() => expect(aoFechar).toHaveBeenCalledTimes(1));
    expect(m.entrar).toHaveBeenCalledTimes(1);
  });
});
