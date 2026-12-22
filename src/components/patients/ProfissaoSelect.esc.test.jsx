import React, { useEffect } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom";
import ProfissaoSelect from "./ProfissaoSelect.jsx";

vi.mock("../../hooks/useProfissoes.js", () => ({
  useProfissoes: () => ({
    profissoes: [{ id: "p1", nome: "Esteticista", categoria: "estetica" }],
    loading: false,
    error: null,
  }),
}));

// Imita a janela do cadastro (PatientCreateView): ouvinte de Esc no document,
// fase de bolha, registrado ANTES de a lista abrir.
function JanelaComEsc({ aoFechar, children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aoFechar]);
  return <div>{children}</div>;
}

afterEach(() => cleanup());

describe("Esc na lista de profissões", () => {
  it("com a lista aberta, fecha só a lista; o segundo Esc fecha a janela", async () => {
    const fecharJanela = vi.fn();
    render(
      <JanelaComEsc aoFechar={fecharJanela}>
        <ProfissaoSelect value={null} onChange={() => {}} variant="modal" />
      </JanelaComEsc>,
    );
    screen.getByRole("button", { name: /Selecione a profissao/i }).click();
    const busca = await screen.findByPlaceholderText("Buscar por nome...");

    fireEvent.keyDown(busca, { key: "Escape" });
    expect(
      screen.queryByPlaceholderText("Buscar por nome..."),
    ).not.toBeInTheDocument();
    expect(fecharJanela).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(fecharJanela).toHaveBeenCalledTimes(1);
  });

  it("com a lista aberta, outras teclas seguem chegando à janela", async () => {
    const outraTecla = vi.fn();
    document.addEventListener("keydown", outraTecla);
    render(<ProfissaoSelect value={null} onChange={() => {}} />);
    screen.getByRole("button", { name: /Selecione a profissao/i }).click();
    const busca = await screen.findByPlaceholderText("Buscar por nome...");
    fireEvent.keyDown(busca, { key: "a" });
    expect(outraTecla).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", outraTecla);
  });
});
