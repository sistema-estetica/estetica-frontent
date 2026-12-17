import jsPDF from 'jspdf';
import { FUSO_PADRAO, formatarInstante } from '../datasClinica';
import { formatarTelefone } from '../formatters';
import {
  A4_ALTURA,
  A4_LARGURA,
  LARGURA_CONTEUDO,
  MARGEM_RODAPE,
  MARGEM_TOPO,
  MARGEM_X,
  PALETA_PDF,
  desenharMarcaClinica,
  formatarDataIsoSeNecessario,
  rotuloDaPagina,
  sanitizarTextoPdf,
  splitSeguro,
  tracoSeVazio,
} from './pdfLeiaute';

const X_DIR = A4_LARGURA - MARGEM_X;
const LIMITE_Y = A4_ALTURA - MARGEM_RODAPE;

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
    familia = 'helvetica',
    peso = 'normal',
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

function normalizarBlocos(blocos) {
  if (!Array.isArray(blocos)) return [];
  return blocos
    .map((bloco) => ({
      procedimentoNome: String(bloco?.procedimentoNome || 'Orientações Gerais').trim(),
      itens: Array.isArray(bloco?.itens)
        ? bloco.itens.map((item) => String(item || '').trim()).filter(Boolean)
        : [],
    }))
    .filter((bloco) => bloco.itens.length > 0);
}

function normalizarPedidoOrientacoes(entrada = {}) {
  const snapshot = entrada?.snapshot && typeof entrada.snapshot === 'object' ? entrada.snapshot : {};
  const fuso = entrada?.fuso || FUSO_PADRAO;

  const clinicaNome = String(entrada?.clinicaNome || snapshot?.clinica || 'Esteli').trim() || 'Esteli';
  const clinicaTelefoneBruto = entrada?.clinicaTelefone || snapshot?.clinicaTelefone || '';
  const clinicaTelefone = formatarTelefone(clinicaTelefoneBruto) || String(clinicaTelefoneBruto || '').trim();

  const profissionalNome = String(entrada?.profissionalNome || snapshot?.profissionalNome || '').trim();
  const profissionalRegistro = String(entrada?.profissionalRegistro || snapshot?.profissionalRegistro || '').trim();
  const pacienteNome = String(entrada?.pacienteNome || '').trim();

  const dataBruta = entrada?.data || snapshot?.data || entrada?.enviadoEm || '';
  const data = formatarDataIsoSeNecessario(dataBruta, fuso, formatarInstante);

  const blocos = normalizarBlocos(entrada?.blocos ?? snapshot?.blocos);

  const status = String(entrada?.status || '').trim().toUpperCase();
  const confirmadoEm = formatarDataIsoSeNecessario(entrada?.confirmadoEm, fuso, formatarInstante);
  const visualizadoEm = formatarDataIsoSeNecessario(entrada?.visualizadoEm, fuso, formatarInstante);
  const confirmadoIp = String(entrada?.confirmadoIp || '').trim();
  const snapshotHash = String(entrada?.snapshotHash || '').trim();

  return {
    clinicaNome,
    clinicaTelefone,
    profissionalNome,
    profissionalRegistro,
    pacienteNome,
    data,
    blocos,
    status,
    confirmadoEm,
    visualizadoEm,
    confirmadoIp,
    snapshotHash,
  };
}

/**
 * Desenha o documento completo de Orientações Pós-Procedimento em um `jsPDF`.
 * Reutilizado no Prontuário, aba Documentos e Página Pública do Paciente.
 *
 * @param {object} doc instância jsPDF
 * @param {object} entrada dados do envio ou snapshot
 */
