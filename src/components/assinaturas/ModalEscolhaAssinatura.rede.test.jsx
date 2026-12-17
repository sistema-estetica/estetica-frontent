import React from "react";
import { createHash } from "node:crypto";
import process from "node:process";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ModalEscolhaAssinatura } from "./ModalEscolhaAssinatura.jsx";

const CB = [
  "onClose",
  "onSelectTablet",
  "onSelectQrCode",
  "onSelectLink",
  "onAbrirConfiguracoes",
];
const CALLBACKS = () => Object.fromEntries(CB.map((n) => [n, vi.fn()]));

// O modal sai em document.body (portal): o "container" dos testes passa a ser o fundo do modal.
function desenhar(props) {
  const r = render(
    <React.StrictMode>
      <ModalEscolhaAssinatura {...props} />
    </React.StrictMode>,
  );
  const fundo = [...document.body.children].find((el) => el !== r.container && el.classList.contains("fixed"));
  const container = {
    childNodes: fundo ? [fundo] : [],
    innerHTML: fundo ? fundo.outerHTML : "",
    querySelectorAll: (seletor) => (fundo ? fundo.querySelectorAll(seletor) : []),
  };
  return { ...r, container };
}

// Impressao digital do DOM: tags, atributos e texto; a ordem das classes nao conta.
function normalizar(no) {
  if (no.nodeType === 3) return no.textContent;
  const attrs = [...no.attributes]
    .map((a) =>
      a.name === "class"
        ? `class=${a.value.split(/\s+/).filter(Boolean).sort().join(" ")}`
        : `${a.name}=${a.value}`,
    )
    .sort()
    .join(";");
  return `<${no.tagName.toLowerCase()} ${attrs}>${[...no.childNodes].map(normalizar).join("")}</>`;
}
function digital(container) {
  return createHash("sha1")
    .update([...container.childNodes].map(normalizar).join(""))
    .digest("hex")
    .slice(0, 12);
}

const TODOS = { tablet: true, qrCode: true, link: true };
const NENHUM = { tablet: false, qrCode: false, link: false };

const CENARIOS = {
  fechado: () => ({ open: false, ...CALLBACKS() }),
  fechadoSemProps: () => ({}),
  padrao: () => ({ open: true, ...CALLBACKS() }),
  todos: () => ({ open: true, opcoes: TODOS, ...CALLBACKS() }),
  soTablet: () => ({
    open: true,
    opcoes: { tablet: true, qrCode: false, link: false },
    ...CALLBACKS(),
  }),
  soQr: () => ({
    open: true,
    opcoes: { tablet: false, qrCode: true, link: false },
    ...CALLBACKS(),
  }),
  soLink: () => ({
    open: true,
    opcoes: { tablet: false, qrCode: false, link: true },
    ...CALLBACKS(),
  }),
  tabletELink: () => ({
    open: true,
    opcoes: { tablet: true, qrCode: false, link: true },
    ...CALLBACKS(),
  }),
  nenhumComConfig: () => ({ open: true, opcoes: NENHUM, ...CALLBACKS() }),
  nenhumSemConfig: () => ({
    open: true,
    opcoes: NENHUM,
    ...CALLBACKS(),
    onAbrirConfiguracoes: undefined,
  }),
  nenhumConfigNaoFuncao: () => ({
    open: true,
    opcoes: NENHUM,
    ...CALLBACKS(),
    onAbrirConfiguracoes: "x",
  }),
  tudoAtivoComConfig: () => ({
    open: true,
    opcoes: TODOS,
    ...CALLBACKS(),
  }),
};

const ESPERADO = {
  fechado: "da39a3ee5e6b",
  fechadoSemProps: "da39a3ee5e6b",
  padrao: "0ee75a984ba6",
  todos: "0ee75a984ba6",
  soTablet: "81b68ee5ffba",
  soQr: "4ad51ae49a69",
  soLink: "7e5520bd53e6",
  tabletELink: "92c4bf4ac58a",
  nenhumComConfig: "b8a88f941555",
  nenhumSemConfig: "249cab3f67f1",
  nenhumConfigNaoFuncao: "249cab3f67f1",
  tudoAtivoComConfig: "0ee75a984ba6",
  botoes: "[0,81,84,86]",
  cliques:
    '["0:onClosex1","1:onSelectTabletx1","2:onSelectQrCodex1","3:onSelectLinkx1"]',
};

