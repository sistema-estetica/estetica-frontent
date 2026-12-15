import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../../lib/supabaseClient.js", () => ({ supabase: { auth: fake } }));

import { RedefinirSenha } from "./RedefinirSenha";

const SENHA_BOA = "Rosa-azul-27";
const comSessao = () =>
  fake.getSession.mockResolvedValue({ data: { session: { user: { email: "ana@clinica.test" } } } });

const preencher = (a, b = a) => {
  fireEvent.change(screen.getByLabelText("Nova senha"), { target: { value: a } });
  fireEvent.change(screen.getByLabelText("Repita a nova senha"), { target: { value: b } });
};
const enviar = (container) => fireEvent.submit(container.querySelector("form"));

describe("RedefinirSenha", () => {
  let assign;
  beforeEach(() => {
    Object.values(fake).forEach((f) => f.mockReset());
    fake.signOut.mockResolvedValue({ error: null });
    assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      hash: "",
      search: "",
      pathname: "/redefinir-senha",
      origin: "http://localhost",
      assign,
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("sem sessão do link mostra Link vencido e leva para entrar", async () => {
    fake.getSession.mockResolvedValue({ data: { session: null } });
    render(<RedefinirSenha />);
    expect(await screen.findByRole("heading", { name: "Link vencido" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pedir novo link" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"));
    expect(fake.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("erro no endereço (otp_expired) nem consulta a sessão", async () => {
    vi.spyOn(window, "location", "get").mockReturnValue({
      hash: "#error=access_denied&error_code=otp_expired",
      search: "",
      pathname: "/redefinir-senha",
      assign,
    });
    render(<RedefinirSenha />);
    expect(await screen.findByRole("heading", { name: "Link vencido" })).toBeInTheDocument();
    expect(fake.getSession).not.toHaveBeenCalled();
  });

  it("senha fraca ou diferente não chama o Supabase", async () => {
    comSessao();
    const { container } = render(<RedefinirSenha />);
    await screen.findByRole("heading", { name: "Crie uma nova senha" });
    expect(screen.getByText("ana@clinica.test")).toBeInTheDocument();
    preencher("123456");
    enviar(container);
    expect(screen.getByRole("alert")).toHaveTextContent(/regras/);
    preencher(SENHA_BOA, "Outra-senha-99");
    enviar(container);
    expect(screen.getByRole("alert")).toHaveTextContent(/não são iguais/);
    expect(fake.updateUser).not.toHaveBeenCalled();
  });

  it("sucesso grava a senha, derruba as sessões e mostra Senha alterada", async () => {
    comSessao();
    fake.updateUser.mockResolvedValueOnce({ data: {}, error: null });
    const { container } = render(<RedefinirSenha />);
    await screen.findByRole("heading", { name: "Crie uma nova senha" });
    preencher(SENHA_BOA);
    enviar(container);
    expect(await screen.findByRole("heading", { name: "Senha alterada" })).toBeInTheDocument();
    expect(fake.updateUser).toHaveBeenCalledWith({ password: SENHA_BOA });
    expect(fake.signOut).toHaveBeenCalledWith({ scope: "global" });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"));
  });

  it("mesma senha da antiga vira frase própria", async () => {
    comSessao();
    fake.updateUser.mockResolvedValueOnce({ error: { code: "same_password", status: 422 } });
    const { container } = render(<RedefinirSenha />);
    await screen.findByRole("heading", { name: "Crie uma nova senha" });
    preencher(SENHA_BOA);
    enviar(container);
    expect(await screen.findByText(/diferente da antiga/)).toBeInTheDocument();
    expect(fake.signOut).not.toHaveBeenCalled();
  });
});
