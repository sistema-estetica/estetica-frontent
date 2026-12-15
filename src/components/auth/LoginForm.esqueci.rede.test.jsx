import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ signUp: vi.fn(), resetPasswordForEmail: vi.fn() }));

vi.mock("../../lib/supabaseClient.js", () => ({
  supabase: { auth: { signUp: fake.signUp, resetPasswordForEmail: fake.resetPasswordForEmail } },
}));

import { LoginForm } from "./LoginForm";

const SENHA_BOA = "Rosa-azul-27";

function desenhar(extra = {}) {
  const p = {
    username: "",
    setUsername: vi.fn(),
    password: "",
    setPassword: vi.fn(),
    showPassword: false,
    setShowPassword: vi.fn(),
    handleLogin: vi.fn((e) => e.preventDefault()),
    loginSubmitting: false,
    loginError: "",
    ...extra,
  };
  const r = render(
    <StrictMode>
      <LoginForm {...p} />
    </StrictMode>,
  );
  return { p, ...r };
}

const irParaEsqueci = () => fireEvent.click(screen.getByRole("button", { name: "Esqueci minha senha" }));

describe("LoginForm - esqueci minha senha", () => {
  beforeEach(() => {
    fake.resetPasswordForEmail.mockReset();
    fake.signUp.mockReset();
  });

  it("o link abre o pedido e volta para entrar", () => {
    desenhar();
    irParaEsqueci();
    expect(screen.getByRole("heading", { level: 1, name: "Esqueceu a senha?" })).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("type", "email");
    fireEvent.click(screen.getByRole("button", { name: "Voltar para entrar" }));
    expect(screen.getByRole("heading", { level: 1, name: "Entrar" })).toBeInTheDocument();
  });

  it("e-mail inválido não chama o Supabase", () => {
    const { container } = desenhar({ username: "ana" });
    irParaEsqueci();
    fireEvent.submit(container.querySelector("form"));
    expect(screen.getByRole("alert")).toHaveTextContent(/Confira o e-mail/);
    expect(fake.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("envia com redirectTo para /redefinir-senha e mostra a mensagem neutra", async () => {
    fake.resetPasswordForEmail.mockResolvedValueOnce({ data: {}, error: null });
    const { container } = desenhar({ username: "  ana@clinica.test " });
    irParaEsqueci();
    fireEvent.submit(container.querySelector("form"));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Confira seu e-mail" }),
    ).toBeInTheDocument();
    expect(fake.resetPasswordForEmail).toHaveBeenCalledWith("ana@clinica.test", {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
    expect(screen.getByText(/Se houver uma conta com esse e-mail/)).toHaveTextContent(/30 minutos/);
  });

  it("limite do Supabase (429) vira frase própria", async () => {
    fake.resetPasswordForEmail.mockResolvedValueOnce({
      error: { status: 429, code: "over_email_send_rate_limit" },
    });
    const { container } = desenhar({ username: "ana@clinica.test" });
    irParaEsqueci();
    fireEvent.submit(container.querySelector("form"));
    expect(await screen.findByText(/Muitos pedidos seguidos/)).toBeInTheDocument();
  });

  it("falha de rede libera o botão", async () => {
    fake.resetPasswordForEmail.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { container } = desenhar({ username: "ana@clinica.test" });
    irParaEsqueci();
    fireEvent.submit(container.querySelector("form"));
    expect(await screen.findByText(/Confira a conexão/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar link" })).toBeEnabled();
  });

  it("depois de 3 erros o aviso leva ao pedido de nova senha", () => {
    desenhar({ loginError: "E-mail ou senha incorretos.", loginTentativas: 3 });
    expect(screen.queryByText(/peça ajuda/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Criar uma nova" }));
    expect(screen.getByRole("heading", { level: 1, name: "Esqueceu a senha?" })).toBeInTheDocument();
  });
});

describe("LoginForm - cadastro com confirmação de e-mail desligada", () => {
  beforeEach(() => fake.signUp.mockReset());

  it("signUp com sessão mostra Conta criada, sem prometer link", async () => {
    fake.signUp.mockResolvedValueOnce({ data: { session: { access_token: "x" } }, error: null });
    const { container } = desenhar({ username: "ana@clinica.test", password: SENHA_BOA });
    fireEvent.click(screen.getByRole("button", { name: "Cadastre-se" }));
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Ana Souza" } });
    fireEvent.submit(container.querySelector("form"));
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1, name: "Conta criada" })).toBeInTheDocument(),
    );
    expect(screen.queryByText(/Mandamos um link/)).not.toBeInTheDocument();
  });
});
