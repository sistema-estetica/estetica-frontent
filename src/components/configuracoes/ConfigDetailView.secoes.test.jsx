import React, { StrictMode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfigDetailView } from "./ConfigDetailView";
import { ConfiguracoesView } from "./ConfiguracoesView";

vi.mock("./BancoProcedimentosPanel", () => ({
  BancoProcedimentosPanel: () => <div>painel-procedimentos</div>,
}));
vi.mock("./MetodosAssinaturaPanel", () => ({
  MetodosAssinaturaPanel: () => <div>painel-metodos</div>,
}));
vi.mock("./DadosClinicaPanel", () => ({
  DadosClinicaPanel: () => <div>painel-clinica</div>,
}));
vi.mock("./HorarioClinicaPanel", () => ({
  HorarioClinicaPanel: () => <div>painel-horarios</div>,
}));
vi.mock("./PacientesInativadosPanel", () => ({
  PacientesInativadosPanel: () => <div>painel-inativados</div>,
}));
vi.mock("./MeuPerfilConfigPanel", () => ({
  MeuPerfilConfigPanel: () => <div>painel-perfil</div>,
}));

const TRILHA = "Navegação de configurações";

function Moldura({ estrito, children }) {
  return estrito ? <StrictMode>{children}</StrictMode> : children;
}

function abrirDetalhe(props, estrito = false) {
  return render(
    <Moldura estrito={estrito}>
      <ConfigDetailView
        irParaSecao={vi.fn()}
        onBackToHub={vi.fn()}
        {...props}
      />
    </Moldura>,
  );
}

describe("casca de configurações", () => {
  it("cada seção abre o painel correspondente", () => {
    const casos = [
      [
        "procedimentos",
        "procedimentos",
        { canSeeProcedimentos: true },
        "painel-procedimentos",
      ],
      [
        "metodos-assinatura",
        "termos-assinatura",
        { canSeeTermos: true },
        "painel-metodos",
      ],
      ["clinica", "dados-clinica", { canSeeClinica: true }, "painel-clinica"],
      [
        "horarios-funcionamento",
        "agenda",
        { canSeeAgendaConfig: true },
        "painel-horarios",
      ],
      [
        "pacientes-inativados",
        "pacientes",
        { canSeeEquipe: true },
        "painel-inativados",
      ],
      ["perfil", "meu-perfil", { canSeePerfil: true }, "painel-perfil"],
    ];
    casos.forEach(([configSection, categoryKey, flags, texto], indice) => {
      const view = abrirDetalhe(
        { configSection, categoryKey, ...flags },
        indice === 0,
      );
      expect(screen.getByText(texto)).toBeTruthy();
      view.unmount();
    });
  });

  it("perfil é card de um item só: abre sem barra lateral; a trilha é a da própria ficha", () => {
    abrirDetalhe({
      categoryKey: "meu-perfil",
      configSection: "perfil",
      canSeePerfil: true,
    });
    expect(screen.getByText("painel-perfil")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: TRILHA })).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("a barra lateral lista só os itens do card aberto", () => {
    abrirDetalhe({
      categoryKey: "agenda",
      configSection: "horarios-funcionamento",
      canSeeAgendaConfig: true,
      canSeeClinica: true,
      canSeePerfil: true,
      canSeeProcedimentos: true,
    });
    const lateral = screen.getByRole("complementary");
    expect(
      [...lateral.querySelectorAll("button")].map((b) => b.textContent),
    ).toEqual(["Horário de atendimento", "Feriados", "Templates de mensagem"]);
  });

  it("card de um item só (Dados da Clínica) abre sem barra lateral e com a trilha", () => {
    abrirDetalhe({
      categoryKey: "dados-clinica",
      configSection: "clinica",
      canSeeAgendaConfig: true,
      canSeeClinica: true,
    });
    expect(screen.getByText("painel-clinica")).toBeTruthy();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("navigation", { name: TRILHA })).toBeTruthy();
  });

  it("seção sem permissão deixa a moldura sem painel", () => {
    abrirDetalhe({
      categoryKey: "procedimentos",
      configSection: "procedimentos",
      canSeeProcedimentos: false,
    });
    expect(screen.getByRole("navigation", { name: TRILHA })).toBeTruthy();
    expect(screen.queryByText("painel-procedimentos")).toBeNull();
  });

  it("o seletor de seção chama irParaSecao", () => {
    const irParaSecao = vi.fn();
    render(
      <ConfiguracoesView
        canSeeProcedimentos
        canSeeTermos
        configSection="procedimentos"
        irParaSecao={irParaSecao}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { expanded: false, name: "Procedimentos" }),
    );
    expect(
      screen.getAllByRole("option").map((o) => o.textContent),
    ).toEqual(["Procedimentos", "Protocolos de Orientações"]);
    fireEvent.click(
      screen.getByRole("option", { name: "Protocolos de Orientações" }),
    );
    expect(irParaSecao).toHaveBeenCalledWith("protocolos-orientacoes");
  });
});
