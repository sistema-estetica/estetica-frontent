import { useEffect } from 'react';

/** Renova este tanto antes de o endereço vencer. */
const MARGEM_S = 60;
/** Nunca renova mais rápido que isto, mesmo com validade curta no servidor. */
const ESPERA_MINIMA_S = 30;
/** Se a renovação não trouxe endereço novo (rede caiu, aba escondida), tenta de novo neste intervalo. */
const NOVA_TENTATIVA_S = 60;

/**
 * Validade, em segundos, de um endereço assinado do R2/S3 (parâmetro X-Amz-Expires).
 * `null` quando o endereço não é assinado, ou seja, não vence.
 */
export function validadeDoEnderecoAssinado(url) {
  if (typeof url !== 'string' || !url.includes('X-Amz-Signature')) return null;
  try {
    const segundos = Number(new URL(url).searchParams.get('X-Amz-Expires'));
    return Number.isFinite(segundos) && segundos > 0 ? segundos : null;
  } catch {
    return null;
  }
}

/**
 * Logo da clínica e foto do perfil chegam como endereço assinado, que vence (15 min por padrão no servidor).
 * A tela guarda esse endereço a sessão inteira; depois do prazo, qualquer novo pedido da imagem dá 403.
 * Este hook pede um endereço novo pouco antes do vencimento. A contagem parte do momento em que o
 * endereço chegou (não do relógio do aparelho), e com a aba escondida só espera, sem ir ao servidor.
 *
 * @param {string | null | undefined} url endereço atual da imagem
 * @param {(() => unknown) | null | undefined} renovar busca um endereço novo e o coloca no estado
 */
export function useRenovarEnderecoAssinado(url, renovar) {
  useEffect(() => {
    const validade = validadeDoEnderecoAssinado(url);
    if (validade == null || typeof renovar !== 'function') return undefined;
    let timer = null;
    const tentar = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void renovar();
      timer = setTimeout(tentar, NOVA_TENTATIVA_S * 1000);
    };
    timer = setTimeout(tentar, Math.max(validade - MARGEM_S, ESPERA_MINIMA_S) * 1000);
    return () => clearTimeout(timer);
  }, [url, renovar]);
}
