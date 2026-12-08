/**
 * Imagem para baixar da galeria: 1 ou 2 fotos, com a marca d'água fixa da clínica e da Esteli.
 * A foto original (R2) nunca muda: tudo é desenhado num canvas no navegador.
 * Decisões do Johnn (08/12): marca sempre com logo + nome da clínica e símbolo + nome do sistema, sem opção;
 * o sistema agora é ESTELI (Marcellus, caixa alta, símbolo de 3 nós); clínica no canto superior esquerdo.
 */

export const FORMATOS_EXPORTACAO = [
  { id: '1:1', rotulo: 'Feed 1:1', w: 1080, h: 1080 },
  { id: '4:5', rotulo: 'Retrato 4:5', w: 1080, h: 1350 },
  { id: '9:16', rotulo: 'Stories 9:16', w: 1080, h: 1920 },
];
export const formatoPorId = (id) => FORMATOS_EXPORTACAO.find((f) => f.id === id) || FORMATOS_EXPORTACAO[1];

const VAO = 8;

/** Células das fotos: 1 foto ocupa tudo; 2 fotos lado a lado (empilhadas no 9:16). */
export function celulas(formatoId, quantidade) {
  const { w, h } = formatoPorId(formatoId);
  if (quantidade < 2) return [{ x: 0, y: 0, w, h }];
  if (formatoId === '9:16') {
    const ch = (h - VAO) / 2;
    return [{ x: 0, y: 0, w, h: ch }, { x: 0, y: ch + VAO, w, h: ch }];
  }
  const cw = (w - VAO) / 2;
  return [{ x: 0, y: 0, w: cw, h }, { x: cw + VAO, y: 0, w: cw, h }];
}

/**
 * Onde desenhar a imagem na célula: cobre a célula (como object-cover), depois aplica o zoom em volta do centro
 * e o deslocamento (fração da célula), igual ao que a pessoa ajustou na comparação.
 */
export function retanguloCover(imgW, imgH, cel, ajuste = {}) {
  const z = ajuste.z || 1;
  const escala = Math.max(cel.w / imgW, cel.h / imgH) * z;
  const dw = imgW * escala;
  const dh = imgH * escala;
  return {
    dx: cel.x + (cel.w - dw) / 2 + (ajuste.x || 0) * cel.w,
    dy: cel.y + (cel.h - dh) / 2 + (ajuste.y || 0) * cel.h,
    dw,
    dh,
  };
}

/** Unidade de desenho: tudo é medido numa imagem de 1080 de largura e escala junto. */
export const unidade = (W) => W / 1080;

/** Pílula da Esteli: canto inferior direito, dentro da imagem. `larguraTexto` = largura medida de "ESTELI". */
export function caixaEsteli(W, H, larguraTexto) {
  const u = unidade(W);
  const eh = 60 * u;
  const largura = eh * 0.82 + larguraTexto + 52 * u;
  const altura = eh + 30 * u;
  return { u, eh, x: W - largura - 40 * u, y: H - altura - 40 * u, largura, altura };
}

export function iniciaisDaClinica(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÀ-Ú]/.test(p));
  const ini = partes.slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return ini || 'C';
}

export function nomeDoArquivo(nomePaciente, quantidade, formatoId) {
  const primeiro = String(nomePaciente || 'paciente').trim().split(/\s+/)[0]
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'paciente';
  return `${primeiro}-${quantidade > 1 ? 'antes-depois' : 'foto'}-${String(formatoId).replace(':', 'x')}.png`;
}

/** Carrega um Blob como imagem (mesma origem: o canvas não fica “sujo”). */
export function carregarImagemDeBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ img, liberar: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Imagem inválida'));
    };
    img.src = url;
  });
}

