/**
 * @param {string} str
 * @returns {string}
 */
export function normalizeForSearch(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * @param {{ nome: string }} profissao
 * @param {string} query
 */
export function matchesSearch(profissao, query) {
  const q = normalizeForSearch(query);
  if (!q) return true;
  return normalizeForSearch(profissao.nome).includes(q);
}
