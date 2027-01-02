import { unidadeDoProcedimento } from '../../../utils/unidadeDoProcedimento.js';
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

/** Ângulo total da foto em graus: giro de 90 em 90 + endireitar fino. */
export const anguloDoAjuste = (ajuste = {}) => (Number(ajuste.giro) || 0) + (Number(ajuste.inclina) || 0);

/**
 * Como a foto entra na célula com giro e endireitar: a menor escala em que a foto girada ainda cobre a célula
 * inteira (sem canto vazio), vezes o zoom; centro na célula + deslocamento. Sem giro, é igual a retanguloCover.
 * `mapear(px, py)` leva um ponto da foto (em %) para o canvas, para os pontos do mapa acompanharem.
 */
export function transformacaoDaFoto(imgW, imgH, cel, ajuste = {}) {
  const ang = (anguloDoAjuste(ajuste) * Math.PI) / 180;
  const c = Math.abs(Math.cos(ang));
  const sn = Math.abs(Math.sin(ang));
  const base = Math.max((cel.w * c + cel.h * sn) / imgW, (cel.w * sn + cel.h * c) / imgH);
  const escala = base * (ajuste.z || 1);
  const cx = cel.x + cel.w / 2 + (ajuste.x || 0) * cel.w;
  const cy = cel.y + cel.h / 2 + (ajuste.y || 0) * cel.h;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const mapear = (px, py) => {
    const u = (Number(px) / 100 - 0.5) * imgW * escala;
    const v = (Number(py) / 100 - 0.5) * imgH * escala;
    return { x: cx + u * cos - v * sin, y: cy + u * sin + v * cos };
  };
  return { ang, escala, cx, cy, dw: imgW * escala, dh: imgH * escala, mapear };
}

/** Unidade de desenho: tudo é medido numa imagem de 1080 de largura e escala junto. */
export const unidade = (W) => W / 1080;

/**
 * Pílula da Esteli, embaixo, dentro da imagem. `larguraTexto` = largura medida de "ESTELI".
 * No canto direito; com duas fotos lado a lado vai para o centro, sobre a divisória, para o ANTES e o DEPOIS
 * ficarem na mesma altura, um em cada ponta.
 */
