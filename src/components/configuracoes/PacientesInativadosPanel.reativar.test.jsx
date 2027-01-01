import React from "react";
import * as tela from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PacientesInativadosPanel } from "./PacientesInativadosPanel";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";

const duplo = vi.hoisted(() => ({
  podeReativar: true,
  listInativos: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock("../../services/api.js", () => ({
  pacientesApi: {
    listInativos: (...args) => duplo.listInativos(...args),
  },
  getApiErrorDetail: (erro) => erro?.message || "",
}));

vi.mock("../../contexts/useToast.js", () => ({
  useToast: () => ({ success: duplo.success, error: duplo.error }),
}));

vi.mock("../../hooks/usePapel.js", () => ({
  usePapel: () => ({ canReativarPacientes: duplo.podeReativar }),
}));

vi.mock("../hooks/useFusoClinica", () => ({
  useFusoClinica: () => ({ fuso: "America/Sao_Paulo", pronto: true }),
}));

const pagina = {
  content: [
    {
      id: "p-1",
      nomeCompleto: "Maria Oliveira",
      cpf: "12345678909",
      dataInativacao: "2026-11-03T12:00:00Z",
      motivoInativacao: "Mudou de cidade",
      inativadoPorNome: "Dra. Ana Souza",
    },
  ],
  first: true,
  last: true,
  totalPages: 1,
  number: 0,
};

function montar() {
  return tela.render(
    <React.StrictMode>
      <PacientesInativadosPanel />
    </React.StrictMode>,
  );
}

beforeEach(() => {
  duplo.podeReativar = true;
  duplo.listInativos.mockReset().mockResolvedValue(pagina);
  duplo.error.mockReset();
  duplo.success.mockReset();
});

describe("Pacientes inativados: Reativar segue a permissão", () => {
  it("flag falsa deixa Reativar desabilitado", async () => {
    duplo.podeReativar = false;
    montar();
    const botao = await tela.screen.findByRole("button", { name: "Reativar" });
    await tela.waitFor(() => expect(botao).toBeDisabled());
    expect(duplo.listInativos.mock.calls.length).toBeGreaterThan(0);
    expect(duplo.listInativos).toHaveBeenCalledWith({ page: 0, size: 20 });
  });

  it("flag verdadeira deixa Reativar habilitado", async () => {
    montar();
    const botao = await tela.screen.findByRole("button", { name: "Reativar" });
    await tela.waitFor(() => expect(botao).toBeEnabled());
    expect(duplo.listInativos.mock.calls.length).toBeGreaterThan(0);
  });
});

describe("Pacientes inativados: confirmação fora do painel", () => {
  it("abre a confirmação em document.body e fecha com Esc", async () => {
    const { container } = montar();
    const botao = await tela.screen.findByRole("button", { name: "Reativar" });
    await tela.waitFor(() => expect(botao).toBeEnabled());
    tela.fireEvent.click(botao);

    const dialogo = await tela.screen.findByRole("dialog", { name: "Reativar paciente?" });
    expect(container.contains(dialogo)).toBe(false);
    expect(document.body.contains(dialogo)).toBe(true);

    tela.fireEvent.keyDown(window, { key: "Escape" });
    await tela.waitFor(() => expect(tela.screen.queryByRole("dialog")).toBeNull());
  });
});

function mockMatchMedia(matches) {
  const original = window.matchMedia;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn((query) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  return () => {
    if (original === undefined) {
      delete window.matchMedia;
    } else {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: original,
      });
    }
  };
}

describe("Pacientes inativados: responsividade cards vs tabela e guarda useMediaQuery", () => {
  let restoreMatchMedia = null;

  afterEach(() => {
    if (restoreMatchMedia) {
      restoreMatchMedia();
      restoreMatchMedia = null;
    }
  });

  it("abaixo de 1280px renderiza cards sem tabela e exibe todos os campos e botão único", async () => {
    restoreMatchMedia = mockMatchMedia(false);
    const { container } = montar();
    await tela.screen.findByText("Maria Oliveira");
    expect(tela.screen.queryByRole("table")).toBeNull();
    expect(tela.screen.getAllByRole("button", { name: "Reativar" })).toHaveLength(1);
    expect(container.textContent).toContain("Mudou de cidade");
    expect(container.textContent).toContain("Dra. Ana Souza");
    expect(container.textContent).toContain("03/11/2026");
    expect(container.textContent).not.toContain("12345678909");
  });

  it("a partir de 1280px renderiza tabela e não duplica o botão Reativar", async () => {
    restoreMatchMedia = mockMatchMedia(true);
    const { container } = montar();
    await tela.screen.findByText("Maria Oliveira");
    expect(tela.screen.getByRole("table")).toBeTruthy();
    expect(tela.screen.getAllByRole("button", { name: "Reativar" })).toHaveLength(1);
    expect(container.textContent).toContain("Mudou de cidade");
    expect(container.textContent).toContain("Dra. Ana Souza");
    expect(container.textContent).toContain("03/11/2026");
    expect(container.textContent).not.toContain("12345678909");
  });

  it("useMediaQuery retorna false sem lançar erro quando window.matchMedia não existe", () => {
    const original = window.matchMedia;
    delete window.matchMedia;
    try {
      function Probe() {
        const matches = useMediaQuery("(min-width: 1280px)");
        return <span data-testid="mq-result">{String(matches)}</span>;
      }
      tela.render(<Probe />);
      expect(tela.screen.getByTestId("mq-result").textContent).toBe("false");
    } finally {
      if (original !== undefined) {
        Object.defineProperty(window, "matchMedia", {
          configurable: true,
          writable: true,
          value: original,
        });
      }
    }
  });
});
