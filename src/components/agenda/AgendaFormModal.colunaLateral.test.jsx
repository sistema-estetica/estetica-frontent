import { createElement } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AgendaFormModal } from "./AgendaFormModal.jsx";
import { ProcedimentosMultiSeletor } from "./ProcedimentosMultiSeletor.jsx";

// Novo Agendamento no computador: os procedimentos ficam na coluna da direita, acima dos horários,
// para o calendário ocupar a altura toda. Abaixo de 1024px nada muda.

const midia = vi.hoisted(() => ({ desktop: true }));

vi.mock("../../contexts/OrgContext", () => ({
  useOrg: () => ({
    roleUserId: "prof-1",
    roleNome: "Dra. Teste",
    orgId: "org-1",
    apareceNaAgenda: true,
  }),
}));
vi.mock("../../contexts/useToast.js", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock("../../hooks/useMediaQuery.js", () => ({
  useMediaQuery: () => midia.desktop,
}));
vi.mock("../../hooks/agenda/useDisponibilidadeDoDia.js", () => ({
  useDisponibilidadeDoDia: () => ({
    slots: [],
    loading: false,
    error: null,
    reload: () => {},
  }),
}));

beforeAll(() => {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
});

beforeEach(() => {
  midia.desktop = true;
});

const catalogo = [
  { id: "c1", nome: "Limpeza de pele", duracaoMinutos: 30 },
  { id: "c2", nome: "Peeling químico", duracaoMinutos: 30 },
];

function agenda(formExtra, extra) {
  return {
    modalMode: "create",
    isModoPlanejamento: false,
    patientSelectLocked: false,
    roleUserIdAgenda: "ana",
    equipeList: [{ roleUserId: "ana", nome: "Dra. Ana", apareceNaAgenda: true }],
    procedimentoOptions: catalogo,
    itensPlanoDisponiveis: [],
    planoItemEscolhidoPorCatalogo: {},
    setPlanoItemEscolhidoPorCatalogo: vi.fn(),
    form: {
      pacienteId: "p1",
      pacienteNome: "Paciente Teste",
      tipoAtendimento: "procedimento",
      tipoAtendimentoLocked: false,
      catalogoProcedimentoSaudeIds: ["c1", "c2"],
      data: "2026-11-26",
      horaInicio: "",
      horaFimSlot: "",
      observacao: "",
      ...formExtra,
    },
    updateForm: vi.fn(),
    saveAppointment: vi.fn(),
    closeModal: vi.fn(),
    selectDispCalendarioDia: vi.fn(),
    selectDispSlot: vi.fn(),
    clearRangeSelection: vi.fn(),
    handleProximoHorarioLivre: vi.fn(),
    dispCalendarioHeatmap: { cells: [] },
    canSeeAgendaMulti: true,
    canEncaixarForaDisp: true,
    setRoleUserIdAgenda: vi.fn(),
    ...extra,
  };
}

function abrir(formExtra, extra) {
  const a = agenda(formExtra, extra);
  render(createElement(AgendaFormModal, { agenda: a }));
  return a;
}

/** Coluna da direita = quem contém o cabeçalho "Horários · …" ou a faixa do horário escolhido. */
function colunaDe(elemento) {
  return elemento.closest("div.px-4");
}

describe("Novo Agendamento · procedimentos na coluna da direita", () => {
  it("no computador o cartão de procedimentos fica na mesma coluna dos horários", () => {
    abrir();
    const titulo = screen.getByText(/Procedimentos do Atendimento/);
    const coluna = colunaDe(screen.getByText(/Horários · selecione o início/));
    expect(coluna).not.toBeNull();
    expect(coluna).toContainElement(titulo);
    expect(screen.getAllByText(/Procedimentos do Atendimento/)).toHaveLength(1);
    expect(within(coluna).getByText("Limpeza de pele")).toBeInTheDocument();
    expect(within(coluna).getByText("Peeling químico")).toBeInTheDocument();
  });

  it("o Adicionar fica na linha do título e abre a busca", () => {
    abrir();
    const botoes = screen.getAllByRole("button", { name: "Adicionar" });
    expect(botoes).toHaveLength(1);
    expect(
      botoes[0].parentElement,
    ).toContainElement(screen.getByText(/Procedimentos do Atendimento/));
    fireEvent.click(botoes[0]);
    expect(
      screen.getByRole("combobox", { name: /procedimento/i }),
    ).toBeInTheDocument();
  });

  it("com o horário escolhido a lista sai e fica só a faixa com alterar", () => {
    const a = abrir({ horaInicio: "09:00", horaFimSlot: "09:30" });
    const faixa = screen.getByText(/^09:00–\d{2}:\d{2} · \d+ min$/);
    // A faixa não repete os procedimentos: eles estão no cartão logo acima.
    expect(faixa).not.toHaveTextContent("Limpeza de pele");
    const coluna = colunaDe(faixa);
    expect(coluna).toContainElement(
      screen.getByText(/Procedimentos do Atendimento/),
    );
    expect(screen.queryByText(/Horários · /)).not.toBeInTheDocument();
    expect(screen.queryByRole("listbox", { name: /horário/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "alterar" }));
    expect(a.clearRangeSelection).toHaveBeenCalledTimes(1);
  });

  it("consulta não mostra cartão de procedimentos na coluna", () => {
    abrir({ tipoAtendimento: "consulta", catalogoProcedimentoSaudeIds: [] });
    expect(
      screen.queryByText(/Procedimentos do Atendimento/),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Horários · selecione o início/)).toBeInTheDocument();
  });

  it("abaixo de 1024px continua como antes: cartão em cima, com o Adicionar embaixo da lista", () => {
    midia.desktop = false;
    abrir();
    const titulo = screen.getByText(/Procedimentos do Atendimento/);
    expect(screen.queryByText(/Horários · /)).not.toBeInTheDocument();
    const adicionar = screen.getByRole("button", { name: "Adicionar" });
    expect(adicionar.parentElement).not.toContainElement(titulo);
  });
});

describe("ProcedimentosMultiSeletor · naColuna", () => {
  const procs = [{ id: "c1", nome: "Limpeza de pele" }];

  it("sem naColuna mantém o teto e o botão de 44px", () => {
    render(
      createElement(ProcedimentosMultiSeletor, {
        procedimentos: procs,
        onRemover: () => {},
      }),
    );
    expect(screen.getByRole("list").className).toContain("max-h-[7.5rem]");
    expect(
      screen.getByRole("button", { name: "Remover Limpeza de pele" }).className,
    ).toMatch(/(^| )min-h-\[44px\]/);
  });

  it("naColuna: linha mais baixa com mouse e 44px no toque", () => {
    render(
      createElement(ProcedimentosMultiSeletor, {
        procedimentos: procs,
        onRemover: () => {},
        naColuna: true,
      }),
    );
    expect(screen.getByRole("list").className).toContain(
      "max-h-[min(14.5rem,30vh)]",
    );
    const remover = screen.getByRole("button", {
      name: "Remover Limpeza de pele",
    });
    expect(remover.className).toMatch(/(^| )min-h-\[32px\]/);
    expect(remover.className).toContain("toque:min-h-[44px]");
  });
});
