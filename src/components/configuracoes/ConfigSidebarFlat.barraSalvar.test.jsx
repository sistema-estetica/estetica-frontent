// Regressão em Configurações: a barra Salvar/Cancelar presa no rodapé cobria os últimos itens do menu lateral.
// O menu reserva espaço embaixo quando a barra está na tela (marcada com data-barra-salvar-fixa).
import { render, screen } from "@testing-library/react";
import { User } from "lucide-react";
import { describe, expect, it } from "vitest";
import { BarraSalvarFixa } from "./BarraSalvarFixa.jsx";
import { ConfigSidebarFlat } from "./ConfigSidebarFlat.jsx";

describe("menu lateral das configurações e a barra de salvar", () => {
  it("a barra fixa leva a marca que o menu lateral procura", () => {
    render(<BarraSalvarFixa testId="barra" portal />);
    expect(screen.getByTestId("barra")).toHaveAttribute("data-barra-salvar-fixa");
  });

  it("o menu lateral reserva espaço embaixo quando a barra está na tela", () => {
    const itens = [{ id: "perfil", label: "Meu Perfil", icon: User }];
    render(<ConfigSidebarFlat items={itens} activeSection="perfil" onSelect={() => {}} />);
    expect(screen.getByRole("complementary").className).toContain(
      "[body:has([data-barra-salvar-fixa])_&]:pb-20",
    );
  });

  it("sem itens (card de um item só) o menu lateral não aparece", () => {
    render(<ConfigSidebarFlat items={[]} activeSection="perfil" onSelect={() => {}} />);
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
