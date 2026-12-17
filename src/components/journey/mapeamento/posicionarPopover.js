export const MARGEM_JANELA = 8;
const FOLGA_DO_PONTO = 16;

/**
 * Onde o popover do ponto fica na janela (px), a partir do ponto: abaixo se couber, senão acima;
 * nunca passa das bordas da janela.
 */
export function posicionarPopover({ ancora, largura, altura, janela }) {
  const maxLeft = Math.max(MARGEM_JANELA, janela.largura - largura - MARGEM_JANELA);
  const left = Math.min(Math.max(ancora.x - largura / 2, MARGEM_JANELA), maxLeft);
  const maxTop = Math.max(MARGEM_JANELA, janela.altura - altura - MARGEM_JANELA);
  const abaixo = ancora.y + FOLGA_DO_PONTO;
  if (abaixo <= maxTop) return { left, top: abaixo, lado: 'abaixo' };
  const acima = ancora.y - FOLGA_DO_PONTO - altura;
  if (acima >= MARGEM_JANELA) return { left, top: acima, lado: 'acima' };
  return { left, top: Math.min(Math.max(abaixo, MARGEM_JANELA), maxTop), lado: 'ajustado' };
}
