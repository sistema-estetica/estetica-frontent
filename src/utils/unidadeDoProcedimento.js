import { useSyncExternalStore } from 'react';

/**
 * Unidade da dose (UI, ml, mg, un) de cada procedimento do catálogo.
 * O servidor guarda só a quantidade; a unidade vem do catálogo ou da última escolha feita neste aparelho.
 */
const CHAVE = 'procedi_unidade_por_procedimento';
const ouvintes = new Set();
let memoria = '{}';
let lido = { texto: '{}', mapa: {} };

function lerTexto() {
  try {
    return localStorage.getItem(CHAVE) || '{}';
  } catch {
    return memoria;
  }
}

function lerMapa() {
  const texto = lerTexto();
  if (texto !== lido.texto) {
    let mapa = {};
    try {
      mapa = JSON.parse(texto) || {};
    } catch {
      /* valor estranho no aparelho: começa vazio */
    }
    lido = { texto, mapa };
  }
  return lido.mapa;
}

const limpa = (v) => String(v ?? '').trim();

/** "un", "u" e vazio são o padrão do sistema, não uma unidade definida por alguém. */
function unidadeDefinida(unidade) {
  const u = limpa(unidade);
  return u && !['un', 'u'].includes(u.toLowerCase()) ? u : null;
}

const doCatalogo = new Map();

/** Guarda a unidade que o catálogo já traz, para quem só conhece o id do procedimento. */
export function registrarUnidadesDoCatalogo(resposta) {
  const lista = Array.isArray(resposta) ? resposta : resposta?.content || [resposta];
  lista.forEach((c) => {
    const u = unidadeDefinida(c?.unidadeMedida);
    if (c?.id && u) doCatalogo.set(limpa(c.id), u);
  });
  return resposta;
}

export function unidadeEscolhida(catalogoId) {
  return lerMapa()[limpa(catalogoId)] || null;
}

export function lembrarUnidade(catalogoId, unidade) {
  const id = limpa(catalogoId);
  const u = limpa(unidade);
  if (!id || !u || unidadeEscolhida(id) === u) return;
  memoria = JSON.stringify({ ...lerMapa(), [id]: u });
  try {
    localStorage.setItem(CHAVE, memoria);
  } catch {
    /* sem armazenamento: vale até recarregar */
  }
  ouvintes.forEach((avisar) => avisar());
}

/** A escolhida pela pessoa; sem ela, a do catálogo; sem as duas, "un". */
export function unidadeDoProcedimento(catalogoId, declarada) {
  return unidadeEscolhida(catalogoId) || doCatalogo.get(limpa(catalogoId)) || unidadeDefinida(declarada) || 'un';
}

/** Redesenha a tela quando a unidade muda em qualquer painel do mapa. */
export function useUnidadesDoProcedimento() {
  useSyncExternalStore((avisar) => {
    ouvintes.add(avisar);
    return () => ouvintes.delete(avisar);
  }, lerTexto);
  return unidadeDoProcedimento;
}
