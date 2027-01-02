import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AguardandoPacienteModal } from "./AguardandoPacienteModal.jsx";

vi.mock("../../config/apiEnv", () => ({
  resolveApiUrl: (path) => path,
}));

vi.mock("../../services/api", () => ({
  authHeadersForFetch: vi.fn().mockResolvedValue({}),
}));

const payload = {
  termoAssinaturaId: "termo-abc",
  telefonePaciente: "11999998888",
};

function montar(escolha) {
  render(
    <AguardandoPacienteModal
      open
      onClose={vi.fn()}
      escolha={escolha}
      sessaoExternaPayload={payload}
      onAssinaturaConcluida={vi.fn()}
      onCancelar={vi.fn()}
    />,
  );
}

describe("rede · aguardando o paciente", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("fechado não desenha o título", () => {
    render(
      <AguardandoPacienteModal
        open={false}
        onClose={vi.fn()}
        escolha={{
          metodoCodigo: "DISPOSITIVO_PROPRIO_REMOTO",
          canalCodigo: "WHATSAPP",
        }}
        sessaoExternaPayload={payload}
        onAssinaturaConcluida={vi.fn()}
      />,
    );
    expect(screen.queryByText("Aguardando Paciente")).toBeNull();
  });

  it("resposta que não é ok mostra a falha ao gerar a sessão", async () => {
    fetch.mockResolvedValue({ ok: false, json: async () => ({}) });
    montar({
      metodoCodigo: "DISPOSITIVO_PROPRIO_REMOTO",
      canalCodigo: "WHATSAPP",
    });
    expect(await screen.findByText("Falha ao gerar sessão")).toBeTruthy();
    const chamadas = fetch.mock.calls.filter(([url]) =>
      String(url).includes("/api/v1/assinaturas/externa/gerar"),
    );
    expect(chamadas.length).toBe(1);
    expect(chamadas[0][1].method).toBe("POST");
  });

  it("no WhatsApp mostra o código de verificação", async () => {
    fetch.mockImplementation(async (url) => {
      if (String(url).includes("/status")) {
        return { ok: true, json: async () => ({ status: "PENDENTE" }) };
      }
      return {
        ok: true,
        json: async () => ({
          sessaoId: "sess-1",
          urlPublica: "https://procedi.app/assinar/sess-1",
          otpCode: "4821",
        }),
      };
    });
    montar({
      metodoCodigo: "DISPOSITIVO_PROPRIO_REMOTO",
      canalCodigo: "WHATSAPP",
    });
    expect(await screen.findByText("Link gerado com sucesso!")).toBeTruthy();
    expect(screen.getByText(/Código de verificação:/)).toBeTruthy();
    expect(screen.getByText("4821")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Enviar via WhatsApp/i }),
    ).toBeTruthy();
    expect(screen.queryByTestId("codigo-qr-termo")).toBeNull();
  });

  function respostaDoGerar(corpo) {
    fetch.mockImplementation(async (url) => {
      if (String(url).includes("/status")) {
        return { ok: true, json: async () => ({ status: "PENDENTE" }) };
      }
      return { ok: true, json: async () => corpo };
    });
  }

  const escolhaQr = { metodoCodigo: "DISPOSITIVO_PROPRIO_LOCAL", canalCodigo: null };

  it("no QR Code mostra o código de verificação abaixo do QR, uma vez só", async () => {
    respostaDoGerar({
      sessaoId: "sess-qr",
      urlPublica: "https://procedi.app/assinar/sess-qr",
      otpCode: "048213",
    });
    montar(escolhaQr);
    const codigo = await screen.findByTestId("codigo-qr-termo");
    expect(codigo.textContent).toBe("048213");
    expect(screen.getAllByText("048213").length).toBe(1);
    expect(screen.getByText("Código de verificação")).toBeTruthy();
    expect(
      screen.getByText(
        "O paciente digita este código no celular, depois de ler o QR Code.",
      ),
    ).toBeTruthy();
    expect(document.querySelector("svg")).toBeTruthy();
    expect(screen.queryByText("Link gerado com sucesso!")).toBeNull();
  });

  it("no QR Code sem código do servidor não desenha o bloco do código", async () => {
    respostaDoGerar({
      sessaoId: "sess-qr",
      urlPublica: "https://procedi.app/assinar/sess-qr",
    });
    montar(escolhaQr);
    expect(await screen.findByText("Aguardando Paciente")).toBeTruthy();
    expect(screen.queryByTestId("codigo-qr-termo")).toBeNull();
    expect(screen.queryByText("Código de verificação")).toBeNull();
  });

  it("no QR Code o pedido vai sem canal e sem telefone", async () => {
    respostaDoGerar({
      sessaoId: "sess-qr",
      urlPublica: "https://procedi.app/assinar/sess-qr",
      otpCode: "048213",
    });
    montar(escolhaQr);
    await screen.findByTestId("codigo-qr-termo");
    const gerar = fetch.mock.calls.find(([url]) =>
      String(url).includes("/api/v1/assinaturas/externa/gerar"),
    );
    expect(JSON.parse(gerar[1].body)).toEqual({
      termoAssinaturaId: "termo-abc",
      metodoCodigo: "DISPOSITIVO_PROPRIO_LOCAL",
      canalCodigo: null,
      telefonePaciente: null,
    });
  });
});
