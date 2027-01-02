import {
  A4_ALTURA,
  A4_LARGURA,
  LARGURA_CONTEUDO,
  MARGEM_RODAPE,
  MARGEM_TOPO,
  MARGEM_X,
  PALETA_PDF,
  desenharMarcaClinica,
  rotuloDaPagina,
  sanitizarTextoPdf,
  splitSeguro,
  tituloDaContinuacao,
  tracoSeVazio,
} from "./pdfLeiaute";

const X_DIR = A4_LARGURA - MARGEM_X;
const LIMITE_Y = A4_ALTURA - MARGEM_RODAPE;

/** Medidas do corpo do termo, da normal à mais justa. As justas só entram quando o fecho sobraria numa página sem texto. */
const DENSIDADES = [
  { linha: 4.6, paragrafo: 2.2, fonte: 9.5 },
  { linha: 4.3, paragrafo: 1.5, fonte: 9.5 },
  { linha: 4.1, paragrafo: 1.2, fonte: 9 },
];

function escreverLinha(doc, texto, x, y, opcoes) {
  const limpo = sanitizarTextoPdf(texto);
  if (opcoes) {
    doc.text(limpo, x, y, opcoes);
  } else {
    doc.text(limpo, x, y);
  }
}

function estilo(
  doc,
  {
    familia = "helvetica",
    peso = "normal",
    tamanho = 9.5,
    cor = PALETA_PDF.inkPrimary,
  },
) {
  doc.setFont?.(familia, peso);
  doc.setFontSize?.(tamanho);
  doc.setTextColor?.(cor[0], cor[1], cor[2]);
}

function linhaHorizontal(
  doc,
  y,
  {
    x1 = MARGEM_X,
    x2 = X_DIR,
    cor = PALETA_PDF.ruleLight,
    largura = 0.2,
  } = {},
) {
  doc.setDrawColor?.(cor[0], cor[1], cor[2]);
  doc.setLineWidth?.(largura);
  doc.line?.(x1, y, x2, y);
}

function blocoAssinatura(doc, {
  x,
  y,
  largura,
  rotulo,
  imagem,
  nome,
  documento,
}) {
  const alturaCaixa = imagem ? 36 : 24;
  doc.setFillColor?.(255, 255, 255);
  doc.setDrawColor?.(...PALETA_PDF.ruleMid);
  doc.setLineWidth?.(0.3);
  doc.roundedRect?.(x, y, largura, alturaCaixa, 2, 2, "FD");

  estilo(doc, { peso: "bold", tamanho: 6.8, cor: PALETA_PDF.inkMuted });
  escreverLinha(doc, rotulo, x + 3.5, y + 4.5);

  if (imagem?.dataUrl && typeof doc.addImage === "function") {
    try {
      doc.addImage(
        imagem.dataUrl,
        imagem.formato || "PNG",
        x + 3.5,
        y + 6.5,
        largura - 7,
        15.5,
      );
    } catch {
      /* imagem inválida ignorada para não abortar o PDF */
    }
  }

  const linhaAssY = imagem ? y + 23.5 : y + 12.5;
  linhaHorizontal(doc, linhaAssY, {
    x1: x + 3.5,
    x2: x + largura - 3.5,
    cor: PALETA_PDF.inkSubtle,
    largura: 0.25,
  });

  let baseY = linhaAssY + 4.3;
  estilo(doc, { peso: "bold", tamanho: 9, cor: PALETA_PDF.inkPrimary });
  if (nome) {
    const linhasNome = splitSeguro(doc, nome, largura - 7).slice(0, 1);
    escreverLinha(doc, linhasNome[0], x + 3.5, baseY);
    baseY += 3.8;
  }
  if (documento) {
    estilo(doc, { peso: "normal", tamanho: 7.5, cor: PALETA_PDF.inkMuted });
    const linhasDoc = splitSeguro(doc, documento, largura - 7).slice(0, 1);
    escreverLinha(doc, linhasDoc[0], x + 3.5, baseY);
  }
  return alturaCaixa;
}

/** Folha que mede texto com a fonte real, mas não desenha nada. */
function folhaDeMedida(doc) {
  return {
    setFont: (...args) => doc.setFont?.(...args),
    setFontSize: (...args) => doc.setFontSize?.(...args),
    splitTextToSize: (...args) => doc.splitTextToSize?.(...args),
    text() {},
    addPage() {},
    addImage() {},
  };
}

/**
 * Evita a última página só com o fecho (assinaturas e registro de integridade): aperta um pouco o corpo do
 * termo e, se nem assim couber, mantém as assinaturas e o registro juntos na mesma página.
 */
