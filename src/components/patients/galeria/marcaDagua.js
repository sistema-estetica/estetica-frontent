/**
 * Imagem para baixar da galeria: 1 ou 2 fotos, com a marca d'água fixa da clínica e do Procedi.
 * A foto original (R2) nunca muda: tudo é desenhado num canvas no navegador.
 * Decisão do Johnn (08/12): marca d'água sempre com logo + nome da clínica e símbolo + nome do Procedi, sem opção.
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

/** Caixa da marca d'água: canto inferior direito, tamanho proporcional à largura. */
export function caixaMarca(W, H) {
  const u = Math.round(W * 0.045);
  const margem = Math.round(W * 0.035);
  const largura = Math.round(W * 0.42);
  const altura = Math.round(u * 2.9);
  return { u, x: W - largura - margem, y: H - altura - margem, largura, altura };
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

/** Símbolo do Procedi (3 nós, mesmo desenho de ProcediSymbol.jsx), na altura `h`. */
function desenharSimboloProcedi(ctx, x, y, h) {
  const k = h / 24;
  const X = (v) => x + (v - 10) * k;
  const Y = (v) => y + (v - 3) * k;
  ctx.save();
  ctx.lineWidth = 2.6 * k;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(X(16), Y(8));
  ctx.lineTo(X(16), Y(24));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(16), Y(8), 5 * k, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#5eead4';
  ctx.beginPath();
  ctx.arc(X(16), Y(16), 6 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(X(16), Y(24), 5 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function desenharMarca(ctx, W, H, clinica) {
  const { u, x, y, largura, altura } = caixaMarca(W, H);
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = 'rgba(15,23,42,0.55)';
  retanguloArredondado(ctx, x, y, largura, altura, u * 0.45);
  ctx.fill();
  ctx.globalAlpha = 0.95;
  const pad = u * 0.35;
  const lado = u * 1.15;
  const lx = x + pad;
  const ly = y + pad;
  if (clinica?.logo) {
    ctx.save();
    retanguloArredondado(ctx, lx, ly, lado, lado, lado * 0.22);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx, ly, lado, lado);
    // logo inteiro (contain), não recortado
    const esc = Math.min(lado / (clinica.logo.naturalWidth || lado), lado / (clinica.logo.naturalHeight || lado));
    const w = (clinica.logo.naturalWidth || lado) * esc;
    const h = (clinica.logo.naturalHeight || lado) * esc;
    ctx.drawImage(clinica.logo, lx + (lado - w) / 2, ly + (lado - h) / 2, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = '#00a88e';
    retanguloArredondado(ctx, lx, ly, lado, lado, lado * 0.22);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(lado * 0.42)}px Inter, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(iniciaisDaClinica(clinica?.nome), lx + lado / 2, ly + lado / 2 + 1);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const tx = lx + lado + pad * 0.9;
  const maxTxt = x + largura - pad - tx;
  ctx.font = `700 ${Math.round(u * 0.62)}px Inter, Arial, sans-serif`;
  ctx.fillText(String(clinica?.nome || 'Clínica'), tx, ly + lado / 2, maxTxt);
  const py = ly + lado + pad * 0.55;
  const ph = u * 0.72;
  desenharSimboloProcedi(ctx, lx + lado / 2 - ph * 0.25, py, ph);
  ctx.font = `600 ${Math.round(u * 0.5)}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText('Procedi', tx, py + ph / 2, maxTxt);
  ctx.restore();
}

function desenharRotulo(ctx, texto, cel, W) {
  const fs = Math.round(W * 0.028);
  ctx.save();
  ctx.font = `700 ${fs}px Inter, Arial, sans-serif`;
  const tw = ctx.measureText(texto).width;
  const px = fs * 0.7;
  const x = cel.x + W * 0.03;
  const y = cel.y + W * 0.03;
  ctx.fillStyle = 'rgba(15,23,42,0.62)';
  retanguloArredondado(ctx, x, y, tw + px * 2, fs * 1.9, fs * 0.95);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, x + px, y + fs * 0.95);
  ctx.restore();
}

/**
 * @param {{ fotos: { img: HTMLImageElement, rotulo: string, ajuste?: {z:number,x:number,y:number} }[],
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
    if (rotulos && f.rotulo) desenharRotulo(ctx, f.rotulo, cel, W);
  });
  desenharMarca(ctx, W, H, clinica);
  return canvas;
}

export function canvasParaBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), 'image/png');
  });
}
