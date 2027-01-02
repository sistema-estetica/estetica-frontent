import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { flushSync } from "react-dom";
import { ToastProvider } from "../../contexts/ToastContext.jsx";
import { criarRotas } from "../../rotas/roteador.jsx";
import { TermosManager } from "./TermosManager.jsx";
import { termosApi } from "../../services/api";

vi.mock("../../services/api", () => ({
  termosApi: {
    list: vi.fn(async () => [
      {
        id: 7,
        titulo: "Termo de Consentimento LGPD",
        conteudo: "<p>x</p>",
        ativo: true,
      },
    ]),
    update: vi.fn(async () => ({})),
    create: vi.fn(async () => ({})),
  },
}));

vi.mock("../../hooks/usePapel", () => ({
  usePapel: () => ({ canEditConfigTermos: true, hasPerm: () => true, PERMISSOES: {} }),
}));
vi.mock("../../hooks/useProcedimentosOptions", () => ({
  useProcedimentosOptions: () => ({
    options: [
      { id: "p1", nomeProcedimento: "Toxina Botulínica" },
      { id: "p2", nomeProcedimento: "Limpeza de Pele" },
    ],
    loading: false,
  }),
}));

window.matchMedia ??= () => ({
  matches: true,
  addEventListener() {},
  removeEventListener() {},
});

afterEach(cleanup);

function montar(caminho) {
  const roteador = createMemoryRouter(criarRotas(<TermosManager />), {
    initialEntries: [caminho],
  });
  render(
    <ToastProvider>
      <RouterProvider router={roteador} flushSync={flushSync} />
    </ToastProvider>,
  );
}

