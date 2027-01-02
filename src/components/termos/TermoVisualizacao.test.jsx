import React, { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TermoVisualizacao } from "./TermoVisualizacao";

function montar(props) {
  return render(
    <StrictMode>
      <TermoVisualizacao {...props} />
    </StrictMode>,
  );
}

function faixa(rotulo) {
  return screen.getByText(
    (_, el) => el?.tagName === "P" && (el.textContent || "").includes(rotulo),
  );
}

describe("TermoVisualizacao", () => {
  it("sem título mostra o reserva e, sem dados, omite as linhas vazias sem colchetes", async () => {
    montar({});
    await waitFor(() => {
      expect(
        screen.getByText("Termo de Consentimento LGPD"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/CLÍNICA:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/PROFISSIONAL:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/PACIENTE:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[Nome da Clínica\]/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[Endereço da Clínica\]/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[Telefone da Clínica\]/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[Nome do Profissional\]/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/\[CPF\/CRM do Profissional\]/),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\[Nome do Paciente\]/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[CPF do Paciente\]/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[Telefone do Paciente\]/)).not.toBeInTheDocument();
  });

  it("na faixa, o nome curto vence o nome completo e o CPF vence o CRM", async () => {
    montar({
      pacienteCtx: {
        nome: "Ana",
        nomeCompleto: "Ana Completa",
        cpf: "1",
        telefone: "9",
      },
      profissionalCtx: { nome: "Dra Lua", cpf: "111", crm: "CRM-9" },
      clinicaCtx: { nome: "Sol", endereco: "Rua A", telefone: "11" },
    });
    await waitFor(() => {
      expect(faixa("PACIENTE:").textContent).toContain("Ana");
    });
    const paciente = faixa("PACIENTE:").textContent;
    expect(paciente).toContain("Ana");
    expect(paciente).not.toContain("Ana Completa");
    expect(faixa("PROFISSIONAL:").textContent).toContain("111");
    expect(faixa("PROFISSIONAL:").textContent).not.toContain("CRM-9");
  });

  it("sem nome curto, usa o nome completo; sem CPF, usa o CRM", async () => {
    montar({
      pacienteCtx: { nomeCompleto: "Ana Completa" },
      profissionalCtx: { nome: "Dra Lua", crm: "CRM-9" },
    });
    await waitFor(() => {
      expect(faixa("PACIENTE:").textContent).toContain("Ana Completa");
    });
    expect(faixa("PROFISSIONAL:").textContent).toContain("CRM-9");
  });

  it("sem conteúdo, os dois parágrafos de reserva aparecem pelo sentido", async () => {
    montar({});
    await waitFor(() => {
      expect(screen.getByText(/procedimento estético/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/histórico que informei é verdadeiro/),
    ).toBeInTheDocument();
  });

  it("com conteúdo, troca o token e mostra o filho na faixa de baixo", async () => {
    montar({
      titulo: "Termo curto",
      conteudo: "Oi [NOME DO PACIENTE]",
      pacienteCtx: { nome: "Ana" },
      children: <span>Assinatura do responsável</span>,
    });
    await waitFor(() => {
      expect(screen.getByText("Oi Ana")).toBeInTheDocument();
    });
    expect(screen.getByText("Termo curto")).toBeInTheDocument();
    expect(screen.getByText("Assinatura do responsável")).toBeInTheDocument();
    expect(screen.queryByText(/procedimento estético/)).not.toBeInTheDocument();
  });

  it("preserva paragrafos HTML separados sem colapsar em bloco unico", async () => {
    const html =
      "<p>Primeiro paragrafo de [NOME DO PACIENTE].</p>\n<p><strong>SUBTITULO</strong></p>\n<p>Segundo paragrafo.</p>";
    const { container } = montar({
      titulo: "Termo multi",
      conteudo: html,
      pacienteCtx: { nome: "Ana" },
    });
    await waitFor(() => {
      expect(screen.getByText("SUBTITULO")).toBeInTheDocument();
    });
    const paragrafos = [...container.querySelectorAll(".ql-editor p")].map(
      (p) => p.textContent,
    );
    expect(paragrafos).toEqual([
      "Primeiro paragrafo de Ana.",
      "SUBTITULO",
      "Segundo paragrafo.",
    ]);
  });

  it("troca o espaço não quebrável por espaço comum e mantém parágrafos e listas", () => {
    const { container } = montar({
      conteudo:
        "<p>Trata\u00A0dados&nbsp;pessoais&nbsp;de&nbsp;[NOME&nbsp;DO&nbsp;PACIENTE]</p><p>Lei&nbsp;13.709/2018</p><ol><li>Um&nbsp;item</li><li>Outro</li></ol>",
      pacienteCtx: { nome: "Ana" },
    });
    const corpo = container.querySelector(".ql-editor");
    expect(corpo.innerHTML).not.toMatch(/&nbsp;|\u00A0/);
    expect([...corpo.querySelectorAll("p, li")].map((el) => el.textContent)).toEqual([
      "Trata dados pessoais de Ana",
      "Lei 13.709/2018",
      "Um item",
      "Outro",
    ]);
  });
});
