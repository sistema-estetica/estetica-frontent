// Quem entrou na conta e ainda não está numa clínica sempre tem como sair ou tentar de novo.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ criar: vi.fn(), toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../lib/supabaseClient.js", () => ({
  supabase: { auth: { getSession: vi.fn(async () => ({ data: {} })) } },
}));
vi.mock("../../services/api", () => ({
  authHeadersForFetch: vi.fn(async () => ({})),
  organizacaoApi: { criar: (...a) => h.criar(...a) },
  getApiErrorToastMessage: (_e, reserva) => reserva,
}));
vi.mock("../../contexts/useToast.js", () => ({ useToast: () => h.toast }));
vi.mock("../hooks/useUfs.js", () => ({
  useUfs: () => ({ ufs: [], status: "success", recarregar: vi.fn() }),
}));

import { CadastrarClinica } from "./CadastrarClinica";
import { CompletarPerfil } from "./CompletarPerfil";
import { SelecionarClinica } from "./SelecionarClinica";

const botao = (name) => screen.findByRole("button", { name });
const resposta = (corpo, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => corpo });

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe("SelecionarClinica", () => {
  it("falha: Tentar de novo relê e mostra as clínicas; Sair sai", async () => {
    fetch.mockResolvedValueOnce(resposta({}, false)).mockResolvedValueOnce(
      resposta([{ id: "1", nome: "Aurora" }, { id: "2", nome: "Boreal" }]),
    );
    const sair = vi.fn();
    render(<SelecionarClinica setOrgId={vi.fn()} onSair={sair} />);
    fireEvent.click(await botao("Tentar de novo"));
    expect(await screen.findByText("Aurora")).toBeInTheDocument();
    fireEvent.click(await botao("Sair"));
    expect(sair).toHaveBeenCalledTimes(1);
  });

  it("sem vínculo nenhum também dá para sair", async () => {
    fetch.mockResolvedValue(resposta([]));
    const sair = vi.fn();
    render(<SelecionarClinica setOrgId={vi.fn()} onSair={sair} />);
    await screen.findByText(/Nenhuma clínica vinculada/);
    fireEvent.click(await botao("Sair"));
    expect(sair).toHaveBeenCalledTimes(1);
  });
});

describe("CompletarPerfil", () => {
  it("falha ao verificar: Tentar de novo segue adiante quando o nome já existe", async () => {
    fetch.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce(resposta({ nomeCompleto: "Ana" }));
    const seguir = vi.fn();
    render(<CompletarPerfil email="a@b.test" onComplete={seguir} onSair={vi.fn()} />);
    fireEvent.click(await botao("Tentar de novo"));
    await waitFor(() => expect(seguir).toHaveBeenCalledTimes(1));
  });

  it("tem Sair", async () => {
    fetch.mockResolvedValue(resposta({}, false));
    const sair = vi.fn();
    render(<CompletarPerfil email="a@b.test" onSair={sair} />);
    fireEvent.click(await botao("Sair"));
    expect(sair).toHaveBeenCalledTimes(1);
  });
});

describe("CadastrarClinica", () => {
  it("criada sem id na resposta: relê as clínicas em vez de deixar cadastrar de novo", async () => {
    h.criar.mockResolvedValue({});
    const rever = vi.fn();
    const concluir = vi.fn();
    render(<CadastrarClinica onComplete={concluir} onVerificarDeNovo={rever} onSair={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Razão social/), { target: { value: "Aurora Ltda" } });
    fireEvent.change(screen.getByLabelText(/Nome fantasia/), { target: { value: "Aurora" } });
    fireEvent.change(screen.getByLabelText(/CNPJ/), { target: { value: "11222333000181" } });
    fireEvent.click(await botao("Continuar"));
    await waitFor(() => expect(rever).toHaveBeenCalledTimes(1));
    expect(concluir).not.toHaveBeenCalled();
    expect(h.toast.error).not.toHaveBeenCalled();
  });

  it("convidado: verificar de novo e Sair", async () => {
    const rever = vi.fn();
    const sair = vi.fn();
    render(<CadastrarClinica onVerificarDeNovo={rever} onSair={sair} />);
    fireEvent.click(await botao(/verificar de novo/));
    fireEvent.click(await botao("Sair"));
    expect(rever).toHaveBeenCalledTimes(1);
    expect(sair).toHaveBeenCalledTimes(1);
  });
});
