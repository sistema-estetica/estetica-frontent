import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppRoot from "./AppRoot.jsx";

// Links do paciente não têm login: abrem sem a espera do servidor e sem montar o sistema interno.
const h = vi.hoisted(() => ({ interno: vi.fn() }));

vi.mock("./SistemaInterno.jsx", () => ({
  default: () => {
    h.interno();
    return <div>sistema interno</div>;
  },
}));
vi.mock("./agenda/ConfirmacaoPublicaPage.jsx", () => ({
  ConfirmacaoPublicaPage: () => <div>confirmação</div>,
}));
vi.mock("../pages/AnamnesePublica/AnamnesePage.jsx", () => ({
  AnamnesePage: () => <div>anamnese</div>,
}));
vi.mock("../pages/PublicSignature/PublicSignatureFlow.jsx", () => ({
  PublicSignatureFlow: () => <div>assinatura</div>,
}));
vi.mock("../pages/OrientacoesPublicas/OrientacoesPublicasPage.jsx", () => ({
  get OrientacoesPublicasPage() {
    throw new TypeError("Failed to fetch dynamically imported module");
  },
}));

const irPara = (caminho) => window.history.replaceState(null, "", caminho);

describe("AppRoot · links do paciente", () => {
  afterEach(() => {
    h.interno.mockClear();
    irPara("/");
  });

  it.each([
    ["/c/token", "confirmação"],
    ["/anamnese/clinica", "anamnese"],
    ["/assinar/123", "assinatura"],
  ])("%s abre direto, sem o sistema interno", async (caminho, texto) => {
    irPara(caminho);
    render(<AppRoot />);
    expect(await screen.findByText(texto)).toBeInTheDocument();
    expect(h.interno).not.toHaveBeenCalled();
  });

  it("internet cai ao baixar a página: aviso simples com Tentar novamente", async () => {
    irPara("/orientacoes/token");
    render(<AppRoot />);
    expect(await screen.findByRole("button", { name: "Tentar novamente" })).toBeInTheDocument();
    expect(screen.queryByText(/dynamically imported/)).toBeNull();
  });

  it("endereço do sistema continua no sistema interno", async () => {
    irPara("/configuracoes");
    render(<AppRoot />);
    expect(await screen.findByText("sistema interno")).toBeInTheDocument();
  });
});
