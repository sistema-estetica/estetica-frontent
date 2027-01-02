import React, { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ metadado: {} }));

vi.mock("../../lib/supabaseClient.js", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { user: { user_metadata: fake.metadado } } },
      })),
    },
  },
}));
vi.mock("../../services/api", () => ({
  authHeadersForFetch: vi.fn(async () => ({})),
}));

import { CompletarPerfil } from "./CompletarPerfil";

const resposta = (status, corpo = {}) => ({
  ok: status < 400,
  status,
  json: async () => corpo,
});

describe("CompletarPerfil depois do Cadastre-se", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("com o nome do cadastro grava o perfil sozinho e segue, sem mostrar a tela", async () => {
    fake.metadado = { nome_completo: "Ana Souza" };
    globalThis.fetch
      .mockResolvedValueOnce(resposta(404))
      .mockResolvedValueOnce(resposta(200));
    const onComplete = vi.fn();
    render(<CompletarPerfil email="ana@clinica.test" onComplete={onComplete} />);
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    const [url, init] = globalThis.fetch.mock.calls[1];
    expect(url).toMatch(/\/api\/auth\/completar-perfil$/);
    expect(JSON.parse(init.body)).toEqual({
      nomeCompleto: "Ana Souza",
      email: "ana@clinica.test",
      telefone: null,
    });
    expect(screen.queryByText("Complete seu perfil")).not.toBeInTheDocument();
  });

  it("se a gravação falha, mostra a tela já com o nome", async () => {
    fake.metadado = { nome_completo: "Ana Souza" };
    globalThis.fetch
      .mockResolvedValueOnce(resposta(404))
      .mockResolvedValueOnce(resposta(500));
    const onComplete = vi.fn();
    render(<CompletarPerfil email="ana@clinica.test" onComplete={onComplete} />);
    expect(await screen.findByLabelText(/Nome completo/)).toHaveValue("Ana Souza");
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("sem nome no cadastro (conta antiga) mostra a tela vazia, sem gravar", async () => {
    fake.metadado = {};
    globalThis.fetch.mockResolvedValueOnce(resposta(404));
    render(<CompletarPerfil email="ana@clinica.test" onComplete={vi.fn()} />);
    expect(await screen.findByLabelText(/Nome completo/)).toHaveValue("");
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("em StrictMode dispara apenas 1 POST /api/auth/completar-perfil e conclui 1 vez", async () => {
    fake.metadado = { nome_completo: "Ana Souza" };
    globalThis.fetch.mockImplementation(async (url) => {
      if (String(url).endsWith("/api/auth/me")) return resposta(404);
      if (String(url).endsWith("/api/auth/completar-perfil")) return resposta(200);
      return resposta(500);
    });
    const onComplete = vi.fn();
    render(
      <StrictMode>
        <CompletarPerfil email="ana@clinica.test" onComplete={onComplete} />
      </StrictMode>,
    );
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    const postCalls = globalThis.fetch.mock.calls.filter(([url]) =>
      String(url).endsWith("/api/auth/completar-perfil"),
    );
    expect(postCalls).toHaveLength(1);
  });

  it("recupera de HTTP 409 no auto-save quando /api/auth/me ja retorna nomeCompleto", async () => {
    fake.metadado = { nome_completo: "Ana Souza" };
    globalThis.fetch
      .mockResolvedValueOnce(resposta(404))
      .mockResolvedValueOnce(resposta(409, { message: "Perfil já cadastrado" }))
      .mockResolvedValueOnce(resposta(200, { nomeCompleto: "Ana Souza" }));
    const onComplete = vi.fn();
    render(<CompletarPerfil email="ana@clinica.test" onComplete={onComplete} />);
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Complete seu perfil")).not.toBeInTheDocument();
  });

  it("recupera de HTTP 409 no envio manual via /api/auth/me com nomeCompleto e exibe erro quando ausente", async () => {
    fake.metadado = {};
    globalThis.fetch
      .mockResolvedValueOnce(resposta(404))
      .mockResolvedValueOnce(resposta(409, { message: "Conflito real de perfil" }))
      .mockResolvedValueOnce(resposta(200, { nome: "Ignorado sem nomeCompleto" }))
      .mockResolvedValueOnce(resposta(409, { message: "Perfil já cadastrado" }))
      .mockResolvedValueOnce(resposta(200, { nomeCompleto: "Ana Souza" }));
    const onComplete = vi.fn();
    render(<CompletarPerfil email="ana@clinica.test" onComplete={onComplete} />);
    const input = await screen.findByLabelText(/Nome completo/);
    await userEvent.type(input, "Ana Souza");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Conflito real de perfil")).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  });
});
