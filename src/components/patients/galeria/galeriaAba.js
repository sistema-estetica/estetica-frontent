/**
 * Regras puras da aba Galeria do perfil do paciente (card 322).
 * Entrada: itens de `normalizePacienteGaleriaResponse` (GET /api/v1/pacientes/{id}/galeria).
 */
import { GALERIA_CATEGORIA, itemDataReferenciaISO } from '../../../utils/pacienteGaleria.js';
import { diferencaDias, formatarDataCalendario, somarDias } from '../../../utils/datasClinica.js';

/** Momentos mostrados nos botões do topo, na ordem. */
export const MOMENTOS_GALERIA = [
  { id: 'antes', rotulo: 'Antes' },
  { id: 'pos_imediato', rotulo: 'Pós-imediato' },
  { id: 'depois', rotulo: 'Depois' },
  { id: 'avaliacao', rotulo: 'Avaliação' },
  { id: 'mapa', rotulo: 'Mapa' },
  { id: 'outro', rotulo: 'Outras' },
];
export const ROTULO_MOMENTO = Object.fromEntries(MOMENTOS_GALERIA.map((m) => [m.id, m.rotulo]));

export const PERIODOS_GALERIA = [
  { id: 'tudo', rotulo: 'Todo o período' },
  { id: '3m', rotulo: 'Últimos 3 meses' },
  { id: '12m', rotulo: 'Últimos 12 meses' },
];

export const FILTROS_GALERIA_INICIAIS = {
  momento: 'todas',
  procedimento: 'todos',
  plano: 'todos',
  periodo: 'tudo',
  marcacoes: true,
};

export const temMarcacoes = (f) => Boolean(f?.mapaOverlay?.marcacoes?.length);

/** Momento da foto (mesma leitura da seção de fotos do prontuário). */
export function momentoDaFoto(f) {
  const c = f?.categoria;
  if (c === GALERIA_CATEGORIA.MAPA || temMarcacoes(f)) return 'mapa';
  if (c === GALERIA_CATEGORIA.ANTES) return 'antes';
  if (c === GALERIA_CATEGORIA.POS_IMEDIATO) return 'pos_imediato';
  if (c === GALERIA_CATEGORIA.DEPOIS) return 'depois';
  if (c === GALERIA_CATEGORIA.AVALIACAO) return 'avaliacao';
  return 'outro';
}

/** Chave do procedimento para o filtro: o nome (a foto não traz o id do catálogo no DTO). */
export const procedimentoDaFoto = (f) => (f?.nomeProcedimento ? String(f.nomeProcedimento).trim() : '');

/** Itens enriquecidos com dia e momento, do mais recente ao mais antigo. */
export function prepararFotos(itens, fuso) {
  return (Array.isArray(itens) ? itens : [])
    .map((f) => ({ ...f, dia: itemDataReferenciaISO(f, fuso), momento: momentoDaFoto(f) }))
    .filter((f) => f.dia)
    .sort((a, b) => (a.dia === b.dia ? String(b.createdAt || '').localeCompare(String(a.createdAt || '')) : b.dia.localeCompare(a.dia)));
}

/** Passa nos filtros? `semMomento` ignora o filtro de momento (para as contagens dos botões). */
export function passaNosFiltros(f, filtros, hojeIso, semMomento = false) {
  if (!semMomento && filtros.momento !== 'todas' && f.momento !== filtros.momento) return false;
  if (filtros.procedimento !== 'todos' && procedimentoDaFoto(f) !== filtros.procedimento) return false;
  if (filtros.plano !== 'todos') {
    if (filtros.plano === 'sem' ? Boolean(f.planejamentoId) : f.planejamentoId !== filtros.plano) return false;
  }
  if (filtros.periodo !== 'tudo' && hojeIso) {
    const limite = somarDias(hojeIso, filtros.periodo === '3m' ? -92 : -366);
    if (limite && f.dia < limite) return false;
  }
  return true;
}

/** Opções dos filtros a partir das próprias fotos. */
export function opcoesDosFiltros(fotos) {
  const procedimentos = [...new Set(fotos.map(procedimentoDaFoto).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const desde = new Map();
  fotos.forEach((f) => {
    if (!f.planejamentoId) return;
    const d = desde.get(f.planejamentoId);
    if (!d || f.dia < d) desde.set(f.planejamentoId, f.dia);
  });
  const planos = [...desde.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .map(([id, dia]) => ({ id, rotulo: `Plano · fotos desde ${formatarDataCalendario(dia)}` }));
  return { procedimentos, planos, temSemPlano: fotos.some((f) => !f.planejamentoId) };
}

/** Um dia de atendimento = um grupo (regra do card “Unificação de sessões na galeria”). */
export function agruparPorDia(fotos) {
  const grupos = new Map();
  fotos.forEach((f) => {
    if (!grupos.has(f.dia)) grupos.set(f.dia, []);
    grupos.get(f.dia).push(f);
  });
  return [...grupos.entries()].map(([dia, lista]) => ({
    dia,
    fotos: lista,
    procedimentos: [...new Set(lista.map(procedimentoDaFoto).filter(Boolean))],
    temPlano: lista.some((f) => f.planejamentoId),
    temSemPlano: lista.some((f) => !f.planejamentoId),
  }));
}

/**
 * Comparações prontas: para cada Depois/Pós-imediato, o Antes mais recente do mesmo procedimento
 * e do mesmo plano (ou ambos sem plano), até 60 dias antes. Um Antes entra em um par só.
 */
export function paresSugeridos(fotos, limite = 4) {
  const pares = [];
  const usados = new Set();
  fotos
    .filter((f) => f.momento === 'depois' || f.momento === 'pos_imediato')
    .forEach((d) => {
      const proc = procedimentoDaFoto(d);
      if (!proc) return;
      const antes = fotos
        .filter(
          (a) =>
            a.momento === 'antes' &&
            !usados.has(a.id) &&
            procedimentoDaFoto(a) === proc &&
            (a.planejamentoId || null) === (d.planejamentoId || null) &&
            a.dia <= d.dia &&
            diferencaDias(a.dia, d.dia) <= 60,
        )
        .sort((x, y) => y.dia.localeCompare(x.dia))[0];
      if (!antes) return;
      usados.add(antes.id);
      pares.push({ antes, depois: d });
    });
  return pares.slice(0, limite);
}

/** Ordem de comparação: a mais antiga primeiro. */
export const ordenarParaComparar = (a, b) => (a.dia <= b.dia ? [a, b] : [b, a]);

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
