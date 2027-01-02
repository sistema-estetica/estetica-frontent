const LIMITE_CONTINUACAO = 50;
const FATIA = 900;

export const A4_LARGURA = 210;
export const A4_ALTURA = 297;
export const MARGEM_X = 16;
export const MARGEM_TOPO = 16;
export const MARGEM_RODAPE = 18;
export const LARGURA_CONTEUDO = 178;

export const PALETA_PDF = {
  inkPrimary: [15, 23, 42],
  inkBody: [30, 41, 59],
  inkMuted: [100, 116, 139],
  inkSubtle: [148, 163, 184],
  ruleDark: [30, 41, 59],
  ruleMid: [203, 213, 225],
  ruleLight: [226, 232, 240],
  surfaceHeader: [248, 250, 252],
  surfaceZebra: [250, 252, 254],
  brand: [13, 148, 136],
  brandText: [15, 118, 110],
  alertAccent: [180, 83, 9],
  alertBg: [255, 251, 235],
  danger: [185, 28, 28],
  dangerBorder: [252, 165, 165],
  dangerBg: [254, 242, 242],
};

/** Desenha emblema geométrico minimalista da clínica (~6.5mm × 9.5mm). */
export function desenharMarcaClinica(doc, x, y) {
  const cx = x + 3.2;
  doc.setDrawColor?.(...PALETA_PDF.inkPrimary);
  doc.setLineWidth?.(0.65);
  doc.circle?.(cx, y + 2.6, 2.0, 'S');
  doc.setDrawColor?.(...PALETA_PDF.brand);
  doc.setLineWidth?.(0.65);
  doc.circle?.(cx, y + 6.4, 2.0, 'S');
  doc.setFillColor?.(...PALETA_PDF.inkPrimary);
  doc.circle?.(cx, y + 2.6, 0.7, 'F');
}

const ENTIDADES_HTML = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  agrave: 'à',
  aacute: 'á',
  acirc: 'â',
  atilde: 'ã',
  eacute: 'é',
  ecirc: 'ê',
  iacute: 'í',
  oacute: 'ó',
  ocirc: 'ô',
  otilde: 'õ',
  uacute: 'ú',
  uuml: 'ü',
  ccedil: 'ç',
  Agrave: 'À',
  Aacute: 'Á',
  Acirc: 'Â',
  Atilde: 'Ã',
  Eacute: 'É',
  Ecirc: 'Ê',
  Iacute: 'Í',
  Oacute: 'Ó',
  Ocirc: 'Ô',
  Otilde: 'Õ',
  Uacute: 'Ú',
  Uuml: 'Ü',
  Ccedil: 'Ç',
  ordm: 'º',
  ordf: 'ª',
  ndash: '–',
  mdash: '—',
  bull: '•',
  middot: '·',
};

const DATA_URL_RASTER_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;
const URL_EXTERNA_OU_BLOB_RE = /^(?:https?:\/\/|blob:)/i;

export function tracoSeVazio(valor) {
  if (valor == null) return "—";
  const texto = String(valor).trim();
  return texto || "—";
}

export function tituloDaContinuacao(titulo) {
  const base = String(titulo || "").trim() || "Termo de Consentimento";
  return base.slice(0, LIMITE_CONTINUACAO);
}

export function rotuloDaPagina(indice, total) {
  return `Página ${indice} de ${total}`;
}

export function fatiar(texto) {
  const limpo = String(texto || "").trim();
  if (!limpo) return [""];
  const fatias = [];
  for (let cursor = 0; cursor < limpo.length; cursor += FATIA) {
    fatias.push(limpo.slice(cursor, cursor + FATIA));
  }
  return fatias;
}

export function unirComTraco(partes) {
  return partes.map((parte) => tracoSeVazio(parte)).join(" — ");
}

export function opcoesDeInstanteComHora() {
  const pares = [
    ["day", "2-digit"],
    ["month", "2-digit"],
    ["year", "numeric"],
    ["hour", "2-digit"],
    ["minute", "2-digit"],
  ];
  return Object.fromEntries(pares);
}

/** Setas de texto (as do bloco Dingbats intercalam com emojis como ➕ e ➰, que ficam de fora). */
const SETAS_RE = /[\u2190-\u21FF\u2794\u2798-\u27AF\u27B1-\u27BE]/g;
/** Emojis e símbolos sem desenho na helvetica (✨, ❤, ⭐, 😀 e seus modificadores), com os espaços em volta. */
const EMOJI_RE =
  /( *)(?:[\uD800-\uDBFF][\uDC00-\uDFFF]?|[\uDC00-\uDFFF]|[\u2600-\u27BF\u2B00-\u2BFF]|\uFE0E|\uFE0F|\u200D|\u20E3)+( *)/g;

