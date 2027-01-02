import { marcacoesApiToOverlayPontos } from '../../journey/mapeamento/mapaMarcacoesOverlayUtils.js';

/**
 * Regras puras da aba Galeria do perfil do paciente (card 322).
 * Entrada: itens de `normalizePacienteGaleriaResponse` (GET /api/v1/pacientes/{id}/galeria).
 */
import { GALERIA_CATEGORIA, itemDataReferenciaISO } from '../../../utils/pacienteGaleria.js';
import { diferencaDias, formatarDataCalendario, somarDias } from '../../../utils/datasClinica.js';

/** De onde a foto veio: a consulta de avaliação, o procedimento ou o retorno. */
export const ORIGENS_GALERIA = [
  { id: 'tudo', rotulo: 'Todas as origens' },
  { id: 'avaliacao', rotulo: 'Avaliação' },
  { id: 'procedimento', rotulo: 'Procedimento' },
  { id: 'retorno', rotulo: 'Retorno', sub: 'retorno de um procedimento' },
  { id: 'outro', rotulo: 'Outras', sub: 'foto sem atendimento ligado' },
];

/**
 * Tipos de foto do filtro, na ordem. São os tipos que o banco tem (tb_tipo_foto: ANTES, POS_IMEDIATO, DEPOIS, MAPA,
 * AVALIACAO/PLANEJAMENTO, PRODUTO_ETIQUETA, MODELO) mais "Outras". Toda foto cai em exatamente um: a soma dá o total.
 * O menu mostra só os que têm foto.
 */
export const TIPOS_GALERIA = [
  { id: 'antes', rotulo: 'Antes' },
  { id: 'pos_imediato', rotulo: 'Pós-imediato' },
  { id: 'depois', rotulo: 'Depois' },
  { id: 'mapa', rotulo: 'Mapa' },
  { id: 'avaliacao', rotulo: 'Avaliação' },
  { id: 'produto_etiqueta', rotulo: 'Produto / etiqueta' },
  { id: 'modelo', rotulo: 'Modelo' },
  { id: 'outro', rotulo: 'Outras' },
];

/** Rótulo do momento na foto (selo da grade, legenda da comparação e da imagem baixada). */
export const ROTULO_MOMENTO = {
  antes: 'Antes',
  pos_imediato: 'Pós-imediato',
  depois: 'Depois',
  avaliacao: 'Avaliação',
  mapa: 'Mapa',
  produto_etiqueta: 'Produto',
  modelo: 'Modelo',
  outro: 'Foto',
};

const ROTULO_MAPA = { avaliacao: 'Mapa de avaliação', procedimento: 'Mapa do procedimento', retorno: 'Mapa do retorno' };

export const PERIODOS_GALERIA = [
  { id: 'tudo', rotulo: 'Todo o período' },
  { id: '30d', rotulo: 'Últimos 30 dias' },
  { id: '3m', rotulo: 'Últimos 3 meses' },
  { id: '12m', rotulo: 'Últimos 12 meses' },
];

export const FILTROS_GALERIA_INICIAIS = {
  origem: 'tudo',
  procedimentos: [],
  tipo: null,
  plano: 'todos',
  periodo: 'tudo',
};

export const temMarcacoes = (f) => Boolean(f?.mapaOverlay?.marcacoes?.length);
const tipoMapa = (f) => String(f?.mapaOverlay?.tipoMapaCodigo || '').toLowerCase();

/**
 * Momento da foto. A categoria gravada vence: um "Antes" com pontos continua "Antes" (na v1 virava mapa
 * e sumia do filtro). Só é "mapa" a foto gravada como mapa, ou a sem categoria que traz o mapa junto.
 */
export function momentoDaFoto(f) {
  const c = f?.categoria;
  if (c === GALERIA_CATEGORIA.ANTES) return 'antes';
  if (c === GALERIA_CATEGORIA.POS_IMEDIATO) return 'pos_imediato';
  if (c === GALERIA_CATEGORIA.DEPOIS) return 'depois';
  if (c === GALERIA_CATEGORIA.MAPA || temMarcacoes(f) || tipoMapa(f)) return 'mapa';
  if (c === GALERIA_CATEGORIA.AVALIACAO || c === GALERIA_CATEGORIA.PLANEJAMENTO) return 'avaliacao';
  if (c === GALERIA_CATEGORIA.PRODUTO_ETIQUETA) return 'produto_etiqueta';
  if (c === GALERIA_CATEGORIA.MODELO) return 'modelo';
  return 'outro';
}

/**
 * Origem da foto: avaliação, procedimento ou retorno de um procedimento.
 * Retorno = o procedimento da foto tem procedimento de origem (vale para foto comum, não só mapa) ou o mapa é de retorno.
 */
