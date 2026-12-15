import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { ReactCompareSlider } from 'react-compare-slider';
import { ChevronsLeftRight, Columns2, Download, Link2, Minus, Plus, Repeat, RotateCcw, RotateCw, SlidersHorizontal, Unlink2, X } from 'lucide-react';
import { diferencaDias, formatarDataCalendario } from '../../../utils/datasClinica.js';
import { GIRO_INICIAL, ZOOM_MAX, ZOOM_MIN, escalaParaCobrir, estadoParaAjuste, rotuloCurtoDaFoto } from './galeriaAba.js';
import { FotoGaleria } from './FotoGaleria.jsx';
import './galeriaComparar.css';

const MARCELLUS = { fontFamily: 'Marcellus, Georgia, serif', letterSpacing: '0.18em' };
const ESTADO_INICIAL = { scale: 1, positionX: 0, positionY: 0 };
const PERTO = (a, b) => Math.abs(a - b) < 0.5;
const BTN_REDONDO =
  'inline-flex h-11 w-11 items-center justify-center rounded-full text-white/85 transition-colors duration-150 hover:bg-white/10 hover:text-white disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5eead4]';
const NOME_LADO = ['antes', 'depois'];

/** Foto com zoom (pinça, roda, duplo toque) e arrasto; o estado sai por onMudou para sincronizar o outro lado. */
function FotoComZoom({ foto, pacienteId, apiRef, onMudou, giro = GIRO_INICIAL }) {
  const graus = (giro.giro || 0) + (giro.inclina || 0);
  return (
    <TransformWrapper
      ref={apiRef}
      minScale={ZOOM_MIN}
      maxScale={ZOOM_MAX}
      limitToBounds
      centerZoomedOut
      doubleClick={{ mode: 'toggle', step: 1.2, animationTime: 220 }}
      wheel={{ step: 0.06 }}
      pinch={{ step: 6 }}
      panning={{ velocityDisabled: true, excluded: ['galeria-sem-arrasto'] }}
      onTransform={(ref, estado) => onMudou?.(ref, estado)}
    >
      <TransformComponent wrapperClass="!h-full !w-full" contentClass="!h-full !w-full">
        <div className="pointer-events-none h-full w-full select-none overflow-hidden" draggable={false}>
          <div
            className="h-full w-full transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={graus ? { transform: `rotate(${graus}deg) scale(${escalaParaCobrir(graus)})` } : undefined}
          >
            <FotoGaleria foto={foto} pacienteId={pacienteId} marcacoes={false} density="preview" />
          </div>
        </div>
      </TransformComponent>
    </TransformWrapper>
  );
}

