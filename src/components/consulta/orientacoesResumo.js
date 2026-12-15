import { ehLinhaConsultaSemCatalogo } from './consultaServidor.js';

/**
 * Normaliza lista de orientações (strings ou objetos `{ descricao, checado, ordem }`) em strings limpas.
 * @param {unknown} lista
 * @returns {string[]}
 */
export function extrairTextosOrientacoes(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        return String(item.descricao ?? item.texto ?? '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

/**
 * Converte lista de textos em payload estruturado para `setOrientacoesDoItem` (`PATCH` no servidor).
 * Todos entram com `checado: true` (sem checkboxes na nova UX).
 * @param {string[]} textos
 */
export function textosParaPayloadOrientacoes(textos) {
  return (Array.isArray(textos) ? textos : [])
    .map((t) => String(t || '').trim())
    .filter(Boolean)
    .map((descricao, idx) => ({
      descricao,
      checado: true,
      ordem: idx + 1,
    }));
}

/**
 * Resolve o resumo efetivo de orientações por item da consulta sem disparar PATCH prematuro.
 * Quando `orient === null`, usa o protocolo oficial da clínica (`protocolosPorCatalogo[catalogoId]`) como pré-visualização.
 */
export function resolverBlocosOrientacoesConsulta({
  itensOrientacoes = [],
  procedimentosLote = [],
  protocolosPorCatalogo = {},
}) {
  const lote = Array.isArray(procedimentosLote) ? procedimentosLote : [];
  const itens = Array.isArray(itensOrientacoes) ? itensOrientacoes : [];
  const mapa = protocolosPorCatalogo && typeof protocolosPorCatalogo === 'object' ? protocolosPorCatalogo : {};

  const blocos = [];
  const total = Math.max(itens.length, lote.length);
  for (let i = 0; i < total; i += 1) {
    const linha = lote[i] || null;
    const item = itens[i] || null;
    if (linha && (ehLinhaConsultaSemCatalogo(linha) || linha.nomeSoDeTela)) continue;

    const nome = String(
      item?.nome || linha?.nomeProcedimento || linha?.procedimentoNome || linha?.nome || '',
    ).trim();
    const catalogoId = String(
      item?.catalogoId ||
        linha?.catalogoProcedimentoSaudeId ||
        linha?.nomeProcedimentoCatalogoId ||
        linha?.catalogoId ||
        '',
    ).trim();

    if (!nome && !catalogoId) continue;

    const protocoloOficial =
      catalogoId && Array.isArray(mapa[catalogoId])
        ? extrairTextosOrientacoes(mapa[catalogoId])
        : [];
    const customizado = Array.isArray(item?.orient);
    const textos = customizado ? extrairTextosOrientacoes(item.orient) : protocoloOficial;

    blocos.push({
      indice: i,
      itemId: item?.itemId ?? linha?.itemId ?? null,
      catalogoId: catalogoId || null,
      procedimentoNome: nome || `Procedimento ${i + 1}`,
      itens: textos,
      protocoloOficial,
      customizado,
    });
  }
  return blocos;
}

export function cpfTemOnzeDigitos(cpf) {
  return String(cpf || '').replace(/\D/g, '').length === 11;
}
