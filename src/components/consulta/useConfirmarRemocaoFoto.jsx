import { useCallback, useState } from 'react';
import { ConfirmarExclusaoModal } from '../journey/mapeamento/ConfirmarExclusaoProcedimentoModal.jsx';

/** Posição atual da foto na lista: ela pode ganhar `fotoId`, trocar de url ou mudar de lugar com a janela aberta. */
export function posicaoDaFoto(lista, foto) {
  if (!Array.isArray(lista) || !foto) return -1;
  const fotoId = foto.meta?.fotoId;
  return lista.findIndex(
    (f) =>
      f === foto ||
      (fotoId && f?.meta?.fotoId === fotoId) ||
      (foto.blob && f?.blob === foto.blob) ||
      (foto.url && f?.url === foto.url),
  );
}

/**
 * Remover foto da consulta apaga no servidor na hora, então pergunta antes.
 * `listas` e `removedores` têm as mesmas chaves (origem da foto). `pedir(origem, indice)` abre a janela; ao confirmar,
 * o removedor recebe a posição da foto naquele momento (se ela já saiu da lista, nada é removido).
 */
export function useConfirmarRemocaoFoto(listas, removedores) {
  const [pedido, setPedido] = useState(null);
  const pedir = useCallback(
    (origem, idx) => {
      const foto = listas[origem]?.[idx];
      if (foto) setPedido({ origem, foto });
    },
    [listas],
  );
  const confirmar = () => {
    const idx = posicaoDaFoto(listas[pedido.origem], pedido.foto);
    setPedido(null);
    if (idx >= 0) removedores[pedido.origem](idx);
  };
  const janelaRemoverFoto = (
    <ConfirmarExclusaoModal
      open={pedido != null}
      titulo="Remover esta foto?"
      rotuloConfirmar="Remover foto"
      onCancel={() => setPedido(null)}
      onConfirm={confirmar}
    >
      <p className="mt-1 text-xs leading-relaxed text-slate-600">
        Ela sai da consulta e da galeria do paciente. Não dá para desfazer.
      </p>
    </ConfirmarExclusaoModal>
  );
  return { pedir, janelaRemoverFoto };
}