export function caixaEsteli(W, H, larguraTexto, { centro = false } = {}) {
  const u = unidade(W);
  const eh = 60 * u;
  const largura = eh * 0.82 + larguraTexto + 52 * u;
  const altura = eh + 30 * u;
  return { u, eh, x: centro ? (W - largura) / 2 : W - largura - 40 * u, y: H - altura - 40 * u, largura, altura };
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

function imagemOuNada(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Logo da clínica para o canvas; null se não der para usar sem sujar o canvas (fica o círculo com as iniciais).
 * O cabeçalho mostra o mesmo endereço num <img> comum e o navegador guarda essa resposta sem a liberação de
 * CORS. Pedir a imagem "com CORS" reaproveitaria a cópia guardada e falharia; por isso o logo é baixado à
 * parte (sem usar o que está guardado) e desenhado a partir do arquivo baixado.
 */
export function carregarLogo(src) {
  if (!src) return Promise.resolve(null);
  if (/^(data|blob):/.test(src)) return imagemOuNada(src);
  return fetch(src, { cache: 'no-store' })
    .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`[HTTP ${res.status}]`))))
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      return imagemOuNada(url).finally(() => URL.revokeObjectURL(url));
    })
    .catch(() => null);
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
function desenharEsteli(ctx, W, H, centro) {
  const u = unidade(W);
  const { eh, x, y, largura, altura } = caixaEsteli(W, H, larguraEsteli(ctx, 60 * u), { centro });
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
 * "ANTES" / "DEPOIS" em Marcellus com a data, no pé de cada foto, sobre um degradê, sempre na mesma altura.
 * Na 2ª foto lado a lado fica à direita (espelho do ANTES); a Esteli fica no centro, entre as duas.
 */
function desenharLegenda(ctx, foto, cel, W, { direita }) {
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
  ctx.textAlign = direita ? 'right' : 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(46 * u)}px Marcellus, Georgia, serif`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(8 * u)}px`;
  ctx.fillText(String(foto.titulo || '').toUpperCase(), bx, fundo - 80 * u);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.font = `500 ${Math.round(28 * u)}px Inter, Arial, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(String(foto.data || ''), bx, fundo - 38 * u);
  ctx.restore();
}

/**
 * Pontos de aplicação do mapa sobre a foto exportada: mesma posição (% da foto) e cor da tela, com borda branca.
 * `xy(px, py)` = onde um ponto da foto (em %) cai no canvas (transformacaoDaFoto), com zoom, giro e enquadramento.
 * Com `doses`, a etiqueta da dose (ex.: "4 u") vai acima de cada ponto, na cor do procedimento.
 */
export function desenharMarcacoes(ctx, pontos, xy, W, { doses = false } = {}) {
  if (!Array.isArray(pontos) || !pontos.length) return;
  const u = unidade(W);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  pontos.forEach((p) => {
    if (p.tipoGeometria !== 'traco' || !(p.vertices?.length > 1)) return;
    const pts = p.vertices.map((v) => xy(v.posX ?? v.x, v.posY ?? v.y));
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 9 * u;
    ctx.stroke();
    ctx.strokeStyle = p.cor || '#3b82f6';
    ctx.lineWidth = 5 * u;
    ctx.stroke();
  });
  pontos.forEach((p) => {
    const v = p.tipoGeometria === 'traco' && p.vertices?.length ? p.vertices[p.vertices.length - 1] : null;
    const px = v ? v.posX ?? v.x : p.posX ?? p.vertices?.[0]?.posX;
    const py = v ? v.posY ?? v.y : p.posY ?? p.vertices?.[0]?.posY;
    if (px == null || py == null || !Number.isFinite(Number(px)) || !Number.isFinite(Number(py))) return;
    const { x, y } = xy(px, py);
    const t = Math.min(2, Math.max(0.5, Number(p.tamanho) || 1));
    const raio = 12 * t * u;
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 8 * u;
    ctx.beginPath();
    ctx.arc(x, y, raio, 0, Math.PI * 2);
    ctx.fillStyle = p.cor || '#3b82f6';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3.5 * u;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    if (doses && p.quantidade != null && p.quantidade !== '' && Number(p.quantidade) > 0) {
      const texto = `${p.quantidade} ${unidadeDoProcedimento(p.catalogoProcedimentoSaudeId || p.catalogoId, p.unidadeMedida)}`;
      ctx.font = `600 ${Math.round(24 * u)}px Inter, Arial, sans-serif`;
      const tw = ctx.measureText(texto).width;
      const bw = tw + 18 * u;
      const bh = 36 * u;
      const bx = x - bw / 2;
      const by = y - raio - 10 * u - bh;
      ctx.fillStyle = p.cor || '#3b82f6';
      retanguloArredondado(ctx, bx, by, bw, bh, 8 * u);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(texto, x, by + bh / 2 + 1 * u);
    }
  });
  ctx.restore();
}

/** Procedimentos dos pontos (nome + cor), na ordem em que aparecem, sem repetir. */
export function legendaDosPontos(pontos) {
  const m = new Map();
  (pontos || []).forEach((p) => {
    const nome = String(p.nomeProcedimento || '').trim();
    if (nome && !m.has(nome)) m.set(nome, p.cor || '#3b82f6');
  });
  return [...m.entries()].map(([nome, cor]) => ({ nome, cor }));
}

/** Legenda das cores dos pontos, embaixo à esquerda (acima do momento e da data, se houver). Até 4 + "mais N". */
function desenharLegendaDosPontos(ctx, itens, W, H, { acimaDe = 0 } = {}) {
  if (!itens.length) return;
  const u = unidade(W);
  const mostrar = itens.length > 4 ? [...itens.slice(0, 3), { nome: `mais ${itens.length - 3}`, cor: null }] : itens;
  const alt = 46 * u;
  const gap = 10 * u;
  const x = 40 * u;
  let y = H - 40 * u - acimaDe - alt;
  ctx.save();
  ctx.font = `600 ${Math.round(24 * u)}px Inter, Arial, sans-serif`;
  ctx.textBaseline = 'middle';
  [...mostrar].reverse().forEach((it) => {
    const maxTexto = W * 0.5;
    const tw = Math.min(ctx.measureText(it.nome).width, maxTexto);
    const largura = (it.cor ? 44 * u : 20 * u) + tw + 20 * u;
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 12 * u;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    retanguloArredondado(ctx, x, y, largura, alt, alt / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (it.cor) {
      ctx.beginPath();
      ctx.arc(x + 24 * u, y + alt / 2, 9 * u, 0, Math.PI * 2);
      ctx.fillStyle = it.cor;
      ctx.fill();
    }
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.fillText(it.nome, x + (it.cor ? 44 * u : 20 * u), y + alt / 2 + 1 * u, maxTexto);
    y -= alt + gap;
  });
  ctx.restore();
}

/**
 * Áreas escondidas (anonimato, Res. CFM 2.336/2023): `desfoque` vira mosaico grosso (some o detalhe, funciona em
 * qualquer navegador) e `tarja` é uma faixa escura. Coordenadas em fração da imagem final (0 a 1).
 */
export function esconderAreas(ctx, areas, W, H) {
  if (!Array.isArray(areas) || !areas.length) return;
  const u = unidade(W);
  areas.forEach((a) => {
    const x = Math.max(0, a.x * W);
    const y = Math.max(0, a.y * H);
    const w = Math.min(W - x, a.w * W);
    const h = Math.min(H - y, a.h * H);
    if (w < 2 || h < 2) return;
    if (a.tipo === 'tarja') {
      ctx.save();
      ctx.fillStyle = '#0b1210';
      retanguloArredondado(ctx, x, y, w, h, Math.min(14 * u, h / 2, w / 2));
      ctx.fill();
      ctx.restore();
      return;
    }
    const bloco = Math.max(28 * u, Math.min(w, h) / 3.5);
    const pw = Math.max(1, Math.round(w / bloco));
    const ph = Math.max(1, Math.round(h / bloco));
    const tmp = document.createElement('canvas');
    tmp.width = pw;
    tmp.height = ph;
    const t = tmp.getContext('2d');
    t.imageSmoothingEnabled = true;
    t.drawImage(ctx.canvas, x, y, w, h, 0, 0, pw, ph);
    ctx.save();
    ctx.beginPath();
    retanguloArredondado(ctx, x, y, w, h, Math.min(14 * u, h / 2, w / 2));
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, pw, ph, x, y, w, h);
    ctx.restore();
  });
}

/** Quebra o texto em até `max` linhas que cabem na largura (a última ganha reticências se sobrar). */
export function quebrarTexto(medir, texto, largura, max = 2) {
  const palavras = String(texto || '').trim().split(/\s+/).filter(Boolean);
  const linhas = [];
  let atual = '';
  palavras.forEach((p) => {
    const teste = atual ? `${atual} ${p}` : p;
    if (medir(teste) <= largura || !atual) atual = teste;
    else {
      linhas.push(atual);
      atual = p;
    }
  });
  if (atual) linhas.push(atual);
  if (linhas.length <= max) return linhas;
  const corte = linhas.slice(0, max);
  let ultima = `${corte[max - 1]} ${linhas.slice(max).join(' ')}`;
  while (ultima.length > 1 && medir(`${ultima}…`) > largura) ultima = ultima.slice(0, -1).trimEnd();
  corte[max - 1] = `${ultima}…`;
  return corte;
}

/** Onde o texto nasce (centro da caixa, em fração da imagem): no alto, ao centro. A pessoa arrasta para onde quiser. */
export const POSICAO_TEXTO_INICIAL = { x: 0.5, y: 0.17 };

/**
 * Caixa do texto na imagem, em pixels, a partir do centro escolhido (fração 0–1). Nunca sai da imagem:
 * o centro é puxado para dentro quando a caixa encostaria na borda.
 */
export function caixaDoTexto(larguraDoTexto, linhas, W, H, pos = POSICAO_TEXTO_INICIAL) {
  const u = unidade(W);
  const w = Math.min(W - 48 * u, larguraDoTexto + 44 * u);
  const h = linhas * 40 * u + 20 * u;
  const margem = 24 * u;
  const dentro = (v, meio, total) => Math.min(Math.max(v, meio + margem), Math.max(meio + margem, total - meio - margem));
  const cx = dentro((Number(pos?.x) || 0) * W, w / 2, W);
  const cy = dentro((Number(pos?.y) || 0) * H, h / 2, H);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/**
 * Texto opcional (ex.: "Toxina · 15 dias · resultados variam") numa faixa escura arredondada, no lugar que a pessoa
 * escolheu arrastando. Devolve a caixa em fração da imagem (para a prévia saber onde pegar), ou null sem texto.
 */
function desenharTexto(ctx, texto, W, H, pos) {
  const t = String(texto || '').trim();
  if (!t) return null;
  const u = unidade(W);
  ctx.save();
  ctx.font = `500 ${Math.round(30 * u)}px Inter, Arial, sans-serif`;
  const linhas = quebrarTexto((x) => ctx.measureText(x).width, t, W - 140 * u, 2);
  const largura = Math.max(...linhas.map((l) => ctx.measureText(l).width));
  const c = caixaDoTexto(largura, linhas.length, W, H, pos);
  ctx.fillStyle = 'rgba(8,20,17,0.55)';
  retanguloArredondado(ctx, c.x, c.y, c.w, c.h, 18 * u);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  linhas.forEach((l, i) => ctx.fillText(l, c.x + c.w / 2, c.y + 10 * u + 20 * u + i * 40 * u + 1 * u, c.w - 30 * u));
  ctx.restore();
  return { x: c.x / W, y: c.y / H, w: c.w / W, h: c.h / H };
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
 * @param {{ fotos: { img: HTMLImageElement, titulo: string, data: string, ajuste?: {z:number,x:number,y:number},
 *   pontos?: object[] }[], formato: string, rotulos: boolean, clinica: { nome: string, logo: HTMLImageElement|null },
 *   marcacoes?: boolean, doses?: boolean, areas?: object[], texto?: string, posTexto?: {x:number,y:number} }} p
 * @returns {HTMLCanvasElement} com `caixaTexto` (fração da imagem) quando há texto
 */
export function montarCanvas({ fotos, formato, rotulos, clinica, marcacoes = false, doses = false, areas = [], texto = '', posTexto = POSICAO_TEXTO_INICIAL }) {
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
    const t = transformacaoDaFoto(f.img.naturalWidth, f.img.naturalHeight, cel, f.ajuste);
    ctx.save();
    ctx.translate(t.cx, t.cy);
    ctx.rotate(t.ang);
    ctx.drawImage(f.img, -t.dw / 2, -t.dh / 2, t.dw, t.dh);
    ctx.restore();
    if (marcacoes) desenharMarcacoes(ctx, f.pontos, t.mapear, W, { doses });
    ctx.restore();
  });
  esconderAreas(ctx, areas, W, H);
  const ladoALado = fotos.length > 1 && formato !== '9:16';
  if (rotulos) {
    celulas(formato, fotos.length).forEach((cel, i) => {
      if (!fotos[i]?.img) return;
      desenharLegenda(ctx, fotos[i], cel, W, { direita: ladoALado && i === 1 });
    });
  }
  if (marcacoes && fotos.length === 1 && fotos[0]?.img) {
    desenharLegendaDosPontos(ctx, legendaDosPontos(fotos[0].pontos), W, H, { acimaDe: rotulos ? 140 * unidade(W) : 0 });
  }
  desenharClinica(ctx, W, clinica);
  desenharEsteli(ctx, W, H, ladoALado);
  canvas.caixaTexto = desenharTexto(ctx, texto, W, H, posTexto);
  return canvas;
}

export function canvasParaBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), 'image/png');
  });
}
