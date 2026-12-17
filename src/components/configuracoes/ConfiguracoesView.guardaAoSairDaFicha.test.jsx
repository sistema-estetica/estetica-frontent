import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  createMemoryRouter,
  RouterProvider,
  useBlocker,
  useNavigate,
  useParams,
} from "react-router";
import { ConfiguracoesView } from "./ConfiguracoesView";

// Fichas com botão que marca "sujo", como o AnamneseFichasHome real faz ao editar.
vi.mock("../anamnese", () => ({
  AnamneseFichasHome: ({ onDirtyFichaChange }) => (
    <div>
      painel-fichas
      <button onClick={() => onDirtyFichaChange?.(true)} type="button">
        sujar-ficha
      </button>
    </div>
  ),
  AnamneseConfigPublicaPanel: () => <div>painel-anamnese-publica</div>,
}));
vi.mock("./ConfigHub", () => ({
  ConfigHub: () => <div>hub-de-configuracoes</div>,
}));

/**
 * Réplica mínima da guarda do App (AppRefactored.jsx: irParaSecao navega com
 * state.guarda; useBlocker barra quando há ficha suja). O menu interno só lista o card
 * aberto; para outro card o caminho é a trilha "Configurações". Os dois passam pela guarda.
 */
function TelaComGuarda({ aoBloqueio }) {
  const { secao } = useParams();
  const navigate = useNavigate();
  const [sujo, setSujo] = React.useState(false);
  const bloqueio = useBlocker(
    ({ nextLocation }) => sujo && nextLocation.state?.guarda === true,
  );
  React.useEffect(() => aoBloqueio(bloqueio));
  const irParaSecao = (id) =>
    navigate(`/configuracoes/${id ?? ""}`, { state: { guarda: true } });
  return (
    <ConfiguracoesView
      canSeeAgendaConfig
      canSeeAnamnese
      configSection={secao ?? null}
      irParaSecao={irParaSecao}
      onDirtyFichaChange={setSujo}
    />
  );
}

function montar() {
  const registro = { bloqueio: null };
  const router = createMemoryRouter(
    [{ path: "/configuracoes/:secao?", element: (
          <TelaComGuarda
            aoBloqueio={(b) => {
              registro.bloqueio = b;
            }}
          />
        ), }],
    { initialEntries: ["/configuracoes/fichas"] },
  );
  render(<RouterProvider router={router} />);
  return registro;
}

const itemDoMenuLateral = (texto) =>
  [...screen.getByRole("complementary").querySelectorAll("button")].find((b) =>
    b.textContent.includes(texto),
  );
const voltarAoHub = () =>
  screen
    .getByRole("navigation", { name: "Navegação de configurações" })
    .querySelector("button");

describe("guarda de alteração não salva ao sair da ficha", () => {
  it("o menu lateral lista só o card aberto (Fichas e Acesso Público), nada da Agenda", () => {
    montar();
    expect(
      [...screen.getByRole("complementary").querySelectorAll("button")].map(
        (b) => b.textContent,
      ),
    ).toEqual(["FichasEditor de anamnese", "Acesso PúblicoConfigurações de acesso"]);
  });

  it("Fichas sujas → outro item do card no menu lateral fica bloqueado; sem confirmar, o painel não troca", async () => {
    const registro = montar();
    expect(screen.getByText("painel-fichas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "sujar-ficha" }));

    await act(async () => {
      fireEvent.click(itemDoMenuLateral("Acesso Público"));
    });
    expect(registro.bloqueio.state).toBe("blocked");
    expect(screen.getByText("painel-fichas")).toBeInTheDocument();
    expect(screen.queryByText("painel-anamnese-publica")).toBeNull();

    await act(async () => registro.bloqueio.reset());
    expect(screen.getByText("painel-fichas")).toBeInTheDocument();
  });

  it("confirmar a saída leva ao outro item do card", async () => {
    const registro = montar();
    fireEvent.click(screen.getByRole("button", { name: "sujar-ficha" }));
    await act(async () => {
      fireEvent.click(itemDoMenuLateral("Acesso Público"));
    });
    expect(registro.bloqueio.state).toBe("blocked");
    await act(async () => registro.bloqueio.proceed());
    expect(screen.getByText("painel-anamnese-publica")).toBeInTheDocument();
  });

  it("pelo seletor do celular a troca de item também passa pela guarda", async () => {
    const registro = montar();
    fireEvent.click(screen.getByRole("button", { name: "sujar-ficha" }));
    fireEvent.click(screen.getByRole("button", { expanded: false, name: /Fichas/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: "Acesso Público" }));
    });
    expect(registro.bloqueio.state).toBe("blocked");
    expect(screen.queryByText("painel-anamnese-publica")).toBeNull();
  });

  it("para outro card o caminho é a trilha: Fichas sujas → \"Configurações\" fica bloqueado até confirmar", async () => {
    const registro = montar();
    fireEvent.click(screen.getByRole("button", { name: "sujar-ficha" }));
    await act(async () => {
      fireEvent.click(voltarAoHub());
    });
    expect(registro.bloqueio.state).toBe("blocked");
    expect(screen.getByText("painel-fichas")).toBeInTheDocument();
    expect(screen.queryByText("hub-de-configuracoes")).toBeNull();

    await act(async () => registro.bloqueio.proceed());
    expect(screen.getByText("hub-de-configuracoes")).toBeInTheDocument();
  });

  it("sem alteração, a troca de item e a volta ao hub acontecem direto", async () => {
    montar();
    await act(async () => {
      fireEvent.click(itemDoMenuLateral("Acesso Público"));
    });
    expect(screen.getByText("painel-anamnese-publica")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(voltarAoHub());
    });
    expect(screen.getByText("hub-de-configuracoes")).toBeInTheDocument();
  });
});
