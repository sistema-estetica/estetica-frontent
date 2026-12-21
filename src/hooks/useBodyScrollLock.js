import { useEffect } from 'react';

// Janelas empilhadas (ex.: a pergunta "Sair sem salvar?" por cima de um cadastro) travam juntas:
// só a primeira guarda o valor anterior e só a última a sair devolve. Sem isso, quando as duas
// fecham na mesma hora, a de dentro devolvia "hidden" por último e a página ficava sem rolar.
let travasAtivas = 0;
let overflowAnterior = '';

/** Bloqueia scroll do body enquanto `locked` for true. */
export function useBodyScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    if (travasAtivas === 0) {
      overflowAnterior = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    travasAtivas += 1;
    return () => {
      travasAtivas -= 1;
      if (travasAtivas === 0) {
        document.body.style.overflow = overflowAnterior;
      }
    };
  }, [locked]);
}
