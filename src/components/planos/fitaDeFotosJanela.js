/** Contas da fita de miniaturas do visualizador do plano (FitaDeFotos). */
export const LADO_DA_MINIATURA = 52; // px
export const VAO_DA_FITA = 6;
export const BOTAO_DA_FITA = 44;

/** Quantas miniaturas cabem na largura, deixando lugar para as duas setas. Sempre ao menos 3. */
export function quantasCabem(largura) {
  if (!largura) return 8;
  return Math.max(3, Math.floor((largura - 2 * (BOTAO_DA_FITA + VAO_DA_FITA) + VAO_DA_FITA) / (LADO_DA_MINIATURA + VAO_DA_FITA)));
}

/** Primeira miniatura da janela para a foto atual ficar à vista (no meio, quando dá). */
export function inicioDaJanela(indice, cabem, total) {
  if (total <= cabem) return 0;
  return Math.min(Math.max(0, indice - Math.floor(cabem / 2)), total - cabem);
}
