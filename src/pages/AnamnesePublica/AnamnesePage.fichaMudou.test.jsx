import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom";
import { AnamnesePage } from "./AnamnesePage.jsx";
import { desenharTraco, prepararQuadro } from "./quadroDeTeste.js";

vi.mock("../../config/apiEnv", () => ({ resolveApiUrl: (p) => p }));

const FICHA_MUDOU = "A clínica atualizou esta ficha. Recarregue a página para ler a versão atual antes de assinar.";
const resp = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const ficha = (marca, perguntas) => ({
  status: "SOLICITADA",
  pacienteNome: "Ana",
  preenchimentoId: "p1",
  hydrationToken: marca,
  modelo: { nome: "Ficha", anamneseId: "a1", categorias: [{ id: 1, nome: "Geral", perguntas }] },
});
const texto = (perguntaId, t) => ({ perguntaId, texto: t, tipo: "texto", obrigatorio: false });
const escolha = (opcoes) => ({ perguntaId: 20, texto: "Pele", tipo: "escolha_unica", obrigatorio: true, opcoes });

let consultas;
let envios;
function servidor(fichas, respostas) {
  consultas = 0;
  envios = [];
  fetch.mockImplementation(async (url, opc) => {
    const corpo = JSON.parse(opc.body);
    if (String(url).includes("/lookup")) {
      if (!corpo.codigo) return resp({ status: "CODIGO_NECESSARIO" });
      consultas += 1;
      return resp(fichas[Math.min(consultas, fichas.length) - 1]);
    }
    envios.push(corpo);
    return respostas[envios.length - 1];
  });
}
async function abrir() {
  render(<AnamnesePage />);
  await userEvent.type(screen.getByLabelText("CPF do Paciente"), "52998224725");
  await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await userEvent.type(await screen.findByLabelText("Código"), "123456");
  await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await screen.findByRole("button", { name: /Continuar para assinatura/ });
}
async function assinar() {
  await userEvent.click(screen.getByRole("button", { name: /Continuar para assinatura/ }));
  await userEvent.click(await screen.findByRole("checkbox"));
  desenharTraco();
}
const botaoEnviar = () => screen.getByRole("button", { name: "Confirmar e Enviar Anamnese" });

describe("AnamnesePage: a clínica editou a ficha com o paciente respondendo", () => {
  beforeEach(() => {
    prepararQuadro();
    vi.stubGlobal("fetch", vi.fn());
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    window.history.pushState({}, "", "/anamnese?clinic=sol");
    window.sessionStorage.clear();
  });

  it.each([
    ["a ficha", FICHA_MUDOU],
    ["a declaração", "O texto do termo mudou. Recarregue a página para ler a versão atual."],
  ])("mudou %s: mostra a versão nova sem pedir CPF e código, guarda o digitado e exige assinar de novo", async (_, aviso) => {
    servidor(
      [ficha("m1", [texto(10, "Queixa")]), ficha("m2", [texto(10, "Queixa principal")])],
      [resp({ title: "Conflict", status: 409, detail: aviso }, 409), resp({})],
    );
    await abrir();
    await userEvent.type(screen.getByRole("textbox"), "manchas");
    await assinar();
    await userEvent.click(botaoEnviar());

    expect(await screen.findByText("Queixa principal", { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/A clínica atualizou esta ficha/)).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("manchas");

    await userEvent.click(screen.getByRole("button", { name: /Continuar para assinatura/ }));
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
    await userEvent.click(screen.getByRole("checkbox"));
    desenharTraco();
    await userEvent.click(botaoEnviar());
    expect(await screen.findByText("Enviado com sucesso!")).toBeInTheDocument();
    expect(envios.map((e) => e.hydrationToken)).toEqual(["m1", "m2"]);
  });

  it("alternativa que a clínica retirou não segue marcada escondida", async () => {
    servidor(
      [
        ficha("m1", [escolha([{ opcaoId: "o1", texto: "Seca" }, { opcaoId: "o2", texto: "Oleosa" }])]),
        ficha("m2", [escolha([{ opcaoId: "o2", texto: "Oleosa" }])]),
      ],
      [resp({ title: "Conflict", status: 409, detail: FICHA_MUDOU }, 409)],
    );
    await abrir();
    await userEvent.click(screen.getByText("Seca"));
    await assinar();
    await userEvent.click(botaoEnviar());
    await waitFor(() => expect(screen.queryByText("Seca")).not.toBeInTheDocument());
    await userEvent.click(await screen.findByRole("button", { name: /Continuar para assinatura/ }));
    expect(screen.getByText(/responda a todas as perguntas obrigatórias/)).toBeInTheDocument();
  });

  it("toque duplo em enviar manda um pedido só", async () => {
    servidor([ficha("m1", [texto(10, "Queixa")])], [resp({}), resp({ message: "x" }, 409)]);
    await abrir();
    await assinar();
    await userEvent.dblClick(botaoEnviar());
    expect(await screen.findByText("Enviado com sucesso!")).toBeInTheDocument();
    expect(envios).toHaveLength(1);
  });
});
