import React, { useRef, useState } from 'react';
import { Download, Minus, Plus, RotateCcw, Shuffle, X } from 'lucide-react';
import { ZOOM_MAX, ZOOM_MIN, limitarAjuste, rotuloDaFoto } from './galeriaAba.js';
import { FotoGaleria } from './FotoGaleria.jsx';

const BTN =
  'inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-[14px] font-bold transition-colors focus-visible:ring-2 focus-visible:ring-[#5eead4]';
const AJUSTE_INICIAL = { z: 1, x: 0, y: 0 };

/** Um lado da comparação: zoom (+/−) e arrastar para enquadrar. */
function Quadro({ foto, pacienteId, marcacoes, ajuste, onAjuste, rotulos, lado }) {
  const ref = useRef(null);
  const arrasto = useRef(null);

  const inicio = (e) => {
    if (ajuste.z <= 1) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    arrasto.current = { px: e.clientX, py: e.clientY, x: ajuste.x, y: ajuste.y };
  };
  const mover = (e) => {
    const a = arrasto.current;
    const box = ref.current?.getBoundingClientRect();
    if (!a || !box?.width) return;
    onAjuste(limitarAjuste({ z: ajuste.z, x: a.x + (e.clientX - a.px) / box.width, y: a.y + (e.clientY - a.py) / box.height }));
  };
  const fim = () => {
    arrasto.current = null;
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      <div
        ref={ref}
        data-testid={`quadro-${lado}`}
        className={`relative min-h-0 flex-1 touch-none overflow-hidden rounded-xl bg-black ${ajuste.z > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
        onPointerDown={inicio}
        onPointerMove={mover}
        onPointerUp={fim}
        onPointerCancel={fim}
      >
        <div
          className="h-full w-full"
          style={{ transform: `translate(${ajuste.x * 100}%, ${ajuste.y * 100}%) scale(${ajuste.z})` }}
        >
          <FotoGaleria foto={foto} pacienteId={pacienteId} marcacoes={marcacoes} density="preview" />
        </div>
        {rotulos && (
          <span className="pointer-events-none absolute left-2 top-2 rounded-lg bg-black/60 px-2 py-1 text-[12px] font-bold text-white">
            {rotuloDaFoto(foto)}
          </span>
        )}
      </div>
      <div className="flex items-center justify-center gap-1">
        <button
          type="button"
          aria-label={`Diminuir zoom (${lado})`}
          disabled={ajuste.z <= ZOOM_MIN}
          onClick={() => onAjuste(limitarAjuste({ ...ajuste, z: ajuste.z - 0.25 }))}
          className={`${BTN} px-3 hover:bg-white/10 disabled:opacity-40`}
        >
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <span className="w-12 text-center text-[13px] tabular-nums text-white/80">{Math.round(ajuste.z * 100)}%</span>
        <button
          type="button"
          aria-label={`Aumentar zoom (${lado})`}
          disabled={ajuste.z >= ZOOM_MAX}
          onClick={() => onAjuste(limitarAjuste({ ...ajuste, z: ajuste.z + 0.25 }))}
          className={`${BTN} px-3 hover:bg-white/10 disabled:opacity-40`}
        >
          <Plus className="h-5 w-5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={`Voltar ao enquadramento original (${lado})`}
          onClick={() => onAjuste(AJUSTE_INICIAL)}
          className={`${BTN} px-3 hover:bg-white/10`}
        >
          <RotateCcw className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Antes × depois lado a lado: cada foto com zoom e arrasto; o enquadramento vai para a imagem exportada. */
export function GaleriaComparar({ fotos, pacienteId, marcacoes, onFechar, onTrocar, onExportar }) {
  const [ajustes, setAjustes] = useState([AJUSTE_INICIAL, AJUSTE_INICIAL]);
  const [rotulos, setRotulos] = useState(true);
  const ajustar = (i) => (a) => setAjustes((prev) => prev.map((p, j) => (j === i ? a : p)));

  return (
    <div role="dialog" aria-modal="true" aria-label="Comparar fotos" className="fixed inset-0 z-[240] flex flex-col bg-black/95 text-white">
      <div className="flex items-center gap-3 px-4 py-3">
        <p className="min-w-0 flex-1 truncate text-[15px] font-bold">Comparar · {fotos[0]?.nomeProcedimento || 'Fotos'}</p>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px]">
          <input type="checkbox" checked={rotulos} onChange={(e) => setRotulos(e.target.checked)} className="h-5 w-5 accent-[#00a88e]" />
          Mostrar datas
        </label>
        <button type="button" onClick={onFechar} aria-label="Fechar" className={`${BTN} px-3 hover:bg-white/10`}>
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 sm:flex-row">
        {fotos.slice(0, 2).map((f, i) => (
          <Quadro
            key={f.id}
            foto={f}
            lado={i === 0 ? 'antes' : 'depois'}
            pacienteId={pacienteId}
            marcacoes={marcacoes}
            ajuste={ajustes[i]}
            onAjuste={ajustar(i)}
            rotulos={rotulos}
          />
        ))}
      </div>
      <p className="px-4 pt-2 text-center text-[12px] text-white/60">Aproxime e arraste cada foto para deixar as duas no mesmo enquadramento.</p>
      <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-3">
        <button type="button" onClick={onTrocar} className={`${BTN} bg-white/10 hover:bg-white/20`}>
          <Shuffle className="h-5 w-5" aria-hidden />
          Trocar foto
        </button>
        <button type="button" onClick={() => onExportar(ajustes)} className={`${BTN} bg-[#00a88e] hover:bg-[#00957e]`}>
          <Download className="h-5 w-5" aria-hidden />
          Baixar com marca d&apos;água
        </button>
      </div>
    </div>
  );
}

export default GaleriaComparar;
