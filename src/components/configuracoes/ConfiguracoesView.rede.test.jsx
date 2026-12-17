import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

const cap = vi.hoisted(() => ({ hub: null, det: null }));
vi.mock("./ConfigHub", () => ({
  ConfigHub: (p) => {
    cap.hub = p;
    return <div data-testid="hub" />;
  },
}));
vi.mock("./ConfigDetailView", () => ({
  ConfigDetailView: (p) => {
    cap.det = p;
    return <div data-testid="det" />;
  },
}));
import { ConfiguracoesView } from "./ConfiguracoesView";

const TODAS = {
  canSeeAnamnese: true,
  canSeeProcedimentos: true,
  canSeeTermos: true,
  canSeePerfil: true,
  canSeeClinica: true,
  canSeeAgendaConfig: true,
  canSeeEquipe: true,
};
const NENHUMA = Object.fromEntries(Object.keys(TODAS).map((k) => [k, false]));
const AVISO_HUB = "Selecione uma área para configurar";
const montar = (props, strict = false) => {
  const el = <ConfiguracoesView irParaSecao={vi.fn()} {...props} />;
  return render(strict ? <React.StrictMode>{el}</React.StrictMode> : el);
};
const seletor = () => screen.getByRole("button", { expanded: false });

beforeEach(() => {
  cap.hub = null;
  cap.det = null;
});

