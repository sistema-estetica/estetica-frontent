import { createContext } from 'react';

/**
 * Camada (z-index) para um ViewportDialog que abre por cima de outra janela mais alta que o padrão z-[160].
 * Quem abre envolve o diálogo com `<ViewportDialogLayerContext.Provider value={n}>`; sem provedor nada muda.
 */
export const ViewportDialogLayerContext = createContext(null);
