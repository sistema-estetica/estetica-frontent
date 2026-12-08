import React, { useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Columns2, Download, X } from 'lucide-react';
import { formatarDataCalendario } from '../../../utils/datasClinica.js';
import { ROTULO_MOMENTO } from './galeriaAba.js';
import { FotoGaleria } from './FotoGaleria.jsx';

const BTN =
  'inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-[14px] font-bold transition-colors focus-visible:ring-2 focus-visible:ring-[#5eead4]';

/** Foto em tela cheia, com anterior/próxima (setas do teclado), comparar e baixar. */
export function GaleriaVisor({ foto, lista, pacienteId, marcacoes, onNavegar, onFechar, onComparar, onBaixar }) {
  const idx = useMemo(() => lista.findIndex((f) => f.id === foto.id), [lista, foto.id]);
  const anterior = idx > 0 ? lista[idx - 1] : null;
  const proxima = idx >= 0 && idx < lista.length - 1 ? lista[idx + 1] : null;

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') onFechar();
      else if (e.key === 'ArrowLeft' && anterior) onNavegar(anterior.id);
      else if (e.key === 'ArrowRight' && proxima) onNavegar(proxima.id);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [anterior, proxima, onFechar, onNavegar]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Foto da galeria"
      className="fixed inset-0 z-[240] flex flex-col bg-black/90 text-white"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">
            {ROTULO_MOMENTO[foto.momento]} · {foto.nomeProcedimento || 'Sem procedimento'}
          </p>
          <p className="text-[13px] text-white/70">
            {formatarDataCalendario(foto.dia)}
            {lista.length > 1 && idx >= 0 ? ` · ${idx + 1} de ${lista.length}` : ''}
          </p>
        </div>
        <button type="button" onClick={onFechar} aria-label="Fechar" className={`${BTN} px-3 hover:bg-white/10`}>
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
        <div className="h-full w-full max-w-5xl">
          <FotoGaleria
            foto={foto}
            pacienteId={pacienteId}
            marcacoes={marcacoes}
            density="full"
            imgClassName="h-full w-full object-contain"
          />
        </div>
        {anterior && (
          <button
            type="button"
            onClick={() => onNavegar(anterior.id)}
            aria-label="Foto anterior"
            className="absolute left-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
          >
            <ChevronLeft className="h-7 w-7" aria-hidden />
          </button>
        )}
        {proxima && (
          <button
            type="button"
            onClick={() => onNavegar(proxima.id)}
            aria-label="Próxima foto"
            className="absolute right-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
          >
            <ChevronRight className="h-7 w-7" aria-hidden />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-3">
        <button type="button" onClick={() => onComparar(foto)} className={`${BTN} bg-white/10 hover:bg-white/20`}>
          <Columns2 className="h-5 w-5" aria-hidden />
          Comparar com outra
        </button>
        <button type="button" onClick={() => onBaixar(foto)} className={`${BTN} bg-[#00a88e] hover:bg-[#00957e]`}>
          <Download className="h-5 w-5" aria-hidden />
          Baixar
        </button>
      </div>
    </div>
  );
}

export default GaleriaVisor;
