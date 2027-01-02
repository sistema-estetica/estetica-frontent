import { useEffect, useRef } from 'react';
import { travar, liberar } from '../../pwa/travaAtualizacao';

/**
 * Alteração não salva de uma tela de configuração: conta ao App (que pergunta antes de sair da tela),
 * avisa ao fechar ou recarregar a aba e segura a atualização do app enquanto houver o que perder.
 */
export function useAvisoNaoSalvo(sujo, onDirtyChange, motivo) {
  const avisarRef = useRef(onDirtyChange);
  useEffect(() => {
    avisarRef.current = onDirtyChange;
  });

  useEffect(() => {
    avisarRef.current?.(sujo);
  }, [sujo]);

  // Saiu da tela: não sobra aviso fantasma para a próxima.
  useEffect(() => () => avisarRef.current?.(false), []);

  useEffect(() => {
    if (!sujo) return undefined;
    const segurar = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    travar(motivo);
    window.addEventListener('beforeunload', segurar);
    return () => {
      liberar(motivo);
      window.removeEventListener('beforeunload', segurar);
    };
  }, [sujo, motivo]);
}