describe("rede · termos", () => {
  it("a lista oferece um termo novo", async () => {
    montar("/configuracoes/termos");
    expect(
      await screen.findByRole("button", { name: /Novo Termo/i }),
    ).toBeTruthy();
  });

  it("cada cartão diz a natureza uma vez só", async () => {
    termosApi.list.mockResolvedValueOnce([
      { id: 7, titulo: "Termo A", conteudo: "<p>x</p>", naturezaCodigo: "INSTITUCIONAL" },
      { id: 8, titulo: "Termo B", conteudo: "<p>x</p>", naturezaCodigo: "PROCEDIMENTO" },
    ]);
    montar("/configuracoes/termos");
    await screen.findByText("Termo A");
    expect(screen.getAllByText("Institucional")).toHaveLength(1);
    expect(screen.getAllByText("Vinculado a procedimento")).toHaveLength(1);
    expect(screen.queryByText("Procedimento")).toBeNull();
  });

  it("o termo aberto mostra o marcador de nascimento", async () => {
    montar("/configuracoes/termos/7");
    expect(
      await screen.findByDisplayValue("Termo de Consentimento LGPD"),
    ).toBeTruthy();
    await waitFor(() => {
      expect(
        screen.getByText(/\[DATA DE NASCIMENTO DO PACIENTE\]/),
      ).toBeTruthy();
    });
  });

  it("o menu aplica o modelo da toxina como procedimento", async () => {
    montar("/configuracoes/termos");
    fireEvent.click(
      await screen.findByRole("button", { name: /Usar Template/i }),
    );
    fireEvent.click(screen.getByText("TCLE Toxina Botulínica"));
    expect(
      await screen.findByDisplayValue("TCLE - Toxina Botulínica"),
    ).toBeTruthy();
    expect(document.querySelector("#naturezaCodigo").value).toBe(
      "PROCEDIMENTO",
    );
  });

  it("a busca de procedimento filtra e o salvamento manda o id", async () => {
    montar("/configuracoes/termos/novo");
    await screen.findByRole("heading", { name: /Novo Termo/i });
    fireEvent.change(screen.getByPlaceholderText(/Termo de Consentimento/i), {
      target: { value: "Termo teste" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Inserir Intro Básica/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Nenhum procedimento vinculado/i }),
    );
    fireEvent.change(screen.getByPlaceholderText("Buscar procedimento..."), {
      target: { value: "limpeza" },
    });
    expect(screen.queryByText("Toxina Botulínica")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /Limpeza de Pele/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Salvar$/ }));
    await waitFor(() => expect(termosApi.create).toHaveBeenCalled());
    const corpo = termosApi.create.mock.calls.at(-1)[0];
    expect(corpo.catalogoProcedimentoSaudeIds).toEqual(["p2"]);
    expect(corpo.ativo).toBe(true);
    expect(corpo.naturezaCodigo).toBe("INSTITUCIONAL");
    expect(corpo.titulo).toBe("Termo teste");
  });

  it("a lista vazia oferece o modelo LGPD e o termo em branco", async () => {
    termosApi.list.mockResolvedValueOnce([]);
    montar("/configuracoes/termos");
    expect(
      await screen.findByRole("button", { name: /Usar Template LGPD/i }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Criar do zero/i }));
    expect(
      await screen.findByRole("heading", { name: /Novo Termo/i }),
    ).toBeTruthy();
  });

  it("a lista mostra o procedimento do catálogo sem termo", async () => {
    montar("/configuracoes/termos");
    expect(await screen.findByText(/sem termo vinculado/i)).toBeTruthy();
    expect(screen.getByText("Limpeza de Pele")).toBeTruthy();
  });

  it.each([
    {
      menu: "TCLE Toxina Botulínica",
      titulo: "TCLE - Toxina Botulínica",
      natureza: "PROCEDIMENTO",
      esperado: [
        "<strong>TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO — TOXINA BOTULÍNICA</strong>",
        "(que promove o relaxamento dos músculos)",
        "Sensação de fraqueza ao mastigar",
        "<ul><li>",
        "Data de nascimento: [DATA DE NASCIMENTO DO PACIENTE] · Contato:",
      ],
    },
    {
      menu: "TCLE Preenchimento",
      titulo: "TCLE - Preenchimento com Ácido Hialurônico",
      natureza: "PROCEDIMENTO",
      esperado: [
        "<strong>TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO — PREENCHIMENTO COM ÁCIDO HIALURÔNICO</strong>",
        "Formação de nódulos e/ou fibrose na região de aplicação;",
        "<ul><li>",
        "Paciente: [NOME DO PACIENTE] · Data de nascimento:",
      ],
    },
    {
      menu: "Consentimento de Imagem",
      titulo: "Termo de Consentimento de Uso de Imagem",
      natureza: "INSTITUCIONAL",
      esperado: [
        "<strong>TERMO DE CONSENTIMENTO DE USO DE IMAGEM</strong>",
        "CPF: [CPF DO PACIENTE] · Data de nascimento: [DATA DE NASCIMENTO DO PACIENTE]",
        "Profissional: [NOME DO PROFISSIONAL]",
      ],
    },
    {
      menu: "Template LGPD",
      titulo: "Termo de Consentimento LGPD",
      natureza: "INSTITUCIONAL",
      esperado: [
        "1. O que é coletado",
        "2. Para que serve",
        "3. Onde fica",
        "4. O que posso pedir",
        "Aceito este termo.",
      ],
    },
  ])(
    "aplicarModelo ($menu) carrega e salva o corpo completo formatado sem &nbsp;",
    async ({ menu, titulo, natureza, esperado }) => {
      termosApi.create.mockClear();
      montar("/configuracoes/termos");
      fireEvent.click(
        await screen.findByRole("button", { name: /Usar Template/i }),
      );
      fireEvent.click(screen.getByText(menu));
      expect(await screen.findByDisplayValue(titulo)).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /^Salvar$/ }));
      await waitFor(() => expect(termosApi.create).toHaveBeenCalled());
      const payload = termosApi.create.mock.calls.at(-1)[0];
      expect(payload.titulo).toBe(titulo);
      expect(payload.naturezaCodigo).toBe(natureza);
      expect(payload.conteudo).not.toContain("&nbsp;");
      expect(payload.conteudo).not.toContain("\u00A0");
      for (const trecho of esperado) {
        expect(payload.conteudo).toContain(trecho);
      }
    },
  );

  it("onUseLgpdTemplate limpa erros do formulário e salva o corpo completo do LGPD", async () => {
    termosApi.create.mockClear();
    montar("/configuracoes/termos/novo");
    await screen.findByRole("heading", { name: /Novo Termo/i });

    fireEvent.click(screen.getByRole("button", { name: /^Salvar$/ }));
    expect(await screen.findByText("Título obrigatório")).toBeTruthy();
    expect(screen.getByText("Conteúdo obrigatório")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Usar Template LGPD/i }),
    );
    expect(screen.queryByText("Título obrigatório")).toBeNull();
    expect(screen.queryByText("Conteúdo obrigatório")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Salvar$/ }));
    await waitFor(() => expect(termosApi.create).toHaveBeenCalled());
    const payload = termosApi.create.mock.calls.at(-1)[0];
    expect(payload.titulo).toBe("Termo de Consentimento LGPD");
    expect(payload.naturezaCodigo).toBe("INSTITUCIONAL");
    expect(payload.conteudo).toContain("1. O que é coletado");
    expect(payload.conteudo).toContain("4. O que posso pedir");
    expect(payload.conteudo).toContain("Aceito este termo.");
    expect(payload.conteudo).not.toContain("<strong>");
    expect(payload.conteudo).not.toContain("&nbsp;");
    expect(payload.conteudo).not.toContain("\u00A0");
  });
});
