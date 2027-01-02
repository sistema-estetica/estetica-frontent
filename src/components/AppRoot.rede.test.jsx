import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AppRoot from "./AppRoot.jsx";

const m = vi.hoisted(() => ({ aviso: vi.fn(), ordem: [], cair: false }));

vi.mock("./App.jsx", async () => {
  const { useEffect } = await import("react");
  return {
    default: function AppDeTeste() {
      useEffect(() => {
        m.ordem.push("efeito-app");
      }, []);
      if (m.cair) throw new Error("queda");
      m.ordem.push("app");
      return <div data-testid="app">app</div>;
    },
  };
});
vi.mock("./system/BackendGate.jsx", () => ({
  BackendGate: ({ children }) => <div data-testid="gate">{children}</div>,
}));
vi.mock("../contexts/OrgContext.jsx", () => ({
  OrgProvider: ({ children }) => <div data-testid="org">{children}</div>,
}));
vi.mock("../config/apiEnv.js", () => {
  return { warnDevApiBaseIfMisconfigured: (...a) => m.aviso(...a) };
});

describe("AppRoot (rede)", () => {
  it("aninha portao do backend, depois organizacao, depois o aplicativo", async () => {
    render(<AppRoot />);
    const gate = await screen.findByTestId("gate");
    const org = screen.getByTestId("org");
    const app = screen.getByTestId("app");
    expect(gate.contains(org)).toBe(true);
    expect(org.contains(app)).toBe(true);
  });

  it("avisa da base da API uma vez por montagem, sem argumentos, e nao desenha nada por isso", async () => {
    m.aviso.mockClear();
    const { container } = render(<AppRoot />);
    await screen.findByTestId("app");
    expect(m.aviso).toHaveBeenCalledTimes(1);
    expect(m.aviso).toHaveBeenCalledWith();
    expect(container.textContent).toBe("app");
  });

  it("em StrictMode o aviso roda duas vezes (efeito duplicado)", async () => {
    m.aviso.mockClear();
    render(
      <StrictMode>
        <AppRoot />
      </StrictMode>,
    );
    await screen.findByTestId("app");
    expect(m.aviso).toHaveBeenCalledTimes(2);
  });

  it("quando o aplicativo cai, o limite mostra o erro e o portao some", async () => {
    m.cair = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AppRoot />);
    expect(
      await screen.findByRole("heading", { name: "O app encontrou um erro" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("gate")).toBeNull();
    m.cair = false;
  });

  it("o aviso da base da API roda antes dos efeitos do aplicativo (vem antes dele na arvore)", async () => {
    m.aviso.mockClear();
    m.ordem.length = 0;
    m.aviso.mockImplementation(() => m.ordem.push("aviso"));
    render(<AppRoot />);
    await screen.findByTestId("app");
    expect(m.ordem).toEqual(["app", "aviso", "efeito-app"]);
    m.aviso.mockReset();
  });
});