describe("ConfiguracoesView rede: hub", () => {
  it("sem secao mostra cabecalho, subtitulo do hub e so o ConfigHub", () => {
    const { container } = montar({ configSection: null });
    const h2 = screen.getByRole("heading", { level: 2, name: "Configurações" });
    expect(h2.className).toContain("lg:sr-only");
    expect(screen.getByText(AVISO_HUB)).toBeInTheDocument();
    expect(screen.getByTestId("hub")).toBeInTheDocument();
    expect(screen.queryByTestId("det")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(container.querySelector(".md\\:hidden")).toBeNull();
    expect(container.querySelector(".animate-config-fade-in")).toBeNull();
    expect(
      container
        .querySelector("svg.lucide-settings")
        .getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("flags do hub: padrao so canSeePerfil verdadeiro; onSelectCategory e funcao", () => {
    montar({ configSection: null });
    expect(cap.hub).toEqual({
      canSeeAnamnese: false,
      canSeeProcedimentos: false,
      canSeeTermos: false,
      canSeePerfil: true,
      canSeeClinica: false,
      canSeeAgendaConfig: false,
      canSeeEquipe: false,
      onSelectCategory: expect.any(Function),
    });
  });

  it("flags passadas chegam ao hub exatamente", () => {
    montar({
      configSection: null,
      ...TODAS,
      canSeePerfil: false,
      canSeeEquipe: false,
    });
    expect(cap.hub).toMatchObject({
      ...TODAS,
      canSeePerfil: false,
      canSeeEquipe: false,
    });
  });

  it("escolher categoria leva a primeira secao visivel quando a atual nao pertence a ela", () => {
    const irParaSecao = vi.fn();
    montar({ configSection: null, ...TODAS, irParaSecao });
    cap.hub.onSelectCategory("agenda");
    expect(irParaSecao).toHaveBeenCalledTimes(1);
    expect(irParaSecao).toHaveBeenCalledWith("horarios-funcionamento");
  });

  it("escolher categoria respeita permissao: so itens visiveis entram", () => {
    const irParaSecao = vi.fn();
    montar({
      configSection: null,
      ...NENHUMA,
      canSeeTermos: true,
      irParaSecao,
    });
    cap.hub.onSelectCategory("termos-assinatura");
    expect(irParaSecao).toHaveBeenCalledWith("termos");
  });

  it("categoria sem item visivel, ou chave inexistente, nao navega", () => {
    const irParaSecao = vi.fn();
    montar({ configSection: null, ...NENHUMA, irParaSecao });
    cap.hub.onSelectCategory("agenda");
    cap.hub.onSelectCategory("nao-existe");
    expect(irParaSecao).not.toHaveBeenCalled();
  });
});

describe("ConfiguracoesView rede: detalhe", () => {
  it("com secao abre o detalhe com a categoria dela, subtitulo da categoria e fade", () => {
    const irParaSecao = vi.fn();
    const cb = Object.fromEntries(
      [
        "onClinicaAtualizada",
        "onPerfilAtualizado",
        "onPacientesCatalogRefresh",
        "onDisponibilidadeInvalidate",
        "onDirtyHorariosChange",
        "onDirtyFichaChange",
        "onNavigateAgenda",
        "onSelectPatient",
        "onEquipeInvalidate",
      ].map((k) => [k, vi.fn()]),
    );
    const { container } = montar({
      configSection: "agenda-feriados",
      ...TODAS,
      irParaSecao,
      ...cb,
    });
    expect(screen.getByTestId("det")).toBeInTheDocument();
    expect(screen.queryByTestId("hub")).toBeNull();
    expect(
      screen.getByText("Horários, feriados e mensagens"),
    ).toBeInTheDocument();
    expect(screen.queryByText(AVISO_HUB)).toBeNull();
    expect(container.querySelector(".animate-config-fade-in")).not.toBeNull();
    expect(cap.det).toMatchObject({
      categoryKey: "agenda",
      configSection: "agenda-feriados",
      irParaSecao,
      ...TODAS,
      ...cb,
    });
    expect(cap.det.onBackToHub).toEqual(expect.any(Function));
    expect(cap.det.sectionGuardRef).toEqual({ current: null });
  });

  it("onBackToHub chama irParaSecao(null) uma vez", () => {
    const irParaSecao = vi.fn();
    montar({ configSection: "perfil", irParaSecao }, true);
    cap.det.onBackToHub();
    expect(irParaSecao).toHaveBeenCalledTimes(1);
    expect(irParaSecao).toHaveBeenCalledWith(null);
  });

  it("secao desconhecida cai no hub", () => {
    montar({ configSection: "inexistente", ...TODAS });
    expect(screen.getByTestId("hub")).toBeInTheDocument();
    expect(screen.queryByTestId("det")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("deep-link depois da montagem troca de hub para detalhe e volta; categoria muda com a secao", () => {
    const irParaSecao = vi.fn();
    const tela = (s) => (
      <ConfiguracoesView
        {...TODAS}
        irParaSecao={irParaSecao}
        configSection={s}
      />
    );
    const v = render(tela(null));
    expect(screen.getByTestId("hub")).toBeInTheDocument();
    v.rerender(tela("fichas"));
    expect(cap.det.categoryKey).toBe("anamnese");
    expect(screen.getByText("Fichas e acesso público")).toBeInTheDocument();
    v.rerender(tela("clinica"));
    expect(cap.det.categoryKey).toBe("dados-clinica");
    expect(
      screen.getByText("Logo, endereço e CNPJ da clínica"),
    ).toBeInTheDocument();
    v.rerender(tela(null));
    expect(screen.getByTestId("hub")).toBeInTheDocument();
    expect(screen.queryByTestId("det")).toBeNull();
    v.rerender(tela("termos"));
    expect(cap.det.categoryKey).toBe("termos-assinatura");
    expect(
      screen.getByText("Termos de consentimento e métodos de assinatura"),
    ).toBeInTheDocument();
  });

  it("pular de um card para outro pelo menu nao remonta o detalhe (key estavel)", () => {
    const tela = (s) => (
      <ConfiguracoesView {...TODAS} irParaSecao={vi.fn()} configSection={s} />
    );
    const v = render(tela("fichas"));
    const antes = v.container.querySelector(".animate-config-fade-in");
    expect(antes).not.toBeNull();
    v.rerender(tela("agenda-feriados"));
    expect(cap.det.categoryKey).toBe("agenda");
    expect(screen.getByText("Horários, feriados e mensagens")).toBeInTheDocument();
    expect(v.container.querySelector(".animate-config-fade-in")).toBe(antes);
    v.rerender(tela("procedimentos"));
    expect(cap.det.categoryKey).toBe("procedimentos");
    expect(v.container.querySelector(".animate-config-fade-in")).toBe(antes);
  });
});

describe("ConfiguracoesView rede: dropdown mobile", () => {
  it("fechado mostra a secao ativa com aria-expanded=false e haspopup=listbox", () => {
    montar({ configSection: "agenda-feriados", ...TODAS });
    const b = seletor();
    expect(b.getAttribute("aria-haspopup")).toBe("listbox");
    expect(b.getAttribute("type")).toBe("button");
    expect(within(b).getByText("Feriados")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(b.querySelectorAll("svg[aria-hidden='true']").length).toBe(2);
  });

  it("abrir lista mostra so os itens do card aberto, sem titulo de grupo, com opcao marcada", () => {
    montar({ configSection: "agenda-feriados", ...TODAS });
    fireEvent.click(seletor());
    const lista = screen.getByRole("listbox", {
      name: "Seções de configuração",
    });
    expect(screen.getByRole("button", { expanded: true })).toBeInTheDocument();
    expect(lista.querySelectorAll("p").length).toBe(0);
    const opcoes = within(lista).getAllByRole("option");
    expect(opcoes.map((o) => o.textContent)).toEqual([
      "Horário de atendimento",
      "Feriados",
      "Templates de mensagem",
    ]);
    const marcadas = opcoes.filter(
      (o) => o.getAttribute("aria-selected") === "true",
    );
    expect(marcadas.map((o) => o.textContent)).toEqual(["Feriados"]);
    expect(
      screen.getByRole("button", { name: "Fechar seletor de seção" }),
    ).toBeInTheDocument();
  });

  it("cada card com mais de um item lista so os seus", () => {
    const casos = [
      ["procedimentos", ["Procedimentos", "Protocolos de Orientações"]],
      ["anamnese-publica", ["Fichas", "Acesso Público"]],
      ["metodos-assinatura", ["Termos de Consentimento", "Métodos de Assinatura"]],
    ];
    casos.forEach(([configSection, esperado]) => {
      const v = montar({ configSection, ...TODAS });
      fireEvent.click(seletor());
      expect(
        screen.getAllByRole("option").map((o) => o.textContent),
      ).toEqual(esperado);
      v.unmount();
    });
  });

  it("card de um item so (Meu Perfil, Dados da Clinica, Pacientes) nao tem seletor", () => {
    ["perfil", "clinica", "pacientes-inativados"].forEach((configSection) => {
      const v = montar({ configSection, ...TODAS });
      expect(screen.getByTestId("det")).toBeInTheDocument();
      expect(screen.queryByRole("button", { expanded: false })).toBeNull();
      expect(v.container.querySelector(".md\\:hidden")).toBeNull();
      v.unmount();
    });
  });

  it("o seletor so existe abaixo de md, onde o menu lateral nao cabe", () => {
    const { container } = montar({ configSection: "agenda-feriados", ...TODAS });
    expect(seletor().parentElement.className).toContain("md:hidden");
    expect(container.querySelector(".lg\\:hidden.relative")).toBeNull();
  });

  it("secao pedida sem permissao: o seletor acompanha a secao que de fato abre", () => {
    const v = montar({ configSection: "procedimentos", ...NENHUMA, canSeePerfil: true });
    expect(screen.queryByRole("button", { expanded: false })).toBeNull();
    v.unmount();
    montar({ configSection: "procedimentos", ...NENHUMA, canSeeAgendaConfig: true });
    expect(within(seletor()).getByText("Horário de atendimento")).toBeInTheDocument();
  });

  it("fechar pelo fundo recolhe a lista sem navegar", () => {
    const irParaSecao = vi.fn();
    montar({ configSection: "fichas", ...TODAS, irParaSecao });
    fireEvent.click(seletor());
    fireEvent.click(
      screen.getByRole("button", { name: "Fechar seletor de seção" }),
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(irParaSecao).not.toHaveBeenCalled();
  });

  it("clicar o seletor de novo recolhe", () => {
    montar({ configSection: "fichas", ...TODAS });
    fireEvent.click(seletor());
    fireEvent.click(screen.getByRole("button", { expanded: true }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("escolher opcao fecha a lista e chama irParaSecao(id) uma vez, mesmo em StrictMode", () => {
    const irParaSecao = vi.fn();
    montar({ configSection: "horarios-funcionamento", ...TODAS, irParaSecao }, true);
    fireEvent.click(seletor());
    fireEvent.click(screen.getByRole("option", { name: "Feriados" }));
    expect(irParaSecao).toHaveBeenCalledTimes(1);
    expect(irParaSecao).toHaveBeenCalledWith("agenda-feriados");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("com guarda no sectionGuardRef, a escolha vai para a guarda e nao para irParaSecao", () => {
    const irParaSecao = vi.fn();
    const guarda = vi.fn();
    montar({ configSection: "anamnese-publica", ...TODAS, irParaSecao }, true);
    cap.det.sectionGuardRef.current = guarda;
    fireEvent.click(seletor());
    fireEvent.click(screen.getByRole("option", { name: "Fichas" }));
    expect(guarda).toHaveBeenCalledTimes(1);
    expect(guarda).toHaveBeenCalledWith("fichas");
    expect(irParaSecao).not.toHaveBeenCalled();
  });
});