describe("rede - ModalEscolhaAssinatura: DOM por cenario", () => {
  Object.entries(CENARIOS).forEach(([nome, montar]) => {
    it(nome, () => {
      const { container } = desenhar(montar());
      const d = digital(container);
      if (process.env.RECORD) console.log(`REC ${nome} ${d}`);
      else expect(d).toBe(ESPERADO[nome]);
    });
  });
});

describe("rede - ModalEscolhaAssinatura: texto, aria e callbacks", () => {
  it("fechado nao desenha nada", () => {
    expect(desenhar(CENARIOS.fechado()).container.innerHTML).toBe("");
    expect(desenhar(CENARIOS.fechadoSemProps()).container.innerHTML).toBe("");
  });

  it("titulo, subtitulo e tres metodos por padrao", () => {
    const { container } = desenhar(CENARIOS.padrao());
    expect(screen.getByText("Como o paciente vai assinar?")).toBeTruthy();
    expect(screen.getByText("Escolha o método mais adequado")).toBeTruthy();
    expect(screen.getByText("Neste Dispositivo")).toBeTruthy();
    expect(screen.getByText("QR Code (Celular do Paciente)")).toBeTruthy();
    expect(screen.getByText("Link via WhatsApp / SMS")).toBeTruthy();
    expect(screen.queryByText(/Nenhum método de assinatura ativo/)).toBeNull();
    if (process.env.RECORD)
      console.log(
        `REC botoes ${JSON.stringify([...container.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") || b.textContent.length))}`,
      );
    else
      expect(
        JSON.stringify(
          [...container.querySelectorAll("button")].map(
            (b) => b.getAttribute("aria-label") || b.textContent.length,
          ),
        ),
      ).toBe(ESPERADO.botoes);
  });

  it("cada metodo chama so o seu callback", () => {
    const props = CENARIOS.todos();
    const { container } = desenhar(props);
    const saida = [...container.querySelectorAll("button")].map((b, i) => {
      CB.forEach((n) => props[n].mockClear());
      fireEvent.click(b);
      return `${i}:${CB.filter((n) => props[n].mock.calls.length > 0)
        .map((n) => `${n}x${props[n].mock.calls.length}`)
        .join(",")}`;
    });
    if (process.env.RECORD) console.log(`REC cliques ${JSON.stringify(saida)}`);
    else expect(JSON.stringify(saida)).toBe(ESPERADO.cliques);
  });

  it("sem callbacks nenhum clique estoura", () => {
    const { container } = desenhar({ open: true });
    expect(() =>
      container.querySelectorAll("button").forEach((b) => fireEvent.click(b)),
    ).not.toThrow();
  });

  it("so os metodos ativos aparecem", () => {
    desenhar(CENARIOS.tabletELink());
    expect(screen.getByText("Neste Dispositivo")).toBeTruthy();
    expect(screen.queryByText("QR Code (Celular do Paciente)")).toBeNull();
    expect(screen.getByText("Link via WhatsApp / SMS")).toBeTruthy();
  });

  it("nenhum ativo: aviso e atalho para configuracoes", () => {
    const props = CENARIOS.nenhumComConfig();
    desenhar(props);
    expect(
      screen.getByText("Nenhum método de assinatura ativo para esta clínica"),
    ).toBeTruthy();
    expect(screen.queryByText("Neste Dispositivo")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /métodos de assinatura/i }),
    );
    expect(props.onAbrirConfiguracoes).toHaveBeenCalledTimes(1);
  });

  it("nenhum ativo sem callback de configuracoes: sem atalho", () => {
    desenhar(CENARIOS.nenhumSemConfig());
    expect(screen.getByText(/Nenhum método de assinatura ativo/)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /métodos de assinatura/i }),
    ).toBeNull();
  });
});
