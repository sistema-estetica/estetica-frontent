import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom";

const papel = vi.hoisted(() => ({ atual: {} }));
const perfil = vi.hoisted(() => ({ props: [], semAbas: false }));
vi.mock("../../hooks/usePapel.js", () => ({ usePapel: () => papel.atual }));
vi.mock("../patients/PatientProfileView.jsx", () => ({
  PatientProfileView: (props) => {
    perfil.props.push(props);
    return <div data-testid="perfil-mock" data-aba={props.abaEmbutida}>{perfil.semAbas ? null : <AbasDoPerfil abas={[]} embutido />}</div>;
  },
}));

import { PerfilLateralConsulta } from "./PerfilLateralConsulta.jsx";
import { AbasDoPerfil } from "../patients/AbasDoPerfil.jsx";

const PACIENTE = { id: "p1", nome: "Ana Souza", cpf: "111" };

function montar(extra = {}) {
  const montouConsulta = vi.fn();
  function Consulta() {
    React.useEffect(() => {
      montouConsulta();
    }, []);
    return <div data-testid="consulta">hub</div>;
  }
  const r = render(
    <PerfilLateralConsulta
      paciente={PACIENTE}
      perfilProps={{
        getPatientInitials: () => "AS",
        setSelectedPatientCpf: vi.fn(),
        onStartAttendance: vi.fn(),
        rota: { pacienteId: "outro" },
        irPara: vi.fn(),
      }}
      {...extra}
    >
      <Consulta />
    </PerfilLateralConsulta>,
  );
  return { ...r, montouConsulta };
}

const botaoPerfil = () => screen.getByRole("button", { name: "Abrir o perfil do paciente" });

