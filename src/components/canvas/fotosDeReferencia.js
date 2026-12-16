import { GALERIA_CATEGORIA } from '../../utils/pacienteGaleria.js';

/**
 * Foto fantasma da câmera (15/12): fotos que servem de referência para repetir o enquadramento.
 * Primeiro as desta consulta (mais nova antes), depois os "Antes" e as avaliações já guardados na galeria.
 * Mapas ficam de fora (têm pontos por cima e outro ângulo de uso).
 */
const SERVE = new Set([GALERIA_CATEGORIA.ANTES, GALERIA_CATEGORIA.AVALIACAO, GALERIA_CATEGORIA.PLANEJAMENTO, GALERIA_CATEGORIA.DEPOIS, GALERIA_CATEGORIA.POS_IMEDIATO]);
const ROTULO = {
  antes: 'Antes',
  avaliacao: 'Avaliação',
  planejamento: 'Avaliação',
  depois: 'Depois',
  pos_imediato: 'Pós',
};

export const MAX_REFERENCIAS = 6;

/** Fotos tiradas nesta consulta: { url, meta: { categoria } }. */
export function referenciasDaSessao(fotos) {
  return (Array.isArray(fotos) ? fotos : [])
    .filter((f) => f?.url && (!f.meta?.categoria || f.meta.categoria !== GALERIA_CATEGORIA.MAPA))
    .map((f, i) => ({
      id: `sessao-${i}-${f.url}`,
      url: f.url,
      local: true,
      rotulo: `${ROTULO[f.meta?.categoria] || 'Foto'} · agora`,
    }))
    .reverse();
}

const dataDoItem = (f) => String(f?.dataReferencia || f?.createdAt || '');

/** Itens da galeria (normalizePacienteGaleriaResponse): "Antes" primeiro, depois avaliações; mais recentes antes. */
export function referenciasDaGaleria(itens) {
  const lista = (Array.isArray(itens) ? itens : []).filter(
    (f) => f?.url && SERVE.has(f.categoria) && !(f.mapaOverlay?.marcacoes?.length > 0),
  );
  const peso = (f) => (f.categoria === GALERIA_CATEGORIA.ANTES ? 0 : f.categoria === GALERIA_CATEGORIA.AVALIACAO ? 1 : 2);
  return lista
    .sort((a, b) => peso(a) - peso(b) || dataDoItem(b).localeCompare(dataDoItem(a)))
    .slice(0, MAX_REFERENCIAS)
    .map((f) => {
      const d = dataDoItem(f).slice(0, 10).split('-');
      return {
        id: `galeria-${f.id}`,
        serverId: f.serverId ?? f.id,
        url: f.url,
        local: false,
        rotulo: `${ROTULO[f.categoria] || 'Foto'}${d.length === 3 ? ` · ${d[2]}/${d[1]}` : ''}`,
      };
    });
}
