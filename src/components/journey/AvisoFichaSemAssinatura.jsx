import React from 'react';

/**
 * O paciente tem uma ficha assinada (a que vale) e outra mais nova ainda sem assinatura.
 * Diz qual está na tela e deixa trocar; não bloqueia nada.
 */
export function AvisoFichaSemAssinatura({ naTela = false, data = '', onTrocar }) {
  const dia = data ? ` de ${data}` : '';
  return (
    <div
      className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2"
      data-testid="aviso-ficha-sem-assinatura"
    >
      <p className="text-[12.5px] text-amber-900">
        {naTela
          ? `Sem assinatura, esta ficha ainda não vale. A que vale é a${dia}.`
          : `Há uma ficha${dia} sem assinatura. Ela só vale depois de assinada.`}
      </p>
      <button
        type="button"
        onClick={() => onTrocar?.()}
        className="py-1 text-[12.5px] font-bold text-amber-900 underline hover:text-amber-700"
      >
        {naTela ? 'Ver a que vale' : 'Ver essa ficha'}
      </button>
    </div>
  );
}
