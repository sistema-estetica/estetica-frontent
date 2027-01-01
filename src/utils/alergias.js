/** Rótulo único das alergias de catálogo que não são comida (pó, látex, metal, contraste…). */
export const ROTULO_ALERGIA_OUTRAS = 'Alergia ambiental e outras';

/**
 * Separa as alergias de catálogo em alimentares e outras, pelo `tipoCodigo` que o servidor manda em cada item.
 * Item sem tipo (servidor ainda na versão anterior) fica em alimentares, como sempre foi: nunca some.
 */
export function separarAlergias(lista) {
  const todas = Array.isArray(lista) ? lista : [];
  const ehAlimentar = (item) => !item?.tipoCodigo || item.tipoCodigo === 'ALIMENTAR';
  return {
    alimentares: todas.filter(ehAlimentar),
    outras: todas.filter((item) => !ehAlimentar(item)),
  };
}

const CRITICIDADE_AVALIADA = new Set(['ALTA', 'BAIXA']);

/**
 * "Dipirona — Coceira (BAIXA), Falta de ar (ALTA)". Sem reação, só o nome.
 * Aceita a reação do resumo clínico (`nome`) e a do perfil clínico (`reacaoNome`).
 */
export function nomeComReacoes(item) {
  if (item == null) return '';
  if (typeof item === 'string') return item;
  const base = item.nome ?? '';
  const reacoes = (Array.isArray(item.reacoes) ? item.reacoes : [])
    .map((r) => {
      const nome = r?.nome ?? r?.reacaoNome;
      if (!nome) return null;
      return CRITICIDADE_AVALIADA.has(r.criticidade) ? `${nome} (${r.criticidade})` : nome;
    })
    .filter(Boolean);
  return reacoes.length ? `${base} — ${reacoes.join(', ')}` : base;
}
