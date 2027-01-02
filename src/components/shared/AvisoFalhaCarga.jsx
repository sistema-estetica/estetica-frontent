import React from 'react';
import { AlertTriangle } from 'lucide-react';

/** A busca falhou: diz isso no lugar do "Nenhum item", com "Tentar de novo". */
export function AvisoFalhaCarga({ titulo, texto = 'Verifique a conexão e tente de novo.', onTentar, className = '' }) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-amber-900 ${className}`}
    >
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-[13px] font-bold">{titulo}</p>
        {texto ? <p className="text-[12px]">{texto}</p> : null}
      </div>
      {onTentar ? (
        <button
          type="button"
          onClick={onTentar}
          className="min-h-11 shrink-0 rounded-lg border border-amber-300 bg-white px-3 text-[12px] font-bold text-amber-900 hover:bg-amber-100"
        >
          Tentar de novo
        </button>
      ) : null}
    </div>
  );
}