/**
 * Preserva acentuação e pontuação WinAnsi (`—`, `–`, `·`, `•`, `º`, `ª`),
 * convertendo glifos fora da fonte padrão do jsPDF (`helvetica`) em ASCII seguro.
 */
export function sanitizarTextoPdf(entrada) {
  if (entrada == null) return '';
  return String(entrada)
    .replace(/\r\n?/g, '\n')
    .replace(SETAS_RE, ' -> ')
    .replace(/[✓✔✅]/g, '[OK]')
    .replace(/⚠/g, '[!]')
    .replace(EMOJI_RE, (trecho, antes, depois, posicao, inteiro) => {
      const seguinte = inteiro[posicao + trecho.length];
      if (seguinte === undefined || /[\n,.;:!?)]/.test(seguinte)) return '';
      return antes || depois ? ' ' : '';
    });
}

function decodificarEntidadesHtml(texto) {
  return String(texto)
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (m, nome) => ENTIDADES_HTML[nome] ?? m);
}

/** Marcas internas de início e fim de negrito (área de uso privado do Unicode: não aparecem em texto). */
const ABRE_NEGRITO = '\uE000';
const FECHA_NEGRITO = '\uE001';

/** Tira as marcas da linha e diz se todo o texto dela estava em negrito. */
function lerLinhaComNegrito(linha, nivelInicial) {
  let nivel = nivelInicial;
  let texto = '';
  let temNegrito = false;
  let temNormal = false;
  for (const caractere of linha) {
    if (caractere === ABRE_NEGRITO) nivel += 1;
    else if (caractere === FECHA_NEGRITO) nivel = Math.max(0, nivel - 1);
    else {
      texto += caractere;
      if (!/[\s•]/.test(caractere)) {
        if (nivel > 0) temNegrito = true;
        else temNormal = true;
      }
    }
  }
  return { texto, nivel, negrito: temNegrito && !temNormal };
}

/**
 * Converte HTML do termo em parágrafos legíveis, preservando quebras e listas.
 * `negrito` é verdadeiro quando o parágrafo inteiro é título (h1–h6) ou está em <strong>/<b>.
 */
export function htmlParaBlocos(html) {
  const bruto = String(html || '').replace(/[\uE000\uE001]/g, '');
  if (!bruto.trim()) return [{ texto: '', negrito: false }];
  const comQuebras = bruto
    .replace(/<(?:strong|b|h[1-6])(?:\s[^>]*)?>/gi, (tag) => ABRE_NEGRITO + tag)
    .replace(/<\/(?:strong|b|h[1-6])\s*>/gi, (tag) => FECHA_NEGRITO + tag)
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<(?:\/p|\/div|\/li|\/h[1-6]|\/tr|br\s*\/?)>/gi, '\n')
    .replace(/<\/?(?:strong|b|em|i|u|s|span|a|sup|sub)(?:\s[^>]*)?>/gi, '')
    .replace(/<[^>]*>/g, ' ');
  const decodificado = decodificarEntidadesHtml(comQuebras);
  let nivel = 0;
  const blocos = [];
  decodificado.split('\n').forEach((linha) => {
    const lida = lerLinhaComNegrito(linha, nivel);
    nivel = lida.nivel;
    const texto = lida.texto.replace(/[^\S\n]+/g, ' ').trim();
    if (texto) blocos.push({ texto, negrito: lida.negrito });
  });
  return blocos.length ? blocos : [{ texto: '', negrito: false }];
}

/** Só os textos dos parágrafos de `htmlParaBlocos`. */
export function htmlParaParagrafos(html) {
  return htmlParaBlocos(html).map((bloco) => bloco.texto);
}

/** Quebra texto usando `doc.splitTextToSize`, com fallback seguro caso o mock retorne valor não-array. */
export function splitSeguro(doc, texto, larguraMm = LARGURA_CONTEUDO) {
  const str = sanitizarTextoPdf(texto);
  if (!str) return [''];
  try {
    const res = doc?.splitTextToSize?.(str, larguraMm);
    if (Array.isArray(res) && res.length > 0) {
      return res.map((linha) => String(linha));
    }
  } catch {
    /* fallback abaixo */
  }
  const maxChars = Math.max(20, Math.floor(Number(larguraMm || LARGURA_CONTEUDO) / 2));
  if (str.length <= maxChars) return [str];
  const linhas = [];
  let resto = str;
  while (resto.length > maxChars) {
    let corte = resto.lastIndexOf(' ', maxChars);
    if (corte <= Math.floor(maxChars * 0.4)) {
      corte = maxChars;
    }
    linhas.push(resto.slice(0, corte).trimEnd());
    resto = resto.slice(corte).trimStart();
  }
  if (resto) linhas.push(resto);
  return linhas.length ? linhas : [''];
}

