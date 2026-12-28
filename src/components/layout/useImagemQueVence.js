import { useCallback, useRef, useState } from 'react';

/**
 * Imagem com endereço assinado (logo da clínica, foto do perfil): depois do prazo o servidor de arquivos
 * responde 403 e o navegador mostra a figura de imagem quebrada.
 * Aqui a imagem que falha some (fica a reserva: ícone ou iniciais) e pede-se um endereço novo.
 * Só um pedido por falha: se o endereço novo também falhar, para, e volta a pedir depois que
 * alguma imagem carregar bem.
 *
 * @param {string | undefined} src endereço atual
 * @param {(() => unknown) | undefined} onVenceu busca um endereço novo
 * @returns {{ visivel: boolean, onError: () => void, onLoad: () => void }}
 */
export function useImagemQueVence(src, onVenceu) {
  const [srcQueFalhou, setSrcQueFalhou] = useState('');
  const jaPediuRef = useRef(false);

  const onError = useCallback(() => {
    setSrcQueFalhou(src || '');
    if (jaPediuRef.current) return;
    jaPediuRef.current = true;
    onVenceu?.();
  }, [src, onVenceu]);

  const onLoad = useCallback(() => {
    jaPediuRef.current = false;
  }, []);

  return { visivel: Boolean(src) && srcQueFalhou !== src, onError, onLoad };
}
