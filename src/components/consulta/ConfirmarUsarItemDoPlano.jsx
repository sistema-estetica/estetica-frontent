import React from 'react';
import { UnsavedChangesModal } from '../shared/UnsavedChangesModal.jsx';
import { textoDaPerda } from './perdasAoUsarItemDoPlano.js';

/**
 * Card 19: pergunta antes de "Usar item do plano" trocar a sessão, com o que será apagado da consulta.
 * `pedido` nulo = fechado. Esc, toque fora e "Voltar" não mudam nada.
 *
 * @param {{
 *   pedido: { nomeDoPlano: string, perdas: { linhas: object[], fotos: number } } | null,
 *   onVoltar: () => void,
 *   onConfirmar: () => void,
 * }} props
 */
export function ConfirmarUsarItemDoPlano({ pedido, onVoltar, onConfirmar }) {
  const linhas = pedido?.perdas?.linhas ?? [];
  const fotos = pedido?.perdas?.fotos ?? 0;
  return (
    <UnsavedChangesModal
      isOpen={Boolean(pedido)}
      title="Usar item do plano?"
      discardLabel="Usar item do plano"
      continueLabel="Voltar"
      onContinue={onVoltar}
      onDiscard={onConfirmar}
      message={
        pedido ? (
          <>
            <span className="block">
              A consulta passa a ter só <strong className="font-semibold text-[#0f172a]">{pedido.nomeDoPlano}</strong>,
              do plano. Será apagado da consulta:
            </span>
            <span className="mt-2 block space-y-1" data-testid="usar-plano-perdas">
              {linhas.map((linha) => (
                <span key={linha.chave} className="flex gap-2 pl-3 font-medium text-[#0f172a]">
                  <span aria-hidden>•</span>
                  <span>{textoDaPerda(linha)}</span>
                </span>
              ))}
            </span>
            {fotos > 0 ? (
              <span className="mt-2 block">
                {fotos === 1
                  ? 'A foto já tirada continua na consulta.'
                  : `As ${fotos} fotos já tiradas continuam na consulta.`}
              </span>
            ) : null}
          </>
        ) : undefined
      }
    />
  );
}