function escolherMedidas(doc, pedido) {
  const folha = folhaDeMedida(doc);
  const cabe = DENSIDADES.find(
    (densidade) => !desenharPaginas(folha, pedido, densidade).fechoSemTexto,
  );
  return cabe || { ...DENSIDADES[0], registroComAssinaturas: true };
}

export function desenharTermo(doc, pedido) {
  desenharPaginas(doc, pedido, escolherMedidas(doc, pedido));
}

function desenharPaginas(doc, pedido, medidas) {
  let y = MARGEM_TOPO;
  let totalPaginas = 1;
  const continuacao = `Esteli · ${tituloDaContinuacao(pedido.tituloOriginal)} (continuação)`;

  const garantirEspaco = (alturaNecessaria) => {
    if (y + alturaNecessaria <= LIMITE_Y) return;
    doc.addPage("a4", "portrait");
    totalPaginas += 1;
    y = MARGEM_TOPO;
    estilo(doc, { peso: "italic", tamanho: 8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, continuacao, MARGEM_X, y);
    y += 2.8;
    linhaHorizontal(doc, y, { cor: PALETA_PDF.ruleLight, largura: 0.25 });
    y += 6;
  };

  // Cabeçalho editorial dividido
  desenharMarcaClinica(doc, MARGEM_X, y - 1.5);
  const nomeClinicaTopo =
    String(pedido.clinicaNome || "").trim() ||
    String(pedido.linhaClinica || "").trim() ||
    "Esteli";
  const subtituloClinicaTopo = String(
    pedido.clinicaNome ? pedido.clinicaSubtitulo || "" : "",
  ).trim();

  estilo(doc, { peso: "bold", tamanho: 11.5, cor: PALETA_PDF.inkPrimary });
  escreverLinha(doc, nomeClinicaTopo, MARGEM_X + 10, y + 1.5);
  estilo(doc, { peso: "bold", tamanho: 11, cor: PALETA_PDF.inkPrimary });
  escreverLinha(doc, "TERMO DE CONSENTIMENTO", X_DIR, y + 1.5, {
    align: "right",
  });

  y += 5.5;
  if (subtituloClinicaTopo) {
    estilo(doc, { peso: "normal", tamanho: 7.8, cor: PALETA_PDF.inkMuted });
    const subClinLinha = splitSeguro(doc, subtituloClinicaTopo, 96)[0] || "";
    escreverLinha(doc, subClinLinha, MARGEM_X + 10, y);
  }
  const subtituloDireita = [
    pedido.situacao || "Documento clínico",
    pedido.dataHora ? String(pedido.dataHora).trim() : "",
  ]
    .filter(Boolean)
    .join(" · ");
  estilo(doc, { peso: "normal", tamanho: 7.8, cor: PALETA_PDF.inkMuted });
  escreverLinha(doc, subtituloDireita, X_DIR, y, { align: "right" });

  y += 4.2;
  linhaHorizontal(doc, y, { cor: PALETA_PDF.ruleDark, largura: 0.6 });
  y += 6;

  // Grid de identificação (2 colunas + linha opcional de procedimento)
  const colW = 85;
  const xEsq = MARGEM_X;
  const xDir = MARGEM_X + colW + 8;

  const txtPaciente = tracoSeVazio(pedido.linhaPaciente);
  const txtProfissional = tracoSeVazio(pedido.linhaProfissional);
  const rotuloProfissional = pedido.somentePaciente
    ? "PROFISSIONAL RESPONSÁVEL"
    : "PROFISSIONAL";

  estilo(doc, { peso: "normal", tamanho: 9, cor: PALETA_PDF.inkBody });
  const linhasPac = splitSeguro(doc, txtPaciente, colW);
  const linhasProf = splitSeguro(doc, txtProfissional, colW);
  const maxLinhasIdent = Math.max(linhasPac.length, linhasProf.length, 1);

  garantirEspaco(4 + maxLinhasIdent * 4.2 + 3);
  estilo(doc, { peso: "bold", tamanho: 6.8, cor: PALETA_PDF.inkMuted });
  escreverLinha(doc, "PACIENTE", xEsq, y);
  escreverLinha(doc, rotuloProfissional, xDir, y);
  y += 3.8;

  estilo(doc, { peso: "normal", tamanho: 9, cor: PALETA_PDF.inkBody });
  for (let i = 0; i < maxLinhasIdent; i += 1) {
    if (linhasPac[i] != null) escreverLinha(doc, linhasPac[i], xEsq, y);
    if (linhasProf[i] != null) escreverLinha(doc, linhasProf[i], xDir, y);
    y += 4.2;
  }
  linhaHorizontal(doc, y - 0.5, { cor: PALETA_PDF.ruleLight, largura: 0.2 });
  y += 3.2;

  if (pedido.linhaProcedimento) {
    const linhasProc = splitSeguro(doc, pedido.linhaProcedimento, LARGURA_CONTEUDO);
    garantirEspaco(4 + linhasProc.length * 4.2 + 3);
    estilo(doc, { peso: "bold", tamanho: 6.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, "PROCEDIMENTO", MARGEM_X, y);
    y += 3.8;
    estilo(doc, { peso: "normal", tamanho: 9, cor: PALETA_PDF.inkPrimary });
    linhasProc.forEach((linha) => {
      escreverLinha(doc, linha, MARGEM_X, y);
      y += 4.2;
    });
    linhaHorizontal(doc, y - 0.5, { cor: PALETA_PDF.ruleLight, largura: 0.2 });
    y += 4;
  } else {
    y += 1.5;
  }

  // Título do termo
  estilo(doc, { peso: "bold", tamanho: 11.5, cor: PALETA_PDF.inkPrimary });
  const linhasTitulo = splitSeguro(
    doc,
    String(pedido.tituloMiolo || "").toUpperCase(),
    LARGURA_CONTEUDO,
  );
  garantirEspaco(linhasTitulo.length * 5.2 + 12);
  estilo(doc, { peso: "bold", tamanho: 11.5, cor: PALETA_PDF.inkPrimary });
  linhasTitulo.forEach((linha) => {
    escreverLinha(doc, linha, MARGEM_X, y);
    y += 5.2;
  });
  linhaHorizontal(doc, y - 1.2, { cor: PALETA_PDF.ruleMid, largura: 0.35 });
  y += 4.5;

  // Corpo do termo
  const paragrafos =
    Array.isArray(pedido.paragrafos) && pedido.paragrafos.length
      ? pedido.paragrafos
      : [pedido.corpo || ""];

  paragrafos.forEach((paragrafo, indice) => {
    const textoParagrafo = String(paragrafo || "").trim();
    if (!textoParagrafo) return;
    const ehItemLista = textoParagrafo.startsWith("• ");
    const xTexto = ehItemLista ? MARGEM_X + 3 : MARGEM_X;
    const largTexto = ehItemLista ? LARGURA_CONTEUDO - 3 : LARGURA_CONTEUDO;

    const estiloParagrafo = {
      peso: pedido.negritos?.[indice] ? "bold" : "normal",
      tamanho: medidas.fonte,
      cor: PALETA_PDF.inkBody,
    };

    estilo(doc, estiloParagrafo);
    const linhas = splitSeguro(doc, textoParagrafo, largTexto);
    linhas.forEach((linha) => {
      garantirEspaco(medidas.linha);
      estilo(doc, estiloParagrafo);
      escreverLinha(doc, linha, xTexto, y);
      y += medidas.linha;
    });
    y += medidas.paragrafo;
  });

  // Faixa de recusa
  if (pedido.carimbo) {
    garantirEspaco(13);
    doc.setFillColor?.(...PALETA_PDF.dangerBg);
    doc.setDrawColor?.(...PALETA_PDF.dangerBorder);
    doc.setLineWidth?.(0.3);
    doc.roundedRect?.(MARGEM_X, y, LARGURA_CONTEUDO, 9.5, 1.5, 1.5, "FD");
    doc.setFillColor?.(...PALETA_PDF.danger);
    doc.rect?.(MARGEM_X, y, 1.4, 9.5, "F");
    estilo(doc, { peso: "bold", tamanho: 8.8, cor: PALETA_PDF.danger });
    escreverLinha(doc, pedido.carimbo, MARGEM_X + 4, y + 6.1);
    y += 13;
  }

  // Registro de integridade e auditoria: medido antes, para não ficar sozinho numa página
  const linhasAudit = [
    pedido.situacao ? `Situação: ${pedido.situacao}` : "",
    pedido.dataHora ? `Data e hora: ${pedido.dataHora}` : "",
    pedido.ipAddress ? `IP do aceite: ${pedido.ipAddress}` : "",
    pedido.conteudoHash ? `Hash de integridade: ${pedido.conteudoHash}` : "",
  ].filter(Boolean);
  estilo(doc, { peso: "normal", tamanho: 7.8, cor: PALETA_PDF.inkBody });
  const quebradasAudit = linhasAudit.flatMap((linha) =>
    splitSeguro(doc, linha, LARGURA_CONTEUDO - 8),
  );
  const alturaCaixaAudit = quebradasAudit.length
    ? 8 + quebradasAudit.length * 4.0 + 2
    : 0;
  const temSelfie = Boolean(
    pedido.selfieImagem?.dataUrl && typeof doc.addImage === "function",
  );
  const paginaDoTexto = totalPaginas;

  // Bloco de assinaturas
  const alturaAssinatura =
    pedido.assinaturaPacienteImagem || pedido.assinaturaProfissionalImagem
      ? 40
      : 28;
  garantirEspaco(
    alturaAssinatura +
      8 +
      (medidas.registroComAssinaturas
        ? (temSelfie ? 36 : 0) + alturaCaixaAudit + 4
        : 0),
  );
  linhaHorizontal(doc, y, { cor: PALETA_PDF.ruleDark, largura: 0.45 });
  y += 5;

  if (pedido.somentePaciente) {
    const alturaUsada = blocoAssinatura(doc, {
      x: MARGEM_X,
      y,
      largura: LARGURA_CONTEUDO,
      rotulo: "ASSINATURA DO PACIENTE",
      imagem: pedido.assinaturaPacienteImagem,
      nome: pedido.nomePaciente,
      documento: pedido.linhaCpfPaciente,
    });
    y += alturaUsada + 5;
  } else {
    const gap = 6;
    const colAssW = (LARGURA_CONTEUDO - gap) / 2;
    const altPac = blocoAssinatura(doc, {
      x: MARGEM_X,
      y,
      largura: colAssW,
      rotulo: "PACIENTE",
      imagem: pedido.assinaturaPacienteImagem,
      nome: pedido.nomePaciente,
      documento: pedido.linhaCpfPaciente,
    });
    const altProf = blocoAssinatura(doc, {
      x: MARGEM_X + colAssW + gap,
      y,
      largura: colAssW,
      rotulo: "PROFISSIONAL",
      imagem: pedido.assinaturaProfissionalImagem,
      nome: pedido.nomeProfissional,
      documento: pedido.linhaRegistroProfissional,
    });
    y += Math.max(altPac, altProf) + 5;
  }

  // Selfie (quando válida)
  if (temSelfie) {
    garantirEspaco(36);
    doc.setFillColor?.(...PALETA_PDF.surfaceHeader);
    doc.setDrawColor?.(...PALETA_PDF.ruleLight);
    doc.setLineWidth?.(0.25);
    doc.roundedRect?.(MARGEM_X, y, 42, 32, 1.5, 1.5, "FD");
    estilo(doc, { peso: "bold", tamanho: 6.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, "REGISTRO FACIAL", MARGEM_X + 3, y + 4.3);
    try {
      doc.addImage(
        pedido.selfieImagem.dataUrl,
        pedido.selfieImagem.formato || "JPEG",
        MARGEM_X + 3,
        y + 6,
        30,
        24,
      );
      y += 35;
    } catch {
      y += 4;
    }
  }

  // Quadro discreto de integridade e auditoria
  if (quebradasAudit.length) {
    garantirEspaco(alturaCaixaAudit + 4);
    doc.setFillColor?.(...PALETA_PDF.surfaceHeader);
    doc.setDrawColor?.(...PALETA_PDF.ruleLight);
    doc.setLineWidth?.(0.25);
    doc.roundedRect?.(
      MARGEM_X,
      y,
      LARGURA_CONTEUDO,
      alturaCaixaAudit,
      1.5,
      1.5,
      "FD",
    );
    estilo(doc, { peso: "bold", tamanho: 6.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(
      doc,
      "REGISTRO DE INTEGRIDADE E AUDITORIA",
      MARGEM_X + 4,
      y + 4.8,
    );
    let auditY = y + 9.2;
    estilo(doc, { peso: "normal", tamanho: 7.8, cor: PALETA_PDF.inkBody });
    quebradasAudit.forEach((q) => {
      escreverLinha(doc, q, MARGEM_X + 4, auditY);
      auditY += 4.0;
    });
    y += alturaCaixaAudit + 4;
  }

  // Rodapé corrido em todas as páginas ("Página X de Y" sempre por último)
  for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
    doc.setPage?.(pagina);
    linhaHorizontal(doc, A4_ALTURA - 13, {
      cor: PALETA_PDF.ruleLight,
      largura: 0.2,
    });
    estilo(doc, { peso: "italic", tamanho: 7.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(
      doc,
      "Esteli · Termo de Consentimento Informado",
      MARGEM_X,
      A4_ALTURA - 8,
    );
    estilo(doc, { peso: "normal", tamanho: 7.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(
      doc,
      rotuloDaPagina(pagina, totalPaginas),
      X_DIR,
      A4_ALTURA - 8,
      { align: "right" },
    );
  }

  return { fechoSemTexto: totalPaginas > paginaDoTexto };
}