/** Chave em pílula (Zoom junto). */
function Chave({ ligado, onClick, iconeLigado, iconeDesligado, children }) {
  const Icone = ligado ? iconeLigado : iconeDesligado;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      onClick={onClick}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 ${ligado ? 'bg-white/[0.14] text-white ring-1 ring-white/25' : 'text-white/60 hover:text-white'}`}
    >
      <Icone className="h-4 w-4" aria-hidden />
      {children}
    </button>
  );
}

/** Escolher outra foto para um lado, numa folha que sobe de baixo. */
function Escolher({ fotos, atual, outra, pacienteId, lado, onEscolher, onFechar }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/40 motion-safe:animate-[galeria-surge_160ms_ease-out]" onClick={onFechar}>
      <div
        role="dialog"
        aria-label={`Trocar a foto do ${lado}`}
        className="rounded-t-3xl bg-[#0d1a16]/95 px-4 pb-5 pt-3 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl motion-safe:animate-[galeria-sobe_220ms_cubic-bezier(.2,.8,.2,1)] sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden />
        <div className="mb-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-white">Trocar o {lado}</p>
            <p className="text-[12.5px] text-white/55">Da mais recente à mais antiga</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className={BTN_REDONDO}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
          {fotos.filter((f) => f.id !== outra).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onEscolher(f)}
              aria-label={`${rotuloCurtoDaFoto(f)} · ${formatarDataCalendario(f.dia)}`}
              aria-current={f.id === atual}
              className="group w-24 shrink-0 text-left focus-visible:outline-none"
            >
              <span className={`block aspect-[4/5] overflow-hidden rounded-2xl ring-2 transition ${f.id === atual ? 'ring-[#5eead4]' : 'ring-transparent group-hover:ring-white/40 group-focus-visible:ring-white/60'}`}>
                <FotoGaleria foto={f} pacienteId={pacienteId} marcacoes={false} />
              </span>
              <span className="mt-1.5 block truncate text-[12px] font-semibold text-white/90">{rotuloCurtoDaFoto(f)}</span>
              <span className="block text-[11.5px] text-white/50">{formatarDataCalendario(f.dia)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Girar 90° e endireitar (±15°) uma foto da comparação, sem mudar a original. A foto fica visível acima. */
function Ajustar({ lado, valor, onMudar, onFechar }) {
  const mudou = valor.giro || valor.inclina;
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end" onClick={onFechar}>
      <div
        role="dialog"
        aria-label={`Ajustar a foto do ${lado}`}
        className="mx-auto w-full max-w-xl rounded-t-3xl bg-[#0d1a16]/95 px-4 pb-5 pt-3 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl motion-safe:animate-[galeria-sobe_220ms_cubic-bezier(.2,.8,.2,1)] sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden />
        <div className="mb-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-white">Ajustar o {lado}</p>
            <p className="text-[12.5px] text-white/55">Só nesta comparação e na imagem baixada. A foto original não muda.</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className={BTN_REDONDO}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <button
            type="button"
            onClick={() => onMudar({ ...valor, giro: ((valor.giro || 0) + 90) % 360 })}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/[0.1] px-4 text-[13px] font-semibold text-white ring-1 ring-white/15 hover:bg-white/[0.16]"
          >
            <RotateCw className="h-4 w-4" aria-hidden />
            Girar 90°
          </button>
          <label className="flex min-h-[44px] min-w-[220px] flex-1 items-center gap-3 text-[13px] font-medium text-white/75">
            Endireitar
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={valor.inclina || 0}
              onChange={(e) => onMudar({ ...valor, inclina: Number(e.target.value) })}
              aria-label={`Endireitar a foto do ${lado}`}
              className="h-2 flex-1 accent-[#5eead4]"
            />
            <span className="w-11 text-right tabular-nums text-white/85">{valor.inclina > 0 ? '+' : ''}{valor.inclina || 0}°</span>
          </label>
          {mudou ? (
            <button type="button" onClick={() => onMudar(GIRO_INICIAL)} className="min-h-[44px] px-1 text-[13px] font-semibold text-[#5eead4] hover:underline">
              Voltar ao original
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Antes × depois. Lado a lado (zoom e arrasto juntos, pinça, roda e duplo toque) ou Deslizar (cortina).
 * Cada legenda fica presa à sua foto: nada de degradê empilhado por cima da imagem.
 * O enquadramento escolhido vai para a imagem baixada.
 */
export function GaleriaComparar({ fotos, opcoes = [], rotuloPlano, pacienteId, onFechar, onTrocar, onExportar }) {
  const [modo, setModo] = useState('lado');
  const [junto, setJunto] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [trocando, setTrocando] = useState(null);
  const [ajustando, setAjustando] = useState(null);
  const [giros, setGiros] = useState([GIRO_INICIAL, GIRO_INICIAL]);
  const apiA = useRef(null);
  const apiB = useRef(null);
  const estados = useRef([ESTADO_INICIAL, ESTADO_INICIAL]);
  const quadros = useRef([null, null]);
  const [a, b] = fotos;

  const sincronizar = useCallback(
    (i) => (_ref, estado) => {
      estados.current[i] = estado;
      if (i === 0 || !junto) setZoom(estado.scale);
      if (!junto && modo === 'lado') return;
      const outro = (i === 0 ? apiB : apiA).current;
      const s = outro?.instance?.state || outro?.state;
      if (!outro || !s) return;
      if (PERTO(s.positionX, estado.positionX) && PERTO(s.positionY, estado.positionY) && Math.abs(s.scale - estado.scale) < 0.001) return;
      outro.setTransform(estado.positionX, estado.positionY, estado.scale, 0);
    },
    [junto, modo],
  );

  const aproximar = (passo) => {
    const alvos = junto || modo === 'cortina' ? [apiA] : [apiA, apiB];
    alvos.forEach((r) => (passo > 0 ? r.current?.zoomIn(0.4, 200) : r.current?.zoomOut(0.4, 200)));
  };
  const voltar = () => [apiA, apiB].forEach((r) => r.current?.resetTransform(220));

  useEffect(() => {
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      if (ajustando != null) setAjustando(null);
      else if (trocando != null) setTrocando(null);
      else onFechar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [trocando, ajustando, onFechar]);

  // foto trocada: o ajuste daquele lado volta ao original
  useEffect(() => {
    setGiros((g) => [GIRO_INICIAL, g[1]]);
  }, [a?.id]);
  useEffect(() => {
    setGiros((g) => [g[0], GIRO_INICIAL]);
  }, [b?.id]);

  // novo modo ou nova foto: os quadros mudam, começa enquadrado
  useEffect(() => {
    estados.current = [ESTADO_INICIAL, ESTADO_INICIAL];
    setZoom(1);
  }, [modo, a?.id, b?.id]);

  const baixar = () => {
    const ajustes = [0, 1].map((i) => {
      const el = quadros.current[i];
      return estadoParaAjuste(estados.current[i], el?.offsetWidth, el?.offsetHeight);
    });
    const base = modo === 'cortina' ? [ajustes[0], ajustes[0]] : ajustes;
    onExportar(base.map((aj, i) => ({ ...aj, ...giros[i] })));
  };

  const procs = [...new Map([...(a?.procs || []), ...(b?.procs || [])].map((p) => [p.nome, p.cor || '#5eead4'])).entries()];
  const dias = a && b ? diferencaDias(a.dia, b.dia) : 0;
  const plano = a?.planejamentoId && a.planejamentoId === b?.planejamentoId ? rotuloPlano?.(a.planejamentoId) : null;
  const textoDias = dias > 0 ? `${dias} ${dias === 1 ? 'dia' : 'dias'} depois` : 'no mesmo dia';

  const legendaAbaixo = (f, i) => (
    <figcaption className="flex items-end gap-2 pt-3">
      <div className="min-w-0 flex-1">
        <p className="text-[17px] uppercase leading-none text-white sm:text-[19px]" style={MARCELLUS}>{i === 0 ? 'Antes' : 'Depois'}</p>
        <p className="mt-1.5 truncate text-[12.5px] text-white/55">
          {formatarDataCalendario(f.dia)}
          {f.momento !== (i === 0 ? 'antes' : 'depois') ? ` · ${rotuloCurtoDaFoto(f)}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setAjustando(i)}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-white/70 ring-1 ring-white/15 transition-colors hover:bg-white/10 hover:text-white toque:min-h-[44px]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
        Ajustar
      </button>
      <button
        type="button"
        onClick={() => setTrocando(i)}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-white/70 ring-1 ring-white/15 transition-colors hover:bg-white/10 hover:text-white toque:min-h-[44px]"
      >
        <Repeat className="h-3.5 w-3.5" aria-hidden />
        Trocar
      </button>
    </figcaption>
  );

  const selo = (texto, direita) => (
    <span
      className={`pointer-events-none absolute top-3 z-[1] rounded-full bg-black/35 px-3 py-1.5 text-[11.5px] uppercase text-white ring-1 ring-white/20 backdrop-blur-md ${direita ? 'right-3' : 'left-3'}`}
      style={MARCELLUS}
    >
      {texto}
    </span>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comparar fotos"
      className="fixed inset-0 z-[240] flex flex-col overflow-hidden text-white motion-safe:animate-[galeria-surge_200ms_ease-out]"
      style={{ background: 'radial-gradient(120% 80% at 50% -10%, #173a32 0%, #0a1714 55%, #060d0b 100%)' }}
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pb-3 pt-4 sm:px-8">
        <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-60px)]">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] font-semibold tracking-[-0.01em]">
            {procs.length ? procs.map(([nome, cor]) => (
              <span key={nome} className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white/15" style={{ backgroundColor: cor }} aria-hidden />
                {nome}
              </span>
            )) : 'Comparar fotos'}
          </p>
          <p className="mt-1 text-[13px] text-white/55">
            <span className="whitespace-nowrap max-sm:hidden">{formatarDataCalendario(a?.dia)} → {formatarDataCalendario(b?.dia)}</span>
            <span className="whitespace-nowrap sm:hidden">{formatarDataCalendario(a?.dia, 'diaMes')} → {formatarDataCalendario(b?.dia, 'diaMes')}</span>
            <span className="mx-1.5 text-white/25">·</span>
            <span className="whitespace-nowrap font-semibold text-[#5eead4]">{textoDias}</span>
            {plano ? <><span className="mx-1.5 text-white/25 max-sm:hidden">·</span><span className="max-sm:block max-sm:truncate">{plano}</span></> : null}
          </p>
        </div>
        <div className="relative flex rounded-full bg-white/[0.07] p-1 ring-1 ring-white/10 max-sm:order-3 max-sm:w-full" role="radiogroup" aria-label="Como comparar">
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-lg transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
            style={{ transform: modo === 'cortina' ? 'translateX(100%)' : 'none' }}
          />
          {[['lado', 'Lado a lado', Columns2], ['cortina', 'Deslizar', ChevronsLeftRight]].map(([id, rotulo, icone]) => {
            const Icone = icone;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={modo === id}
                onClick={() => setModo(id)}
                className={`relative z-[1] inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-colors duration-200 ${modo === id ? 'text-[#0a2e23]' : 'text-white/70 hover:text-white'}`}
              >
                <Icone className="h-4 w-4" aria-hidden />
                {rotulo}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onFechar} aria-label="Fechar" className={BTN_REDONDO}>
          <X className="h-6 w-6" aria-hidden />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-8">
        {modo === 'lado' ? (
          <div key="lado" className="flex h-full w-full items-center justify-center gap-4 max-sm:flex-col max-sm:gap-2 sm:gap-6 motion-safe:animate-[galeria-entra_240ms_ease-out]">
            {[a, b].map((f, i) => f && (
              <figure key={`${i}-${f.id}`} className="flex h-full min-h-0 min-w-0 justify-center max-sm:h-1/2 max-sm:w-full sm:max-w-[calc(50%-12px)] sm:flex-1 sm:pb-[68px]">
                <div className="relative aspect-[4/5] h-full max-w-full">
                  <div
                    ref={(el) => {
                      quadros.current[i] = el;
                    }}
                    data-testid={`quadro-${NOME_LADO[i]}`}
                    className="absolute inset-0 overflow-hidden rounded-[22px] bg-black shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)] ring-1 ring-white/10"
                  >
                    <FotoComZoom foto={f} pacienteId={pacienteId} apiRef={i === 0 ? apiA : apiB} onMudou={sincronizar(i)} giro={giros[i]} />
                    <span className="sm:hidden">{selo(`${i === 0 ? 'Antes' : 'Depois'} · ${formatarDataCalendario(f.dia, 'diaMes')}`, false)}</span>
                    <span className="absolute bottom-3 right-3 z-[1] flex gap-2 sm:hidden">
                      <button
                        type="button"
                        onClick={() => setAjustando(i)}
                        aria-label={`Ajustar a foto do ${NOME_LADO[i]}`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white ring-1 ring-white/20 backdrop-blur-md"
                      >
                        <SlidersHorizontal className="h-4 w-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrocando(i)}
                        aria-label={`Trocar a foto do ${NOME_LADO[i]}`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white ring-1 ring-white/20 backdrop-blur-md"
                      >
                        <Repeat className="h-4 w-4" aria-hidden />
                      </button>
                    </span>
                  </div>
                  <div className="absolute inset-x-1 top-full hidden sm:block">{legendaAbaixo(f, i)}</div>
                </div>
              </figure>
            ))}
          </div>
        ) : (
          <div key="cortina" className="flex h-full w-full flex-col items-center justify-center motion-safe:animate-[galeria-entra_240ms_ease-out]">
            <div
              ref={(el) => {
                quadros.current[0] = el;
                quadros.current[1] = el;
              }}
              data-testid="cortina"
              className="galeria-cortina relative aspect-[4/5] h-full min-h-0 max-w-full overflow-hidden rounded-[22px] bg-black shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)] ring-1 ring-white/10"
            >
              <ReactCompareSlider
                style={{ width: '100%', height: '100%' }}
                onlyHandleDraggable
                keyboardIncrement="2%"
                itemOne={
                  <div className="relative h-full w-full">
                    <FotoComZoom foto={a} pacienteId={pacienteId} apiRef={apiA} onMudou={sincronizar(0)} giro={giros[0]} />
                    {selo(`Antes · ${formatarDataCalendario(a.dia, 'diaMes')}`, false)}
                  </div>
                }
                itemTwo={
                  <div className="relative h-full w-full">
                    <FotoComZoom foto={b} pacienteId={pacienteId} apiRef={apiB} onMudou={sincronizar(1)} giro={giros[1]} />
                    {selo(`Depois · ${formatarDataCalendario(b.dia, 'diaMes')}`, true)}
                  </div>
                }
                handle={
                  <div className="galeria-sem-arrasto pointer-events-auto relative flex h-full w-11 cursor-ew-resize touch-none items-center justify-center" aria-hidden>
                    <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-white/95 shadow-[0_0_12px_rgba(0,0,0,.45)]" />
                    <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0a2e23] shadow-[0_8px_24px_rgba(0,0,0,.4)] ring-4 ring-white/25 transition-transform duration-150 hover:scale-105">
                      <ChevronsLeftRight className="h-5 w-5" strokeWidth={2.25} />
                    </span>
                  </div>
                }
              />
            </div>
            <p className="pt-3 text-center text-[12.5px] text-white/45">Arraste a alça para revelar o depois · aproxime com dois dedos ou a roda do mouse</p>
          </div>
        )}
        {ajustando != null && (
          <Ajustar
            lado={NOME_LADO[ajustando]}
            valor={giros[ajustando]}
            onMudar={(v) => setGiros((g) => g.map((x, i) => (i === ajustando ? v : x)))}
            onFechar={() => setAjustando(null)}
          />
        )}
        {trocando != null && (
          <Escolher
            fotos={opcoes}
            atual={fotos[trocando]?.id}
            outra={fotos[1 - trocando]?.id}
            lado={NOME_LADO[trocando]}
            pacienteId={pacienteId}
            onFechar={() => setTrocando(null)}
            onEscolher={(f) => {
              onTrocar(trocando, f);
              setTrocando(null);
            }}
          />
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-2 px-4 pb-4 pt-3 sm:justify-between sm:px-8">
        <div className="flex items-center gap-1">
          <div className="flex items-center rounded-full bg-white/[0.07] ring-1 ring-white/10">
            <button type="button" aria-label="Afastar" disabled={zoom <= ZOOM_MIN + 0.01} onClick={() => aproximar(-1)} className={BTN_REDONDO}>
              <Minus className="h-5 w-5" aria-hidden />
            </button>
            <span className="w-12 text-center text-[13px] font-semibold tabular-nums text-white/85" aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Aproximar" disabled={zoom >= ZOOM_MAX - 0.01} onClick={() => aproximar(1)} className={BTN_REDONDO}>
              <Plus className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" aria-label="Voltar ao enquadramento" disabled={zoom <= ZOOM_MIN + 0.01} onClick={voltar} className={BTN_REDONDO}>
              <RotateCcw className="h-[18px] w-[18px]" aria-hidden />
            </button>
          </div>
          {modo === 'lado' && (
            <Chave ligado={junto} onClick={() => setJunto((v) => !v)} iconeLigado={Link2} iconeDesligado={Unlink2}>
              Zoom junto
            </Chave>
          )}
        </div>
        <button
          type="button"
          onClick={baixar}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#00a88e] px-6 text-[14px] font-bold text-white shadow-[0_10px_30px_-10px_rgba(0,168,142,.8)] transition-colors hover:bg-[#00b89c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5eead4] max-sm:w-full max-sm:justify-center"
        >
          <Download className="h-5 w-5" aria-hidden />
          Baixar com marca d&apos;água
        </button>
      </footer>
    </div>
  );
}

export default GaleriaComparar;
