import { StrictMode } from "react";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginForm } from "./LoginForm";

const base = {
  username: "",
  setUsername: () => {},
  password: "",
  setPassword: () => {},
  showPassword: false,
  setShowPassword: () => {},
  handleLogin: () => {},
};

function desenhar(extra) {
  render(
    <StrictMode>
      <LoginForm {...base} {...extra} />
    </StrictMode>,
  );
}

describe("LoginForm estados", () => {
  it("vazio mostra Entrar", () => {
    desenhar({ loginSubmitting: false, loginError: "" });
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    expect(
      screen.getByRole("heading", { level: 1, name: "Entrar" }),
    ).toBeInTheDocument();
  });

  it("enviando mostra Entrando e desabilita o botão", () => {
    desenhar({ loginSubmitting: true, loginError: "" });
    expect(screen.getByRole("button", { name: "Entrando…" })).toBeDisabled();
  });

  it("da 3ª tentativa errada em diante sugere criar uma nova senha", () => {
    desenhar({ loginError: "E-mail ou senha incorretos.", loginTentativas: 3 });
    expect(screen.getByRole("alert")).toHaveTextContent(/esqueceu a senha\?\s*Criar uma nova/i);
  });

  it("bloqueado mostra a contagem e trava o botão", () => {
    desenhar({
      loginError: "Muitas tentativas.",
      loginTentativas: 5,
      loginBloqueadoAte: Date.now() + 30000,
    });
    expect(
      screen.getByRole("button", { name: /Tente de novo em 0:(30|29)/ }),
    ).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Muitas tentativas.");
  });

  it("após ficar 74s na tela, bloqueio exibe 0:30 imediatamente e nunca 1:44", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
      const { rerender } = render(
        <StrictMode>
          <LoginForm {...base} loginSubmitting={false} loginError="" loginBloqueadoAte={0} />
        </StrictMode>,
      );

      act(() => {
        vi.advanceTimersByTime(74_000);
      });

      rerender(
        <StrictMode>
          <LoginForm
            {...base}
            loginError="Muitas tentativas."
            loginTentativas={5}
            loginBloqueadoAte={Date.now() + 30_000}
          />
        </StrictMode>,
      );

      const botao = screen.getByRole("button", { name: /Tente de novo em 0:(30|29)/ });
      expect(botao).toBeDisabled();
      expect(botao).not.toHaveTextContent("1:44");
      expect(screen.getByRole("alert")).toHaveTextContent("Muitas tentativas.");

      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("erro mostra a frase de senha incorreta", () => {
    desenhar({
      loginSubmitting: false,
      loginError: "E-mail ou senha incorretos.",
    });
    expect(
      screen.getByText("E-mail ou senha incorretos."),
    ).toBeInTheDocument();
  });
});
