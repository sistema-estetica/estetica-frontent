import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { vi } from "vitest";
import { AlertasClinicosPanel } from "./AlertasClinicosPanel.jsx";

const AVISO = /Não foi possível carregar os alertas clínicos/;
const NAO_E_SEM_ALERGIA = /não quer dizer que o paciente não tem alergia/i;

// card "Erro ao carregar mostra o paciente como sem alergia"
describe.each(["sidebar", "hub"])("alertas com falha na carga (%s)", (variant) => {
  it("avisa a falha e nao afirma que nao ha anamnese", () => {
    render(
      <AlertasClinicosPanel
        variant={variant}
        erro
        onTentarNovamente={() => {}}
        onSolicitarAnamnese={() => {}}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(AVISO);
    expect(screen.getByRole("alert")).toHaveTextContent(NAO_E_SEM_ALERGIA);
    expect(screen.queryByText(/Nenhuma anamnese/)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Solicitar anamnese" }),
    ).toBeNull();
  });

  it("Tentar de novo chama a rebusca", async () => {
    const tentar = vi.fn();
    render(
      <AlertasClinicosPanel variant={variant} erro onTentarNovamente={tentar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it("enquanto carrega mostra a carga, nao o aviso", () => {
    render(<AlertasClinicosPanel variant={variant} erro isLoading />);
    expect(screen.getByText("Carregando alertas…")).toBeInTheDocument();
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it("sem falha continua como antes: sem anamnese pede a anamnese", () => {
    render(
      <AlertasClinicosPanel variant={variant} onSolicitarAnamnese={() => {}} />,
    );
    expect(screen.getByText(/Nenhuma anamnese/)).toBeInTheDocument();
    expect(screen.queryByText(AVISO)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Solicitar anamnese" }),
    ).toBeInTheDocument();
  });
});
