import { createPortal } from 'react-dom';

/**
 * Renderiza o conteúdo direto em document.body. Modais `fixed` dentro de um painel com
 * `transform` (ex.: animações de Configurações) ficam presos e cortados no painel;
 * pelo portal eles cobrem a tela inteira.
 */
export function NoViewport({ children }) {
  if (typeof document === 'undefined') return children;
  return createPortal(children, document.body);
}
