import React, { useRef, useState } from 'react';
import { Columns2, Download, Minus, Plus, Repeat, SplitSquareHorizontal, X } from 'lucide-react';
import { diferencaDias, formatarDataCalendario } from '../../../utils/datasClinica.js';
import { ZOOM_MAX, ZOOM_MIN, limitarAjuste, rotuloCurtoDaFoto } from './galeriaAba.js';
import { FotoGaleria } from './FotoGaleria.jsx';

const AJUSTE_INICIAL = { z: 1, x: 0, y: 0 };
const BTN_ICONE =
  'inline-flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 disabled:opacity-35 focus-visible:ring-2 focus-visible:ring-[#5eead4]';
const MARCELLUS = { fontFamily: 'Marcellus, Georgia, serif', letterSpacing: '0.16em' };

/** Liga/desliga em pílula (Zoom junto, Datas, Marcações). */
function Chave({ ligado, onClick, children }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      onClick={onClick}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${ligado ? 'bg-white text-[#0a2e23]' : 'bg-white/10 text-white/80 hover:bg-white/15'}`}
    >
      <span className={`h-2 w-2 rounded-full ${ligado ? 'bg-[#0d7a5f]' : 'bg-white/40'}`} aria-hidden />
      {children}
    </button>
  );
}

/** Foto com zoom e arrasto (mouse, dedo e roda). */
function Imagem({ foto, pacienteId, marcacoes, ajuste, onAjuste, arrastavel = true }) {
  const ref = useRef(null);
  const arrasto = useRef(null);
  const inicio = (e) => {
    if (!arrastavel || ajuste.z <= 1) return;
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
  const roda = (e) => {
    if (!arrastavel) return;
    onAjuste(limitarAjuste({ ...ajuste, z: ajuste.z * (e.deltaY < 0 ? 1.1 : 0.9) }));
  };
  return (
    <div
      ref={ref}
      className={`absolute inset-0 touch-none overflow-hidden ${ajuste.z > 1 && arrastavel ? 'cursor-grab active:cursor-grabbing' : ''}`}
      onPointerDown={inicio}
      onPointerMove={mover}
      onPointerUp={fim}
      onPointerCancel={fim}
      onWheel={roda}
    >
      <div className="h-full w-full" style={{ transform: `translate(${ajuste.x * 100}%, ${ajuste.y * 100}%) scale(${ajuste.z})` }}>
        <FotoGaleria foto={foto} pacienteId={pacienteId} marcacoes={marcacoes} density="preview" />
      </div>
    </div>
  );
}

/** "ANTES" / "DEPOIS" em Marcellus com a data, no pé da foto. */
function Legenda({ titulo, foto, direita = false }) {
  return (
    <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-5 pb-4 pt-16 ${direita ? 'text-right' : ''}`}>
      <p className="text-[22px] uppercase leading-none text-white sm:text-[26px]" style={MARCELLUS}>{titulo}</p>
      <p className="mt-1.5 text-[13px] font-medium text-white/85">{formatarDataCalendario(foto.dia)}{foto.momento === 'mapa' ? ` · ${rotuloCurtoDaFoto(foto)}` : ''}</p>
    </div>
  );
}

/** Controles de um lado: −, %, + e Trocar. */
function Controles({ lado, ajuste, onAjuste, onTrocar }) {
  return (
    <div className="flex items-center justify-center gap-1 rounded-full bg-black/45 px-1 backdrop-blur">
      <button type="button" aria-label={`Diminuir zoom (${lado})`} disabled={ajuste.z <= ZOOM_MIN} onClick={() => onAjuste(limitarAjuste({ ...ajuste, z: ajuste.z - 0.25 }))} className={BTN_ICONE}>
        <Minus className="h-5 w-5" aria-hidden />
      </button>
      <span className="w-11 text-center text-[13px] tabular-nums text-white/85">{Math.round(ajuste.z * 100)}%</span>
      <button type="button" aria-label={`Aumentar zoom (${lado})`} disabled={ajuste.z >= ZOOM_MAX} onClick={() => onAjuste(limitarAjuste({ ...ajuste, z: ajuste.z + 0.25 }))} className={BTN_ICONE}>
        <Plus className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={onTrocar} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white/90 hover:bg-white/15">
        <Repeat className="h-4 w-4" aria-hidden />
        Trocar
      </button>
    </div>
  );
}

