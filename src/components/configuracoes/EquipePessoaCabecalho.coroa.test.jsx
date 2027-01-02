// Coroa do Dono na ficha (V2): fica dentro do avatar (ficha-avatar), nao dentro do nome (ficha-nome).
import { StrictMode } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import EquipePessoaCabecalho from "./EquipePessoaCabecalho";

const montar = (dono, isSelf = false, pessoa = {}) =>
  render(
    <StrictMode>
      <EquipePessoaCabecalho
        pessoa={{
          id: "p1",
          ativo: true,
          perfilAcessoId: "1",
          roleName: "Esteticista",
          ...pessoa,
        }}
        nome="Bruno Silva"
        first="Bruno"
        owner={dono}
        perfil={null}
        isSelf={isSelf}
        fuso="America/Sao_Paulo"
        hideBreadcrumb
        onBack={vi.fn()}
        entrada={() => ""}
        verComoBtn={() => null}
        tab="visao"
        irParaAba={vi.fn()}
        today={[]}
        upcoming={[]}
        monthDone={0}
      />
    </StrictMode>,
  );

describe("EquipePessoaCabecalho: coroa do Dono", () => {
  it("Dono: coroa dentro do avatar e fora do nome (h2)", () => {
    montar(true);
    const coroa = screen.getAllByTestId("ficha-coroa");
    expect(coroa).toHaveLength(1);
    expect(
      within(screen.getByTestId("ficha-avatar")).getByTestId("ficha-coroa"),
    ).toBe(coroa[0]);
    const nome = screen.getByRole("heading", { level: 2, name: "Bruno Silva" });
    expect(nome).toBe(screen.getByTestId("ficha-nome"));
    expect(within(nome).queryByTestId("ficha-coroa")).toBeNull();
  });
  it("nao Dono: sem coroa", () => {
    montar(false);
    expect(screen.queryByTestId("ficha-coroa")).toBeNull();
  });
});

describe("EquipePessoaCabecalho: alterar senha", () => {
  it("só aparece na própria ficha", () => {
    const { unmount } = montar(false);
    expect(screen.queryByRole("button", { name: "Alterar senha" })).toBeNull();
    unmount();
    montar(false, true);
    expect(screen.getByRole("button", { name: "Alterar senha" })).toBeVisible();
  });
});

describe("EquipePessoaCabecalho: telefone e data de entrada", () => {
  it.each([
    ["11900000099", "(11) 90000-0099"],
    ["5511900000099", "(11) 90000-0099"],
    ["+55 11 3000-0099", "(11) 3000-0099"],
    ["+351 912 345 678", "+351 912 345 678"],
    ["123", "123"],
  ])("telefone %s aparece como %s", (telefone, naTela) => {
    montar(false, false, { telefone });
    expect(screen.getByText(naTela)).toBeInTheDocument();
  });

  it("usa a data do vínculo; sem data, a frase não aparece", () => {
    const { unmount } = montar(false, true, {
      entrouNaEquipeEm: "2026-12-10T12:00:00Z",
    });
    expect(screen.getByText(/^Na equipe desde .*2026/)).toBeInTheDocument();
    unmount();
    montar(false, true);
    expect(screen.queryByText(/Na equipe desde/)).toBeNull();
  });
});