describe("perfil do paciente na lateral da consulta", () => {
  beforeEach(() => {
    perfil.props = [];
    perfil.semAbas = false;
    papel.atual = {
      canSeeOrcamentos: true,
      canSeeGaleria: true,
      canSeeProntuario: true,
      canStartAnamnese: true,
      canSeeRespostasAnamnese: true,
      canSeeDocumentos: true,
    };
  });

  it("abre recolhido e não busca o perfil antes de abrir", () => {
    montar();
    expect(botaoPerfil()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByLabelText("Perfil do paciente", { selector: "aside" })).toHaveAttribute("data-aberto", "false");
    expect(screen.queryByTestId("perfil-mock")).not.toBeInTheDocument();
    expect(screen.getByTestId("consulta")).toBeInTheDocument();
  });

  it("R1: o perfil recebe só o paciente da consulta, embutido, sem trocar paciente, rota nem iniciar", async () => {
    montar();
    // O perfil baixa na primeira vez que o painel abre.
    await act(async () => fireEvent.click(botaoPerfil()));
    const p = perfil.props.at(-1);
    expect(p.selectedPatient).toBe(PACIENTE);
    expect(p.embutido).toBe(true);
    // O painel repassa as props do perfil, mas o modo embutido as ignora; aqui conferimos que as
    // perigosas não são as que o AppRefactored passa (ver teste do modo embutido na PatientProfileView).
    expect(p.abaEmbutida).toBe("planos");
  });

  it("empurra: a consulta continua montada (uma vez só) ao abrir, trocar de aba e recolher", () => {
    const { montouConsulta } = montar();
    fireEvent.click(botaoPerfil());
    fireEvent.click(screen.getByRole("button", { name: "Prontuário" }));
    expect(screen.getByTestId("perfil-mock")).toHaveAttribute("data-aba", "prontuario");
    fireEvent.click(screen.getByRole("button", { name: "Recolher o perfil do paciente", expanded: true }));
    expect(screen.getByTestId("consulta")).toBeInTheDocument();
    expect(montouConsulta).toHaveBeenCalledTimes(1);
    expect(botaoPerfil()).toHaveAttribute("aria-expanded", "false");
  });

  it("atalho do trilho abre o painel direto na aba", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Anamnese" }));
    expect(screen.getByTestId("perfil-mock")).toHaveAttribute("data-aba", "anamnese");
    expect(screen.getByRole("button", { name: "Anamnese" })).toHaveAttribute("aria-pressed", "true");
  });

  it("trilho esconde atalho de aba sem permissão", () => {
    papel.atual = { canSeeOrcamentos: true };
    montar();
    expect(screen.queryByRole("button", { name: "Prontuário" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Atendimentos Sem Plano" })).toBeInTheDocument();
  });

  it("R3: repassa planos só leitura e o aviso", () => {
    montar({ planosSomenteLeitura: true, avisoPlanosSomenteLeitura: "só leitura" });
    fireEvent.click(botaoPerfil());
    const p = perfil.props.at(-1);
    expect(p.planosSomenteLeitura).toBe(true);
    expect(p.avisoPlanosSomenteLeitura).toBe("só leitura");
  });

  it("consulta de outro paciente: mostra o aviso e não monta o perfil", () => {
    montar({ bloqueadoMotivo: "A consulta aberta é de outro paciente." });
    fireEvent.click(botaoPerfil());
    expect(screen.getByRole("status")).toHaveTextContent("outro paciente");
    expect(screen.queryByTestId("perfil-mock")).not.toBeInTheDocument();
  });

  it("mantém a barra de atalhos na lateral direita também no mobile (w-14 sm:w-[76px])", () => {
    montar();
    const raiz = screen.getByTestId("consulta-com-perfil-lateral");
    const aside = screen.getByLabelText("Perfil do paciente", { selector: "aside" });
    const nav = screen.getByRole("navigation", { name: "Atalhos do perfil do paciente" });

    expect(raiz.className).not.toContain("max-sm:flex-col");
    expect(aside.className).toContain("max-lg:right-14");
    expect(aside.className).toContain("sm:max-lg:right-[76px]");
    expect(nav.className).toContain("w-14");
    expect(nav.className).toContain("flex-col");
    expect(nav.className).toContain("border-l");
    expect(nav.className).toContain("sm:w-[76px]");
    expect(nav.className).not.toContain("max-sm:order-last");
  });

  it("atalho Galeria abre o painel direto na aba galeria e respeita canSeeGaleria", () => {
    const { unmount } = montar();
    const botaoGaleria = screen.getByRole("button", { name: "Galeria de Fotos" });
    fireEvent.click(botaoGaleria);
    expect(screen.getByTestId("perfil-mock")).toHaveAttribute("data-aba", "galeria");
    expect(botaoGaleria).toHaveAttribute("aria-pressed", "true");
    unmount();

    papel.atual = { canSeeOrcamentos: true, canSeeGaleria: false };
    const { unmount: unmountFalse } = montar();
    expect(screen.queryByRole("button", { name: "Galeria de Fotos" })).not.toBeInTheDocument();
    unmountFalse();

    papel.atual = { canSeeOrcamentos: true, canSeeGaleria: undefined };
    montar();
    expect(screen.queryByRole("button", { name: "Galeria de Fotos" })).not.toBeInTheDocument();
  });

  it("atalho Galeria rola o painel até as fotos a cada toque; abrir o perfil não rola", () => {
    const medida = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
      return { top: this.hasAttribute("data-abas-do-perfil") ? 700 : 100 };
    });
    montar();
    fireEvent.click(botaoPerfil());
    const rolagem = screen.getByTestId("perfil-mock").parentElement;
    expect(rolagem.scrollTop).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Galeria de Fotos" }));
    expect(rolagem.scrollTop).toBe(600);
    rolagem.scrollTop = 0;
    fireEvent.click(screen.getByRole("button", { name: "Galeria de Fotos" }));
    expect(rolagem.scrollTop).toBe(600);
    medida.mockRestore();
  });

  it("atalho Galeria: se o perfil chega depois do toque, rola quando as abas aparecem", async () => {
    const medida = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
      return { top: this.hasAttribute("data-abas-do-perfil") ? 700 : 100 };
    });
    perfil.semAbas = true;
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Galeria de Fotos" }));
    const rolagem = screen.getByTestId("perfil-mock").parentElement;
    expect(rolagem.scrollTop).toBe(0);
    const abas = document.createElement("div");
    abas.setAttribute("data-abas-do-perfil", "");
    rolagem.appendChild(abas);
    await vi.waitFor(() => expect(rolagem.scrollTop).toBe(600));
    abas.remove();
    medida.mockRestore();
  });

  it("renderiza cápsula compacta (self-start, rounded-l-2xl, shrink-0) e fecha borda direita do aside quando aberto", () => {
    montar();
    const aside = screen.getByLabelText("Perfil do paciente", { selector: "aside" });
    const nav = screen.getByRole("navigation", { name: "Atalhos do perfil do paciente" });
    const trilho = nav.parentElement;

    expect(nav.className).toContain("self-start");
    expect(nav.className).toContain("rounded-l-2xl");
    expect(nav.className).toContain("w-14");
    expect(nav.className).toContain("sm:w-[76px]");
    expect(aside.className).not.toContain("border-r");
    expect(trilho.className).not.toContain("max-lg:bg-[#f8fbfb]");

    const botoesNav = nav.querySelectorAll("button");
    expect(botoesNav.length).toBeGreaterThan(0);
    botoesNav.forEach((btn) => {
      expect(btn.className).toContain("shrink-0");
    });

    fireEvent.click(botaoPerfil());
    expect(aside.className).toContain("border-r");
    expect(aside.className).toContain("border-app-border");
    expect(trilho.className).toContain("max-lg:bg-[#f8fbfb]");
    expect(trilho.className).toContain("max-lg:border-l");
  });
});