export function origemDaFoto(f) {
  const t = tipoMapa(f);
  if (t === 'avaliacao') return 'avaliacao';
  if (f?.procedimentoFeitoOrigemId || t === 'retorno') return 'retorno';
  if (t === 'procedimento') return 'procedimento';
  const c = f?.categoria;
  if (c === GALERIA_CATEGORIA.AVALIACAO || c === GALERIA_CATEGORIA.PLANEJAMENTO) return 'avaliacao';
  if (f?.procedimentoFeitoId || f?.nomeProcedimento) return 'procedimento';
  return 'outro';
}

/** Rótulo curto do selo da foto: "Mapa de avaliação" para mapas, o momento para o resto. */
export const rotuloCurtoDaFoto = (f) => (f.momento === 'mapa' ? ROTULO_MAPA[tipoMapa(f)] || 'Mapa' : ROTULO_MOMENTO[f.momento] || 'Foto');

const nomeLimpo = (s) => (typeof s === 'string' ? s.trim() : '');

/** Procedimentos da foto, com a cor do mapa: o da foto e os do mapa (uma foto de mapa pode ter vários). */
export function procedimentosDaFoto(f) {
  const mapa = new Map();
  (f?.mapaOverlay?.procedimentos || []).forEach((p) => {
    const nome = nomeLimpo(p?.catalogoNome) || nomeLimpo(p?.nome) || nomeLimpo(p?.nomeProcedimento);
    if (nome && !mapa.has(nome)) mapa.set(nome, p?.corHex || p?.cor || null);
  });
  const proprio = nomeLimpo(f?.nomeProcedimento);
  if (proprio && !mapa.has(proprio)) mapa.set(proprio, null);
  return [...mapa.entries()].map(([nome, cor]) => ({ nome, cor }));
}

/** Itens enriquecidos com dia, momento, origem e procedimentos, do mais recente ao mais antigo. */
export function prepararFotos(itens, fuso) {
  return (Array.isArray(itens) ? itens : [])
    .map((f) => {
      const procs = procedimentosDaFoto(f);
      return { ...f, dia: itemDataReferenciaISO(f, fuso), momento: momentoDaFoto(f), origem: origemDaFoto(f), procs, nomesProcs: procs.map((p) => p.nome) };
    })
    .filter((f) => f.dia)
    .sort((a, b) => (a.dia === b.dia ? String(b.createdAt || '').localeCompare(String(a.createdAt || '')) : b.dia.localeCompare(a.dia)));
}

function dentroDoPeriodo(f, periodo, hojeIso) {
  if (periodo === 'tudo' || !hojeIso) return true;
  const limite = somarDias(hojeIso, periodo === '30d' ? -30 : periodo === '3m' ? -92 : -366);
  return !limite || f.dia >= limite;
}

/**
 * Passa nos filtros? `ignorar` deixa um filtro de fora (para contar quantas fotos cada opção daria).
 * Procedimentos: vários juntos valem como "qualquer um deles".
 */
export function passaNosFiltros(f, filtros, hojeIso, ignorar = '') {
  if (ignorar !== 'origem' && filtros.origem !== 'tudo' && f.origem !== filtros.origem) return false;
  if (ignorar !== 'procedimentos' && filtros.procedimentos.length && !f.nomesProcs.some((n) => filtros.procedimentos.includes(n))) return false;
  if (ignorar !== 'tipo' && filtros.tipo && f.momento !== filtros.tipo) return false;
  if (ignorar !== 'plano' && filtros.plano !== 'todos') {
    if (filtros.plano === 'sem' ? Boolean(f.planejamentoId) : f.planejamentoId !== filtros.plano) return false;
  }
  if (ignorar !== 'periodo' && !dentroDoPeriodo(f, filtros.periodo, hojeIso)) return false;
  return true;
}

export const contarFiltros = (fl) =>
  (fl.origem !== 'tudo') + fl.procedimentos.length + Boolean(fl.tipo) + (fl.plano !== 'todos') + (fl.periodo !== 'tudo');

/** Nome do plano como a aba Planos mostra: a observação, ou "Plano iniciado em …". */
export function rotuloDoPlano(plano, fuso) {
  const obs = nomeLimpo(plano?.observacao);
  if (obs) return obs.length > 40 ? `${obs.slice(0, 40)}…` : obs;
  const dia = plano?.criadoEm ? itemDataReferenciaISO({ createdAt: plano.criadoEm }, fuso) : null;
  return dia ? `Plano iniciado em ${formatarDataCalendario(dia)}` : 'Plano de tratamento';
}

