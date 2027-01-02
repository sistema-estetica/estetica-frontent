// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import { desenharTermo } from './termoPdf.js';
import { htmlParaBlocos, htmlParaParagrafos, sanitizarTextoPdf } from './pdfLeiaute.js';

/** jsPDF real, anotando em que página e com que peso cada texto saiu. */
function gerar(pedido) {
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
  const textos = [];
  const original = doc.text.bind(doc);
  doc.text = (valor, ...resto) => {
    textos.push({
      valor,
      y: resto[1],
      pagina: doc.getCurrentPageInfo().pageNumber,
      peso: doc.getFont().fontStyle,
      tamanho: doc.getFontSize(),
    });
    return original(valor, ...resto);
  };
  desenharTermo(doc, {
    tituloMiolo: 'Termo',
    tituloOriginal: 'Termo',
    nomePaciente: 'Ana',
    nomeProfissional: 'Bia',
    situacao: 'Assinado',
    dataHora: '01/12/2026, 11:30',
    ipAddress: '1.1.1.1',
    conteudoHash: 'a'.repeat(64),
    ...pedido,
  });
  return { textos, paginas: doc.getNumberOfPages() };
}

const AUDITORIA = 'REGISTRO DE INTEGRIDADE E AUDITORIA';
const pagina = (textos, valor) => textos.find((t) => t.valor === valor)?.pagina;

describe('registro de integridade no PDF do termo', () => {
  it('fica na mesma página das assinaturas, seja qual for o tamanho do termo', () => {
    for (let n = 1; n <= 90; n += 1) {
      const { textos, paginas } = gerar({
        paragrafos: Array.from({ length: n }, (_v, i) => `Cláusula ${i + 1}.`),
      });
      expect(pagina(textos, AUDITORIA), `${n} parágrafos`).toBe(paginas);
      expect(pagina(textos, 'PACIENTE'), `${n} parágrafos`).toBe(1);
      const assinatura = textos.filter((t) => t.valor === 'Ana').at(-1);
      expect(assinatura.pagina, `${n} parágrafos`).toBe(paginas);
      const maisBaixo = Math.max(...textos.filter((t) => t.tamanho !== 7.8 || t.y < 280).map((t) => t.y));
      expect(maisBaixo).toBeLessThanOrEqual(279);
    }
  });

  it('o termo que passava por pouco da página aperta e cabe em uma', () => {
    const paragrafos = Array.from({ length: 22 }, (_v, i) => `Cláusula ${i + 1}.`);
    const { textos, paginas } = gerar({ paragrafos });
    expect(paginas).toBe(1);
    expect(textos.find((t) => t.valor === 'Cláusula 1.').tamanho).toBeGreaterThanOrEqual(9);
  });

  it('termo curto mantém a letra e o espaçamento de sempre', () => {
    const { textos } = gerar({ paragrafos: ['Um.', 'Dois.'] });
    const um = textos.find((t) => t.valor === 'Um.');
    const dois = textos.find((t) => t.valor === 'Dois.');
    expect(um.tamanho).toBe(9.5);
    expect(dois.y - um.y).toBeCloseTo(6.8);
  });
});

describe('negrito do termo no PDF', () => {
  it('parágrafo todo em <strong> ou título sai em negrito; o resto, normal', () => {
    const html =
      '<p><strong>TERMO — TOXINA</strong></p><p>Eu, <strong>Ana</strong>, aceito.</p><h2>Riscos</h2><ul><li><b>Dor</b></li><li>Inchaço</li></ul>';
    const blocos = htmlParaBlocos(html);
    expect(blocos).toEqual([
      { texto: 'TERMO — TOXINA', negrito: true },
      { texto: 'Eu, Ana, aceito.', negrito: false },
      { texto: 'Riscos', negrito: true },
      { texto: '• Dor', negrito: true },
      { texto: '• Inchaço', negrito: false },
    ]);
    expect(htmlParaParagrafos(html)).toEqual(blocos.map((b) => b.texto));
    const { textos } = gerar({ paragrafos: blocos.map((b) => b.texto), negritos: blocos.map((b) => b.negrito) });
    expect(textos.find((t) => t.valor === 'TERMO — TOXINA').peso).toBe('bold');
    expect(textos.find((t) => t.valor === 'Eu, Ana, aceito.').peso).toBe('normal');
  });

  it('<br> dentro do negrito mantém as duas linhas; tag parecida (<blockquote>) não conta', () => {
    expect(htmlParaBlocos('<p><strong>A<br>B</strong></p><p>C</p>').map((b) => b.negrito)).toEqual([true, true, false]);
    expect(htmlParaBlocos('<blockquote>A</blockquote>')).toEqual([{ texto: 'A', negrito: false }]);
    expect(htmlParaBlocos('')).toEqual([{ texto: '', negrito: false }]);
  });
});

describe('texto seguro para a fonte do PDF', () => {
  it.each([
    ['Débora Conceição QA ✨', 'Débora Conceição QA'],
    ['Oi ✨ Ana', 'Oi Ana'],
    ['Oi ❤️Ana', 'Oi Ana'],
    ['Eu, Débora ✨, aceito', 'Eu, Débora, aceito'],
    ['😀⭐', ''],
    ['✨ Ana', ' Ana'],
    ['linha 👍\noutra', 'linha\noutra'],
    ['a ➔ b', 'a  ->  b'],
    ['✓ ok ✅ ⚠ cuidado', '[OK] ok [OK] [!] cuidado'],
    ['ação — nº 1ª · •', 'ação — nº 1ª · •'],
  ])('%j -> %j', (entrada, esperado) => {
    expect(sanitizarTextoPdf(entrada)).toBe(esperado);
  });
});
