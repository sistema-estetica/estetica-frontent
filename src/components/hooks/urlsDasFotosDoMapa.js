import { useEffect, useRef } from 'react';

/**
 * Endereços temporários (`blob:`) das fotos do mapa. Só os criados por `criarUrlDaFoto` são liberados aqui: o Retorno
 * reaproveita na vista o endereço da foto original, que é dele e continua em uso.
 */
const criadas = new Set();

/** @param {Blob} blob */
export function criarUrlDaFoto(blob) {
  const url = URL.createObjectURL(blob);
  criadas.add(url);
  return url;
}

function liberar(url) {
  if (criadas.delete(url)) URL.revokeObjectURL(url);
}

/** Libera da memória a foto que saiu do mapa (trocada, removida ou mapa zerado) e as que restarem ao desmontar. */
export function useLiberarUrlsDasFotos(fotosPorVista) {
  const emUsoRef = useRef(new Set());

  useEffect(() => {
    const emUso = new Set(Object.values(fotosPorVista || {}).map((f) => f?.displayUrl).filter(Boolean));
    for (const url of emUsoRef.current) if (!emUso.has(url)) liberar(url);
    emUsoRef.current = emUso;
  }, [fotosPorVista]);

  useEffect(() => () => emUsoRef.current.forEach(liberar), []);
}