/** Escolher outra foto para um lado, sem voltar para a grade. */
function Escolher({ fotos, atual, pacienteId, onEscolher, onFechar, lado }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-2xl bg-[#0b1512]/95 p-3 backdrop-blur" role="dialog" aria-label={`Trocar a foto (${lado})`}>
      <div className="mb-2 flex items-center gap-2">
        <p className="flex-1 text-[14px] font-semibold text-white">Escolha a foto do {lado}</p>
        <button type="button" onClick={onFechar} aria-label="Fechar" className={BTN_ICONE}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {fotos.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onEscolher(f)}
            aria-label={`${rotuloCurtoDaFoto(f)} · ${formatarDataCalendario(f.dia)}`}
            className={`relative h-24 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${f.id === atual ? 'border-[#5eead4]' : 'border-transparent hover:border-white/40'}`}
          >
            <FotoGaleria foto={f} pacienteId={pacienteId} marcacoes={false} />
            <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5 text-[10px] font-semibold text-white">{formatarDataCalendario(f.dia, 'diaMes')}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Antes × depois: lado a lado ou deslizando a cortina, zoom junto ou separado, trocar cada lado,
 * datas e marcações liga/desliga. O enquadramento vai para a imagem baixada.
 */
export function GaleriaComparar({ fotos, opcoes = [], rotuloPlano, pacienteId, onFechar, onTrocar, onExportar }) {
  const [modo, setModo] = useState('lado');
  const [ajustes, setAjustes] = useState([AJUSTE_INICIAL, AJUSTE_INICIAL]);
  const [junto, setJunto] = useState(true);
  const [datas, setDatas] = useState(true);
  const [marcacoes, setMarcacoes] = useState(false);
  const [cortina, setCortina] = useState(50);
  const [trocando, setTrocando] = useState(null);
  const palco = useRef(null);
  const [a, b] = fotos;

  const ajustar = (i) => (novo) =>
    setAjustes((prev) => (junto || modo === 'cortina' ? [novo, novo] : prev.map((p, j) => (j === i ? novo : p))));
  const moverCortina = (e) => {
    const box = palco.current?.getBoundingClientRect();
    if (!box?.width) return;
    setCortina(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
  };

  const procs = [...new Set([...(a?.procs || []), ...(b?.procs || [])].map((p) => p.nome))];
  const cores = Object.fromEntries([...(a?.procs || []), ...(b?.procs || [])].map((p) => [p.nome, p.cor || '#5eead4']));
  const dias = a && b ? diferencaDias(a.dia, b.dia) : 0;
  const plano = a?.planejamentoId && a.planejamentoId === b?.planejamentoId ? rotuloPlano?.(a.planejamentoId) : null;
  const ladoNome = (i) => (i === 0 ? 'antes' : 'depois');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comparar fotos"
      className="fixed inset-0 z-[240] flex flex-col text-white"
      style={{ background: 'radial-gradient(120% 90% at 50% 0%, #12312a 0%, #07120f 60%, #050b09 100%)' }}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-2 pt-3 sm:px-6">
        <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-64px)]">
          <p className="flex flex-wrap items-center gap-x-2 text-[16px] font-bold">
            {procs.length ? procs.map((n) => (
              <span key={n} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cores[n] }} aria-hidden />
                {n}
              </span>
            )) : 'Comparar fotos'}
          </p>
          <p className="mt-0.5 text-[13px] text-white/70">
            {formatarDataCalendario(a?.dia)} → {formatarDataCalendario(b?.dia)}
            {dias > 0 ? ` · ${dias} ${dias === 1 ? 'dia' : 'dias'} depois` : ''}
            {plano ? ` · ${plano}` : ''}
          </p>
        </div>
        <div className="flex rounded-full bg-white/10 p-1 max-sm:order-3" role="radiogroup" aria-label="Como comparar">
          {[['lado', 'Lado a lado', Columns2], ['cortina', 'Deslizar', SplitSquareHorizontal]].map(([id, rotulo, icone]) => {
            const Icone = icone;
            return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={modo === id}
              onClick={() => setModo(id)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ${modo === id ? 'bg-white text-[#0a2e23]' : 'text-white/80 hover:text-white'}`}
            >
              <Icone className="h-4 w-4" aria-hidden />
              {rotulo}
            </button>
            );
          })}
        </div>
        <button type="button" onClick={onFechar} aria-label="Fechar" className={BTN_ICONE}>
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 px-3 sm:px-6">
        {modo === 'lado' ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row">
            {[a, b].map((f, i) => f && (
              <div key={`${i}-${f.id}`} data-testid={`quadro-${ladoNome(i)}`} className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-white/10">
                <Imagem foto={f} pacienteId={pacienteId} marcacoes={marcacoes} ajuste={ajustes[i]} onAjuste={ajustar(i)} />
                {datas && <Legenda titulo={i === 0 ? 'Antes' : 'Depois'} foto={f} direita={i === 1} />}
                <div className={`absolute top-3 ${i === 1 ? 'right-3' : 'left-3'}`}>
                  <Controles lado={ladoNome(i)} ajuste={ajustes[i]} onAjuste={ajustar(i)} onTrocar={() => setTrocando(i)} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            ref={palco}
            data-testid="cortina"
            className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-white/10"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              moverCortina(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons) moverCortina(e);
            }}
          >
            <Imagem foto={a} pacienteId={pacienteId} marcacoes={marcacoes} ajuste={ajustes[0]} onAjuste={ajustar(0)} arrastavel={false} />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${cortina}%)` }}>
              <Imagem foto={b} pacienteId={pacienteId} marcacoes={marcacoes} ajuste={ajustes[1]} onAjuste={ajustar(1)} arrastavel={false} />
            </div>
            {datas && (
              <>
                <Legenda titulo="Antes" foto={a} />
                <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${cortina}%)` }}>
                  <Legenda titulo="Depois" foto={b} direita />
                </div>
              </>
            )}
            <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${cortina}%` }}>
              <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#0a2e23] shadow-lg">
                <SplitSquareHorizontal className="h-5 w-5" aria-hidden />
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(cortina)}
              onChange={(e) => setCortina(Number(e.target.value))}
              aria-label="Posição da cortina"
              className="sr-only"
            />
            <div className="absolute left-3 top-3">
              <Controles lado="as duas" ajuste={ajustes[0]} onAjuste={ajustar(0)} onTrocar={() => setTrocando(1)} />
            </div>
          </div>
        )}
        {trocando != null && (
          <Escolher
            fotos={opcoes}
            atual={fotos[trocando]?.id}
            lado={ladoNome(trocando)}
            pacienteId={pacienteId}
            onFechar={() => setTrocando(null)}
            onEscolher={(f) => {
              onTrocar(trocando, f);
              setTrocando(null);
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-3 sm:px-6">
        <Chave ligado={junto} onClick={() => setJunto((v) => !v)}>Zoom junto</Chave>
        <Chave ligado={datas} onClick={() => setDatas((v) => !v)}>Datas</Chave>
        <Chave ligado={marcacoes} onClick={() => setMarcacoes((v) => !v)}>Marcações</Chave>
        <span className="hidden flex-1 sm:block" />
        <button
          type="button"
          onClick={() => onExportar(modo === 'cortina' ? [ajustes[0], ajustes[0]] : ajustes)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#00a88e] px-5 text-[14px] font-bold text-white shadow-lg hover:bg-[#00957e]"
        >
          <Download className="h-5 w-5" aria-hidden />
          Baixar com marca d&apos;água
        </button>
      </div>
    </div>
  );
}

export default GaleriaComparar;