const STATUS_PLANO = { ativo: 'em andamento', concluido: 'concluído', encerrado: 'encerrado', cancelado: 'encerrado' };

/**
 * Planos que têm foto, do mais recente ao mais antigo, com nome e situação vindos da lista de planos
 * (quando ela não carregou, o nome vira a data da primeira foto).
 */
export function planosDasFotos(fotos, planos = [], fuso) {
  const porId = new Map((Array.isArray(planos) ? planos : []).map((p) => [String(p.planejamentoId ?? p.id), p]));
  const desde = new Map();
  fotos.forEach((f) => {
    if (!f.planejamentoId) return;
    const d = desde.get(f.planejamentoId);
    if (!d || f.dia < d) desde.set(f.planejamentoId, f.dia);
  });
  return [...desde.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .map(([id, dia]) => {
      const p = porId.get(String(id));
      return {
        id,
        rotulo: p ? rotuloDoPlano(p, fuso) : `Plano · fotos desde ${formatarDataCalendario(dia)}`,
        situacao: p ? STATUS_PLANO[String(p.statusCodigo || '').toLowerCase()] || '' : '',
      };
    });
}

/** Procedimentos com cor (a primeira cor que aparecer), em ordem alfabética. */
export function procedimentosDasFotos(fotos) {
  const cor = new Map();
  fotos.forEach((f) => f.procs.forEach((p) => {
    if (!cor.has(p.nome) || (!cor.get(p.nome) && p.cor)) cor.set(p.nome, p.cor);
  }));
  return [...cor.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([nome, c]) => ({ nome, cor: c || '#00a88e' }));
}

const ROTULO_ORIGEM_DIA = { avaliacao: 'Avaliação', procedimento: 'Procedimento', retorno: 'Retorno' };

/** Um dia de atendimento = um grupo; o cabeçalho diz o que foi feito e cada plano do dia (ou "Sem plano" se nenhuma foto é de plano). */
export function agruparPorDia(fotos) {
  const grupos = new Map();
  fotos.forEach((f) => {
    if (!grupos.has(f.dia)) grupos.set(f.dia, []);
    grupos.get(f.dia).push(f);
  });
  return [...grupos.entries()].map(([dia, lista]) => ({
    dia,
    fotos: lista,
    origens: [...new Set(lista.map((f) => ROTULO_ORIGEM_DIA[f.origem]).filter(Boolean))],
    procedimentos: [...new Set(lista.flatMap((f) => f.nomesProcs))],
    planos: [...new Set(lista.map((f) => f.planejamentoId).filter(Boolean))],
    // "Sem plano" no cabeçalho só quando NENHUMA foto do dia é de plano; no dia misto, a marca vai em cada foto
    temSemPlano: lista.every((f) => !f.planejamentoId),
    misto: lista.some((f) => f.planejamentoId) && lista.some((f) => !f.planejamentoId),
  }));
}

/**
 * Comparações sugeridas: UMA por procedimento, a mais recente. Para cada procedimento, o Depois/Pós-imediato mais
 * recente que tem um Antes do mesmo procedimento e do mesmo plano (ou ambos sem plano), até 60 dias antes.
 * Quando o mesmo par de fotos serve a vários procedimentos do atendimento, vira uma sugestão só, com os nomes juntos.
 * As vezes anteriores do procedimento ficam para o botão Comparar.
 */
export function paresSugeridos(fotos, limite = 6) {
  const pares = new Map();
  const resolvidos = new Set();
  fotos
    .filter((f) => f.momento === 'depois' || f.momento === 'pos_imediato')
    .forEach((d) => {
      d.nomesProcs.forEach((nome) => {
        if (resolvidos.has(nome)) return;
        const antes = fotos
          .filter(
            (a) =>
              a.momento === 'antes' &&
              a.nomesProcs.includes(nome) &&
              (a.planejamentoId || null) === (d.planejamentoId || null) &&
              a.dia <= d.dia &&
              diferencaDias(a.dia, d.dia) <= 60,
          )
          .sort((x, y) => y.dia.localeCompare(x.dia))[0];
        if (!antes) return;
        resolvidos.add(nome);
        const chave = `${antes.id}|${d.id}`;
        if (!pares.has(chave)) pares.set(chave, { antes, depois: d, procedimentos: [] });
        pares.get(chave).procedimentos.push(nome);
      });
    });
  return [...pares.values()].slice(0, limite).map((p) => ({ ...p, procedimento: p.procedimentos.join(' + ') }));
}

const PESO_NO_DIA = { antes: 0, pos_imediato: 2, depois: 2 };
const pesoNoDia = (f) => PESO_NO_DIA[f.momento] ?? 1;

/** Ordem de comparação: a mais antiga primeiro; no mesmo dia, o "Antes" vem primeiro e depois vale a hora do registro. */
export const ordenarParaComparar = (a, b) => {
  const ordem =
    a.dia.localeCompare(b.dia) ||
    pesoNoDia(a) - pesoNoDia(b) ||
    String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  return ordem <= 0 ? [a, b] : [b, a];
};

/** Rótulo que vai na foto exportada e na comparação: "Antes · 12/03/2026". */
export const rotuloDaFoto = (f) => `${ROTULO_MOMENTO[f.momento] || 'Foto'} · ${formatarDataCalendario(f.dia)}`;

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;

/** Limita zoom e deslocamento (fração do quadro) para a foto continuar cobrindo o quadro inteiro. */
export function limitarAjuste({ z, x, y }) {
  const zz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(z) || 1));
  const lim = (zz - 1) / 2;
  const c = (v) => Math.min(lim, Math.max(-lim, Number(v) || 0)) + 0;
  return { z: zz, x: c(x), y: c(y) };
}

