import { useEffect, useState } from 'react';

/** Acompanha uma consulta de mídia (largura, altura, orientação) e devolve se ela vale agora. */
export function useConsultaDeMidia(consulta) {
  const ler = () => typeof window !== 'undefined' && !!window.matchMedia?.(consulta)?.matches;
  const [vale, setVale] = useState(ler);
  useEffect(() => {
    const mq = window.matchMedia?.(consulta);
    if (!mq?.addEventListener) return undefined;
    const ouvir = () => setVale(mq.matches);
    mq.addEventListener('change', ouvir);
    return () => mq.removeEventListener('change', ouvir);
  }, [consulta]);
  return vale;
}

export default useConsultaDeMidia;