/** Logo da clínica para o canvas; null se não der para usar sem sujar o canvas (fica o círculo com as iniciais). */
export function carregarLogo(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!/^(data|blob):/.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function retanguloArredondado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Símbolo da Esteli (3 nós, o mesmo desenho do símbolo atual), na altura `h`. */
function desenharSimbolo(ctx, x, y, h) {
  const k = h / 29;
  const X = (v) => x + (v - 8.5) * k;
  const Y = (v) => y + (v - 1.5) * k;
  ctx.save();
  ctx.lineWidth = 2.6 * k;
  ctx.strokeStyle = '#0f5132';
  ctx.beginPath();
  ctx.moveTo(X(16), Y(8));
  ctx.lineTo(X(16), Y(24));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(16), Y(8), 5 * k, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0d7a5f';
  ctx.beginPath();
  ctx.arc(X(16), Y(16), 6 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a2e23';
  ctx.beginPath();
  ctx.arc(X(16), Y(24), 5 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Letra da marca: Marcellus, caixa alta, com espaçamento. */
function fonteEsteli(ctx, h) {
  ctx.font = `${Math.round(h * 0.5)}px Marcellus, Georgia, serif`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(h * 0.09)}px`;
}

function larguraEsteli(ctx, h) {
  ctx.save();
  fonteEsteli(ctx, h);
  const w = ctx.measureText('ESTELI').width;
  ctx.restore();
  return w;
}

/** Esteli assinando embaixo à direita, numa pílula clara e discreta. */
function desenharEsteli(ctx, W, H) {
  const u = unidade(W);
  const { eh, x, y, largura, altura } = caixaEsteli(W, H, larguraEsteli(ctx, 60 * u));
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 18 * u;
  retanguloArredondado(ctx, x, y, largura, altura, altura / 2);
  ctx.fill();
  ctx.restore();
  const sx = x + 26 * u;
  const sy = y + 15 * u;
  desenharSimbolo(ctx, sx, sy, eh);
  ctx.save();
  fonteEsteli(ctx, eh);
  ctx.fillStyle = '#0a2e23';
  ctx.textBaseline = 'middle';
  ctx.fillText('ESTELI', sx + eh * 0.82, sy + eh * 0.53);
  ctx.restore();
}

/** Clínica em destaque no alto à esquerda: logo (ou iniciais) + nome, sobre um degradê escuro suave. */
function desenharClinica(ctx, W, clinica) {
  const u = unidade(W);
  const g = ctx.createLinearGradient(0, 0, 0, 300 * u);
  g.addColorStop(0, 'rgba(6,22,19,0.62)');
  g.addColorStop(1, 'rgba(6,22,19,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 300 * u);
  const h = 104 * u;
  const x = 48 * u;
  const y = 44 * u;
  const r = h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 16 * u;
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.fillStyle = clinica?.logo ? '#ffffff' : '#0f766e';
  ctx.fill();
  ctx.restore();
  if (clinica?.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + r, y + r, r * 0.86, 0, Math.PI * 2);
    ctx.clip();
    const lado = r * 1.6;
    const nw = clinica.logo.naturalWidth || lado;
    const nh = clinica.logo.naturalHeight || lado;
    const esc = Math.min(lado / nw, lado / nh);
    ctx.drawImage(clinica.logo, x + r - (nw * esc) / 2, y + r - (nh * esc) / 2, nw * esc, nh * esc);
    ctx.restore();
  } else {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = h * 0.045;
    ctx.beginPath();
    ctx.arc(x + r, y + r, r * 0.84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.round(h * 0.42)}px "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(iniciaisDaClinica(clinica?.nome), x + r, y + r * 1.04);
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 16 * u;
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.round(h * 0.5)}px "Cormorant Garamond", Georgia, serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(String(clinica?.nome || 'Clínica'), x + h * 1.26, y + r * 1.02, W - (x + h * 1.26) - 48 * u);
  ctx.restore();
}

/**
 * "ANTES" / "DEPOIS" em Marcellus com a data, no pé de cada foto, sobre um degradê.
 * À direita na 2ª foto lado a lado, e aí sobe para não ficar sob a pílula da Esteli.
 */
function desenharLegenda(ctx, foto, cel, W, { direita, sobe }) {
  const u = unidade(W);
  const fundo = cel.y + cel.h;
  const gh = 230 * u;
  ctx.save();
  const g = ctx.createLinearGradient(0, fundo - gh, 0, fundo);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = g;
  ctx.fillRect(cel.x, fundo - gh, cel.w, gh);
  const bx = direita ? cel.x + cel.w - 40 * u : cel.x + 40 * u;
  const dy = sobe ? 118 * u : 0;
  ctx.textAlign = direita ? 'right' : 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(46 * u)}px Marcellus, Georgia, serif`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(8 * u)}px`;
  ctx.fillText(String(foto.titulo || '').toUpperCase(), bx, fundo - 80 * u - dy);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.font = `500 ${Math.round(28 * u)}px Inter, Arial, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(String(foto.data || ''), bx, fundo - 38 * u - dy);
  ctx.restore();
}

/** Espera as letras da marca antes de desenhar (sem elas o canvas cai na letra de reserva). */
export async function carregarFontesDaMarca() {
  try {
    if (typeof document === 'undefined' || !document.fonts?.load) return;
    await Promise.all([
      document.fonts.load('40px Marcellus'),
      document.fonts.load('600 40px "Cormorant Garamond"'),
      document.fonts.load('500 28px Inter'),
    ]);
  } catch {
    /* segue com a letra de reserva */
  }
}

/**
 * Marca d'água fixa (decisão do Johnn, 08/12): clínica no alto à esquerda e Esteli embaixo à direita.
 * @param {{ fotos: { img: HTMLImageElement, titulo: string, data: string, ajuste?: {z:number,x:number,y:number} }[],
 *   formato: string, rotulos: boolean, clinica: { nome: string, logo: HTMLImageElement|null } }} p
 * @returns {HTMLCanvasElement}
 */
export function montarCanvas({ fotos, formato, rotulos, clinica }) {
  const { w: W, h: H } = formatoPorId(formato);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  celulas(formato, fotos.length).forEach((cel, i) => {
    const f = fotos[i];
    if (!f?.img) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cel.x, cel.y, cel.w, cel.h);
    ctx.clip();
    ctx.fillStyle = '#111827';
    ctx.fillRect(cel.x, cel.y, cel.w, cel.h);
    const r = retanguloCover(f.img.naturalWidth, f.img.naturalHeight, cel, f.ajuste);
    ctx.drawImage(f.img, r.dx, r.dy, r.dw, r.dh);
    ctx.restore();
  });
  if (rotulos) {
    celulas(formato, fotos.length).forEach((cel, i) => {
      if (!fotos[i]?.img) return;
      const direita = i === 1 && formato !== '9:16';
      desenharLegenda(ctx, fotos[i], cel, W, { direita, sobe: direita });
    });
  }
  desenharClinica(ctx, W, clinica);
  desenharEsteli(ctx, W, H);
  return canvas;
}

export function canvasParaBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), 'image/png');
  });
}
