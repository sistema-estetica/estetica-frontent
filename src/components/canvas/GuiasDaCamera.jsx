import React from 'react';
import { Ghost, Grid3x3 } from 'lucide-react';

/** Grade de terços + linha do meio, para manter o rosto no mesmo lugar. */
export function GradeDaCamera() {
  return (
    <svg className="pointer-events-none absolute inset-0 z-[2] h-full w-full" aria-hidden preserveAspectRatio="none" viewBox="0 0 300 300">
      {[100, 200].map((v) => (
        <React.Fragment key={v}>
          <line x1={v} y1="0" x2={v} y2="300" stroke="rgba(255,255,255,.55)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1={v} x2="300" y2={v} stroke="rgba(255,255,255,.55)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </React.Fragment>
      ))}
      <line x1="150" y1="0" x2="150" y2="300" stroke="rgba(94,234,212,.7)" strokeWidth="1" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const CHAVE_BTN =
  'inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors toque:min-h-[44px]';

/**
 * Barra das guias, acima do vídeo: Grade, Foto fantasma (com a escolha da foto e a transparência).
 * Só complementa a câmera: desligado, nada muda.
 */
export function BarraDeGuias({ pref, mudar, referencias, escolhida, onEscolher }) {
  const temRef = referencias.length > 0;
  return (
    <div className="mb-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={pref.grade}
          onClick={() => mudar({ grade: !pref.grade })}
          className={`${CHAVE_BTN} ${pref.grade ? 'border-[#00a88e] bg-[#e6f7f5] text-[#0f766e]' : 'border-slate-200 bg-white text-[#475569] hover:bg-[#f8fbfb]'}`}
        >
          <Grid3x3 className="h-4 w-4" aria-hidden />
          Grade
        </button>
        <button
          type="button"
          aria-pressed={pref.fantasma && temRef}
          disabled={!temRef}
          title={temRef ? 'Mostra uma foto anterior por cima, para repetir o enquadramento' : 'Nenhuma foto anterior deste paciente'}
          onClick={() => mudar({ fantasma: !pref.fantasma })}
          className={`${CHAVE_BTN} disabled:cursor-not-allowed disabled:opacity-50 ${pref.fantasma && temRef ? 'border-[#00a88e] bg-[#e6f7f5] text-[#0f766e]' : 'border-slate-200 bg-white text-[#475569] hover:bg-[#f8fbfb]'}`}
        >
          <Ghost className="h-4 w-4" aria-hidden />
          Foto fantasma
        </button>
        {pref.fantasma && temRef && (
          <label className="flex min-h-[40px] min-w-[180px] flex-1 items-center gap-2 text-[12.5px] font-medium text-[#64748b]">
            Transparência
            <input
              type="range"
              min={15}
              max={75}
              step={5}
              value={pref.opacidade}
              onChange={(e) => mudar({ opacidade: Number(e.target.value) })}
              aria-label="Transparência da foto fantasma"
              className="h-2 flex-1 accent-[#00a88e]"
            />
          </label>
        )}
      </div>
      {pref.fantasma && temRef && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Foto de referência">
          {referencias.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={escolhida?.id === r.id}
              onClick={() => onEscolher(r)}
              title={r.rotulo}
              className={`relative h-16 w-14 overflow-hidden rounded-lg ring-2 transition ${escolhida?.id === r.id ? 'ring-[#00a88e]' : 'ring-transparent hover:ring-slate-300'}`}
            >
              <img src={r.url} alt={r.rotulo} className="h-full w-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-0.5 text-center text-[10px] font-semibold leading-4 text-white">{(r.rotulo.split(' · ')[1] || r.rotulo).replace('agora', 'Agora')}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