/**
 * Converte o estado do zoom (pixels, origem no canto) no ajuste da imagem baixada:
 * zoom em volta do centro + deslocamento como fração do quadro (marcaDagua.retanguloCover).
 */
export function estadoParaAjuste({ scale, positionX, positionY }, largura, altura) {
  if (!largura || !altura) return { z: 1, x: 0, y: 0 };
  return limitarAjuste({
    z: scale,
    x: (positionX + ((scale - 1) * largura) / 2) / largura,
    y: (positionY + ((scale - 1) * altura) / 2) / altura,
  });
}

/** Pontos do mapa da foto, no mesmo formato que a tela usa (MapaMarcacoesOverlay). */
export function pontosDaFoto(foto) {
  const o = foto?.mapaOverlay;
  if (!o) return [];
  const lista = o.marcacoes || o.pontos || (Array.isArray(o) ? o : []);
  return marcacoesApiToOverlayPontos(lista, o.procedimentos || o.procedimentosMapeados || []);
}


/**
 * Escala para a foto girada continuar cobrindo o quadro inteiro (sem canto vazio), em quadro de proporção l × a.
 * Mesma conta da imagem baixada (marcaDagua.transformacaoDaFoto), aplicada ao quadro da tela.
 */
export function escalaParaCobrir(graus, l = 4, a = 5) {
  const r = ((Number(graus) || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  return Math.max((l * c + a * s) / l, (l * s + a * c) / a);
}

export const GIRO_INICIAL = { giro: 0, inclina: 0 };

/** Proporção (largura ÷ altura) do quadro da comparação quando a foto ainda não carregou. */
export const PROPORCAO_PADRAO = 4 / 5;
const PROPORCAO_MIN = 9 / 16;
const PROPORCAO_MAX = 16 / 9;

/** Proporção da foto, presa entre 9:16 (em pé) e 16:9 (deitada); sem medida, usa a padrão. */
export function proporcaoDoQuadro(largura, altura) {
  const r = Number(largura) / Number(altura);
  if (!Number.isFinite(r) || r <= 0) return PROPORCAO_PADRAO;
  return Math.min(PROPORCAO_MAX, Math.max(PROPORCAO_MIN, r));
}

/**
 * Tamanho dos quadros da comparação para o espaço que sobra na tela (largura × altura do palco).
 * Os dois quadros saem SEMPRE com o mesmo tamanho e na proporção pedida: a foto nunca estica.
 * Em "lado", escolhe entre lado a lado e empilhado o arranjo que deixa a foto maior.
 * @returns {{ w: number, h: number, empilhar: boolean, vao: number } | null}
 */
export function calcularQuadros(largura, altura, proporcao = PROPORCAO_PADRAO, modo = 'lado') {
  const W = Math.floor(Number(largura) || 0);
  const H = Math.floor(Number(altura) || 0);
  if (W < 40 || H < 40) return null;
  const r = proporcao > 0 ? proporcao : PROPORCAO_PADRAO;
  const vao = W < 640 ? 6 : W < 1024 ? 14 : 24;
  const fecha = (w, empilhar) => {
    const l = Math.max(1, Math.floor(w));
    return { w: l, h: Math.max(1, Math.round(l / r)), empilhar, vao };
  };
  if (modo !== 'lado') return fecha(Math.min(W, H * r), false);
  const lado = Math.min((W - vao) / 2, H * r);
  const pilha = Math.min(W, ((H - vao) / 2) * r);
  // só empilha quando a foto ganha tamanho de verdade; no empate, lado a lado compara melhor
  return pilha > lado * 1.05 ? fecha(pilha, true) : fecha(lado, false);
}