export function desenharOrientacoes(doc, entrada = {}) {
  const pedido = normalizarPedidoOrientacoes(entrada);
  let y = MARGEM_TOPO;
  let totalPaginas = 1;
  const continuacao = `${pedido.clinicaNome} · Orientações Pós-Procedimento (continuação)`;

  const garantirEspaco = (alturaNecessaria) => {
    if (y + alturaNecessaria <= LIMITE_Y) return;
    doc.addPage('a4', 'portrait');
    totalPaginas += 1;
    y = MARGEM_TOPO;
    estilo(doc, { peso: 'italic', tamanho: 8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, continuacao, MARGEM_X, y);
    y += 2.8;
    linhaHorizontal(doc, y, { cor: PALETA_PDF.ruleLight, largura: 0.25 });
    y += 6;
  };

  // Cabeçalho editorial multi-tenant
  desenharMarcaClinica(doc, MARGEM_X, y - 1.5);
  estilo(doc, { peso: 'bold', tamanho: 11.5, cor: PALETA_PDF.inkPrimary });
  escreverLinha(doc, pedido.clinicaNome, MARGEM_X + 10, y + 1.5);
  estilo(doc, { peso: 'bold', tamanho: 10.5, cor: PALETA_PDF.inkPrimary });
  escreverLinha(doc, 'ORIENTAÇÕES PÓS-PROCEDIMENTO', X_DIR, y + 1.5, { align: 'right' });

  y += 5.5;
  if (pedido.clinicaTelefone) {
    estilo(doc, { peso: 'normal', tamanho: 7.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, `Contato: ${pedido.clinicaTelefone}`, MARGEM_X + 10, y);
  }
  const subtituloDireita = [
    pedido.status === 'CONCLUIDO' ? 'Confirmado eletronicamente' : 'Documento de cuidados',
    pedido.data,
  ]
    .filter(Boolean)
    .join(' · ');
  estilo(doc, { peso: 'normal', tamanho: 7.8, cor: PALETA_PDF.inkMuted });
  escreverLinha(doc, subtituloDireita, X_DIR, y, { align: 'right' });

  y += 4.2;
  linhaHorizontal(doc, y, { cor: PALETA_PDF.ruleDark, largura: 0.6 });
  y += 6;

  // Grid de identificação (Paciente + Profissional Responsável)
  const colW = 85;
  const xEsq = MARGEM_X;
  const xDir = MARGEM_X + colW + 8;

  const txtPaciente = tracoSeVazio(pedido.pacienteNome);
  const txtProfissional = [
    pedido.profissionalNome,
    pedido.profissionalRegistro ? `(${pedido.profissionalRegistro})` : '',
  ]
    .filter(Boolean)
    .join(' ') || '—';

  estilo(doc, { peso: 'normal', tamanho: 9, cor: PALETA_PDF.inkBody });
  const linhasPac = splitSeguro(doc, txtPaciente, colW);
  const linhasProf = splitSeguro(doc, txtProfissional, colW);
  const maxLinhasIdent = Math.max(linhasPac.length, linhasProf.length, 1);

  garantirEspaco(4 + maxLinhasIdent * 4.2 + 4);
  estilo(doc, { peso: 'bold', tamanho: 6.8, cor: PALETA_PDF.inkMuted });
  escreverLinha(doc, 'PACIENTE', xEsq, y);
  escreverLinha(doc, 'PROFISSIONAL RESPONSÁVEL', xDir, y);
  y += 3.8;

  estilo(doc, { peso: 'normal', tamanho: 9, cor: PALETA_PDF.inkBody });
  for (let i = 0; i < maxLinhasIdent; i += 1) {
    if (linhasPac[i] != null) escreverLinha(doc, linhasPac[i], xEsq, y);
    if (linhasProf[i] != null) escreverLinha(doc, linhasProf[i], xDir, y);
    y += 4.2;
  }
  linhaHorizontal(doc, y - 0.5, { cor: PALETA_PDF.ruleLight, largura: 0.2 });
  y += 5;

  // Blocos separados por procedimento
  if (pedido.blocos.length === 0) {
    garantirEspaco(10);
    estilo(doc, { peso: 'italic', tamanho: 9, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, 'Nenhum tópico de orientação registrado.', MARGEM_X, y);
    y += 6;
  } else {
    pedido.blocos.forEach((bloco) => {
      const linhasTituloBloco = splitSeguro(doc, bloco.procedimentoNome.toUpperCase(), LARGURA_CONTEUDO - 8);
      const alturaCabecalho = 6 + linhasTituloBloco.length * 4.2;
      garantirEspaco(alturaCabecalho + 10);

      // Faixa de título do procedimento
      doc.setFillColor?.(...PALETA_PDF.surfaceHeader);
      doc.setDrawColor?.(...PALETA_PDF.ruleLight);
      doc.setLineWidth?.(0.25);
      doc.roundedRect?.(MARGEM_X, y, LARGURA_CONTEUDO, alturaCabecalho, 1.5, 1.5, 'FD');

      estilo(doc, { peso: 'bold', tamanho: 9.2, cor: PALETA_PDF.brandText });
      let tituloY = y + 4.8;
      linhasTituloBloco.forEach((linha) => {
        escreverLinha(doc, linha, MARGEM_X + 4, tituloY);
        tituloY += 4.2;
      });
      y += alturaCabecalho + 4;

      // Itens numerados
      bloco.itens.forEach((item, idx) => {
        const prefixo = `${idx + 1}. `;
        const linhasItem = splitSeguro(doc, `${prefixo}${item}`, LARGURA_CONTEUDO - 4);
        const alturaItem = linhasItem.length * 4.4 + 1.8;
        garantirEspaco(alturaItem);

        estilo(doc, { peso: 'normal', tamanho: 9.2, cor: PALETA_PDF.inkBody });
        linhasItem.forEach((linha, linhaIdx) => {
          escreverLinha(doc, linha, MARGEM_X + (linhaIdx === 0 ? 2 : 5), y);
          y += 4.4;
        });
        y += 1.6;
      });

      y += 3;
    });
  }

  // Caixa "Em caso de intercorrência"
  const textoIntercorrencia = pedido.clinicaTelefone
    ? `Em caso de dor intensa, vermelhidão persistente, inchaço acentuado, secreção ou qualquer sinal incomum, entre em contato imediatamente com ${pedido.clinicaNome} pelo telefone/WhatsApp ${pedido.clinicaTelefone}.`
    : `Em caso de dor intensa, vermelhidão persistente, inchaço acentuado, secreção ou qualquer sinal incomum, entre em contato imediatamente com a clínica ${pedido.clinicaNome}.`;
  const linhasInterc = splitSeguro(doc, textoIntercorrencia, LARGURA_CONTEUDO - 8);
  const alturaCaixaInterc = 9 + linhasInterc.length * 4.2 + 2;
  garantirEspaco(alturaCaixaInterc + 4);

  doc.setFillColor?.(...PALETA_PDF.alertBg);
  doc.setDrawColor?.(...PALETA_PDF.alertAccent);
  doc.setLineWidth?.(0.3);
  doc.roundedRect?.(MARGEM_X, y, LARGURA_CONTEUDO, alturaCaixaInterc, 1.5, 1.5, 'FD');

  estilo(doc, { peso: 'bold', tamanho: 7.5, cor: PALETA_PDF.alertAccent });
  escreverLinha(doc, 'EM CASO DE INTERCORRÊNCIA', MARGEM_X + 4, y + 5);

  let intercY = y + 9.6;
  estilo(doc, { peso: 'normal', tamanho: 8.6, cor: PALETA_PDF.inkBody });
  linhasInterc.forEach((linha) => {
    escreverLinha(doc, linha, MARGEM_X + 4, intercY);
    intercY += 4.2;
  });
  y += alturaCaixaInterc + 5;

  // Selo eletrônico SHA-256 (quando confirmado ou quando houver hash de integridade)
  const linhasSelo = [
    pedido.status === 'CONCLUIDO'
      ? 'Situação: Recebimento confirmado eletronicamente pela paciente'
      : '',
    pedido.confirmadoEm ? `Confirmado em: ${pedido.confirmadoEm}` : '',
    pedido.confirmadoIp ? `IP da confirmação: ${pedido.confirmadoIp}` : '',
    !pedido.confirmadoEm && pedido.visualizadoEm ? `Visualizado em: ${pedido.visualizadoEm}` : '',
    pedido.snapshotHash ? `Selo de integridade (SHA-256): ${pedido.snapshotHash}` : '',
  ].filter(Boolean);

  if (linhasSelo.length > 0) {
    const quebradasSelo = linhasSelo.flatMap((linha) =>
      splitSeguro(doc, linha, LARGURA_CONTEUDO - 8),
    );
    const alturaCaixaSelo = 8.5 + quebradasSelo.length * 4.0 + 2;
    garantirEspaco(alturaCaixaSelo + 4);

    doc.setFillColor?.(...PALETA_PDF.surfaceHeader);
    doc.setDrawColor?.(...PALETA_PDF.ruleLight);
    doc.setLineWidth?.(0.25);
    doc.roundedRect?.(MARGEM_X, y, LARGURA_CONTEUDO, alturaCaixaSelo, 1.5, 1.5, 'FD');

    estilo(doc, { peso: 'bold', tamanho: 6.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, 'SELO ELETRÔNICO DE INTEGRIDADE E AUDITORIA', MARGEM_X + 4, y + 4.8);

    let seloY = y + 9.2;
    estilo(doc, { peso: 'normal', tamanho: 7.8, cor: PALETA_PDF.inkBody });
    quebradasSelo.forEach((linha) => {
      escreverLinha(doc, linha, MARGEM_X + 4, seloY);
      seloY += 4.0;
    });
    y += alturaCaixaSelo + 4;
  }

  // Rodapé corrido em todas as páginas
  for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
    doc.setPage?.(pagina);
    linhaHorizontal(doc, A4_ALTURA - 13, { cor: PALETA_PDF.ruleLight, largura: 0.2 });
    estilo(doc, { peso: 'italic', tamanho: 7.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(
      doc,
      `${pedido.clinicaNome} · Orientações Pós-Procedimento`,
      MARGEM_X,
      A4_ALTURA - 8,
    );
    estilo(doc, { peso: 'normal', tamanho: 7.8, cor: PALETA_PDF.inkMuted });
    escreverLinha(doc, rotuloDaPagina(pagina, totalPaginas), X_DIR, A4_ALTURA - 8, {
      align: 'right',
    });
  }
}

/**
 * Cria instância `jsPDF` A4 preenchida com as orientações pós-procedimento.
 * @param {object} entrada
 */
export function gerarOrientacoesPdfDoc(entrada = {}) {
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
  desenharOrientacoes(doc, entrada);
  return doc;
}

/**
 * Gera e dispara o download do PDF de Orientações Pós-Procedimento.
 * @param {object} entrada
 * @param {string} [nomeArquivo]
 */
export function baixarOrientacoesPdf(entrada = {}, nomeArquivo) {
  const doc = gerarOrientacoesPdfDoc(entrada);
  const nomePadrao = `orientacoes-pos-procedimento${
    entrada?.pacienteNome
      ? `-${String(entrada.pacienteNome)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')}`
      : ''
  }.pdf`;
  doc.save(nomeArquivo || nomePadrao);
  return doc;
}