/** Extrai imagem raster válida (PNG/JPEG/WEBP) rejeitando SVG, vazio e placeholders curtos. */
export function extrairImagemRaster(valor) {
  if (typeof valor !== 'string') return null;
  const trimmed = valor.trim();
  if (!trimmed) return null;
  const match = DATA_URL_RASTER_RE.exec(trimmed);
  if (match) {
    const mime = match[1].toLowerCase();
    const payload = match[2].replace(/\s+/g, '');
    if (payload.length < 32) return null;
    const formato = mime === 'png' ? 'PNG' : mime === 'webp' ? 'WEBP' : 'JPEG';
    return { dataUrl: `data:image/${mime === 'jpg' ? 'jpeg' : mime};base64,${payload}`, formato };
  }
  // Fallback para base64 cru de PNG/JPEG/WEBP sem prefixo data URL
  const cru = trimmed.replace(/\s+/g, '');
  if (cru.length >= 32 && /^[A-Za-z0-9+/=]+$/.test(cru)) {
    if (cru.startsWith('iVBOR')) {
      return { dataUrl: `data:image/png;base64,${cru}`, formato: 'PNG' };
    }
    if (cru.startsWith('/9j/')) {
      return { dataUrl: `data:image/jpeg;base64,${cru}`, formato: 'JPEG' };
    }
    if (cru.startsWith('UklGR')) {
      return { dataUrl: `data:image/webp;base64,${cru}`, formato: 'WEBP' };
    }
  }
  return null;
}

/** Resolve data URL raster imediatamente ou tenta converter URL HTTP/HTTPS/blob via canvas com timeout. */
export async function resolverImagemParaPdf(valor, timeoutMs = 3000) {
  const direta = extrairImagemRaster(valor);
  if (direta) return direta;
  if (typeof valor !== 'string') return null;
  const url = valor.trim();
  if (!URL_EXTERNA_OU_BLOB_RE.test(url)) return null;
  if (typeof Image === 'undefined' || typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    let finalizado = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const encerrar = (resultado) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(resultado);
    };
    const timer = setTimeout(() => encerrar(null), timeoutMs);
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        encerrar(null);
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          encerrar(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const converted = extrairImagemRaster(canvas.toDataURL('image/jpeg', 0.9));
        canvas.width = 0;
        canvas.height = 0;
        encerrar(converted);
      } catch {
        encerrar(null);
      }
    };
    img.onerror = () => encerrar(null);
    img.src = url;
  });
}

/** Limites das imagens embutidas no PDF: bastam para a impressão e mantêm o arquivo leve para WhatsApp/4G. */
export const LIMITE_ASSINATURA_PDF = { maxLado: 1200, qualidade: 0.9 };
export const LIMITE_SELFIE_PDF = { maxLado: 800, qualidade: 0.82 };

function dataUrlParaBlob(dataUrl) {
  const virgula = dataUrl.indexOf(',');
  const mime = /^data:([^;,]+)/i.exec(dataUrl)?.[1] || 'image/png';
  const binario = atob(dataUrl.slice(virgula + 1));
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/**
 * Reduz a imagem ao tamanho que o PDF de fato usa e a entrega em JPEG sobre fundo branco.
 * A assinatura sai do quadro em PNG com transparência na resolução da tela (num tablet são
 * milhões de pixels) e o jsPDF grava esses pixels sem compressão: era o que deixava um termo
 * simples com vários MB. Em JPEG o arquivo entra no PDF como está.
 * Sem suporte no ambiente, ou em qualquer falha, devolve a imagem original.
 */
export async function reduzirImagemParaPdf(imagem, { maxLado = 1200, qualidade = 0.85 } = {}) {
  if (!imagem?.dataUrl) return imagem ?? null;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return imagem;
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(dataUrlParaBlob(imagem.dataUrl));
    const maior = Math.max(bitmap.width, bitmap.height);
    if (!maior) return imagem;
    const escala = Math.min(1, maxLado / maior);
    if (escala === 1 && imagem.formato === 'JPEG') return imagem;
    const largura = Math.max(1, Math.round(bitmap.width * escala));
    const altura = Math.max(1, Math.round(bitmap.height * escala));
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d');
    if (!ctx) return imagem;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, largura, altura);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, largura, altura);
    const reduzida = extrairImagemRaster(canvas.toDataURL('image/jpeg', qualidade));
    canvas.width = 0;
    canvas.height = 0;
    return reduzida || imagem;
  } catch {
    return imagem;
  } finally {
    bitmap?.close?.();
  }
}

export function formatarDataIsoSeNecessario(valor, fuso, formatarInstanteFn) {
  if (valor == null) return '';
  const texto = String(valor).trim();
  if (!texto) return '';
  if (/^\d{4}-\d{2}-\d{2}T/.test(texto) && typeof formatarInstanteFn === 'function') {
    const formatado = formatarInstanteFn(texto, fuso, opcoesDeInstanteComHora());
    return formatado || texto;
  }
  return texto;
}
