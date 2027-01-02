import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  MODELOS_TERMO,
  corpoModeloParaHtml,
  normalizarEspacosHtml,
} from "./modelosTermo.js";

const sha1 = (texto) => createHash("sha1").update(texto).digest("hex");

// Valores fixos do corpo dos modelos após revisão clínica/jurídica das 3 gralhas.
const ESPERADO = {
  0: { caracteres: 613, sha1: "9a09d743269e83846d6a0b331e639d326d81d516" }, // LGPD
  1: { caracteres: 2516, sha1: "1a50c7a3b62cd025f86ac271c0fe5a98e338ef47" }, // Toxina
  2: { caracteres: 2454, sha1: "2533ea8d88eba626eafbbeaebe395cb966d1f1ee" }, // Preenchimento
  3: { caracteres: 654, sha1: "9a32da78df37238c2aceced376fda6f6837e2a2e" }, // Imagem
};

describe("modelosTermo: corpo dos 4 modelos igual ao original", () => {
  it("LGPD: contagem de caracteres e sha1 do corpo", () => {
    const corpo = MODELOS_TERMO[0].corpo;
    expect(typeof corpo).toBe("string");
    expect(corpo.length).toBe(ESPERADO[0].caracteres);
    expect(sha1(corpo)).toBe(ESPERADO[0].sha1);
  });

  it("Toxina: contagem de caracteres e sha1 do corpo", () => {
    const corpo = MODELOS_TERMO[1].corpo;
    expect(typeof corpo).toBe("string");
    expect(corpo.length).toBe(ESPERADO[1].caracteres);
    expect(sha1(corpo)).toBe(ESPERADO[1].sha1);
  });

  it("Preenchimento: contagem de caracteres e sha1 do corpo", () => {
    const corpo = MODELOS_TERMO[2].corpo;
    expect(typeof corpo).toBe("string");
    expect(corpo.length).toBe(ESPERADO[2].caracteres);
    expect(sha1(corpo)).toBe(ESPERADO[2].sha1);
  });

  it("Imagem: contagem de caracteres e sha1 do corpo", () => {
    const corpo = MODELOS_TERMO[3].corpo;
    expect(typeof corpo).toBe("string");
    expect(corpo.length).toBe(ESPERADO[3].caracteres);
    expect(sha1(corpo)).toBe(ESPERADO[3].sha1);
  });

  it("corrige as 3 gralhas clínicas/jurídicas preservando demais trechos", () => {
    const toxina = MODELOS_TERMO[1].corpo;
    const preenchimento = MODELOS_TERMO[2].corpo;

    expect(toxina).toContain("(que promove o relaxamento dos músculos)");
    expect(toxina).not.toContain("(que remove o relaxamento dos músculos)");
    expect(toxina).toContain("Sensação de fraqueza ao mastigar");
    expect(toxina).not.toContain("Sensação de franqueza ao mastigar");

    expect(preenchimento).toContain(
      "Formação de nódulos e/ou fibrose na região de aplicação;",
    );
    expect(preenchimento).not.toContain("fibrocimento");
    expect(preenchimento).toContain("portador(a) do CPF [CPF DO PACIENTE]");
  });
});

describe("normalizarEspacosHtml", () => {
  it("retorna vazio para nulo ou vazio e troca &nbsp;/NBSP por espaço normal", () => {
    expect(normalizarEspacosHtml(null)).toBe("");
    expect(normalizarEspacosHtml(undefined)).toBe("");
    expect(normalizarEspacosHtml("")).toBe("");
    expect(
      normalizarEspacosHtml("<p>A&nbsp;B&NBSP;C\u00A0D</p>"),
    ).toBe("<p>A B C D</p>");
  });
});

describe("corpoModeloParaHtml", () => {
  it("retorna vazio para entrada vazia ou só espaços", () => {
    expect(corpoModeloParaHtml("")).toBe("");
    expect(corpoModeloParaHtml("   \n\t  ")).toBe("");
    expect(corpoModeloParaHtml(null)).toBe("");
  });

  it("escapa HTML, converte 2+ espaços em separador e evita <br>", () => {
    const html = corpoModeloParaHtml(
      "CABEÇALHO & <TESTE>\n\nItem A     Item B > C\n- Primeiro <1>\n- Segundo & 2",
    );
    expect(html).toBe(
      "<p><strong>CABEÇALHO &amp; &lt;TESTE&gt;</strong></p>" +
        "<p>Item A · Item B &gt; C</p>" +
        "<ul><li>Primeiro &lt;1&gt;</li><li>Segundo &amp; 2</li></ul>",
    );
    expect(html).not.toMatch(/<br\b/i);
  });

  it("aplica <strong> só na 1ª linha não-vazia inteiramente em caixa alta", () => {
    const lgpdHtml = corpoModeloParaHtml(MODELOS_TERMO[0].corpo);
    expect(lgpdHtml.startsWith("<p>Eu, [NOME DO PACIENTE]")).toBe(true);
    expect(lgpdHtml).not.toContain("<strong>");
    expect(lgpdHtml).toContain("<p>1. O que é coletado</p>");
    expect(lgpdHtml).toContain("<p>4. O que posso pedir</p>");

    const toxinaHtml = corpoModeloParaHtml(MODELOS_TERMO[1].corpo);
    expect(
      toxinaHtml.startsWith(
        "<p><strong>TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO — TOXINA BOTULÍNICA</strong></p>",
      ),
    ).toBe(true);
    expect(toxinaHtml).toContain("<ul><li>Equimoses ou hematomas");
    expect(toxinaHtml).toContain(
      "Paciente: [NOME DO PACIENTE] · Data de nascimento: [DATA DE NASCIMENTO DO PACIENTE] · Contato: [TELEFONE DO PACIENTE]",
    );
    expect(toxinaHtml).not.toMatch(/<br\b/i);

    const semLetras = corpoModeloParaHtml("12345\nSEGUNDA LINHA");
    expect(semLetras).toBe("<p>12345</p><p>SEGUNDA LINHA</p>");
  });
});
