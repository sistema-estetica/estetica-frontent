import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, EyeOff, Loader2, Move, RotateCw, Type, X } from 'lucide-react';
import { pacientesGaleriaApi } from '../../../services/api.js';
import { buildGaleriaArquivoFallbackPath } from '../../../hooks/usePacienteGaleriaArquivoBlobUrl.js';
import { ROTULO_MOMENTO, pontosDaFoto } from './galeriaAba.js';
import { formatarDataCalendario } from '../../../utils/datasClinica.js';
import { useConsultaDeMidia } from './useConsultaDeMidia.js';
import {
  FORMATOS_EXPORTACAO,
  POSICAO_TEXTO_INICIAL,
  canvasParaBlob,
  carregarImagemDeBlob,
  carregarFontesDaMarca,
  carregarLogo,
  montarCanvas,
  nomeDoArquivo,
} from './marcaDagua.js';

const BTN =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-bold transition-colors focus-visible:ring-2 focus-visible:ring-[#00a88e]';

/** Binário da foto: URL do item e, se falhar (link expirado), o GET autenticado /arquivo. */
async function blobDaFoto(foto, pacienteId) {
  try {
    return await pacientesGaleriaApi.fetchArquivoBlob(foto.url);
  } catch (e) {
    const reserva = buildGaleriaArquivoFallbackPath(pacienteId, foto.serverId);
    if (!reserva) throw e;
    return pacientesGaleriaApi.fetchArquivoBlob(reserva);
  }
}

const CONSULTA_COLUNAS = '(min-width: 900px), (orientation: landscape) and (min-width: 560px)';

/**
 * Baixar 1 foto ou o antes × depois com a marca d'água fixa (clínica + Esteli).
 * A pessoa escolhe o formato, se as datas aparecem e, em foto de mapa, se os pontos de aplicação (e as doses) vão junto.
 * @param {{ comPontos?: boolean }} props comPontos = começa com os pontos ligados (vindo do visualizador do mapa).
 */
export function GaleriaExportar({ fotos, ajustes, pacienteId, nomePaciente, clinica, comPontos = false, onFechar }) {
  const [formato, setFormato] = useState('4:5');
  const [rotulos, setRotulos] = useState(fotos.length > 1);
  const pontos = useMemo(() => fotos.map(pontosDaFoto), [fotos]);
  const temPontos = pontos.some((l) => l.length > 0);
  const temDoses = pontos.some((l) => l.some((p) => Number(p.quantidade) > 0));
  const [marcacoes, setMarcacoes] = useState(comPontos);
  const [doses, setDoses] = useState(false);
  // Complementos (15/12): girar/endireitar (foto única; o par vem ajustado da comparação), texto e áreas escondidas.
  const [giro, setGiro] = useState(0);
  const [inclina, setInclina] = useState(0);
  const [texto, setTexto] = useState('');
  const [posTexto, setPosTexto] = useState(POSICAO_TEXTO_INICIAL); // centro do texto, em fração da imagem
  const [caixaTexto, setCaixaTexto] = useState(null); // onde o texto ficou desenhado (para pegar e arrastar)
  const pegada = useRef(null);
  const [areas, setAreas] = useState([]);
  const [tipoArea, setTipoArea] = useState('desfoque');
  const [marcando, setMarcando] = useState(false);
  const [rascunho, setRascunho] = useState(null);
  const previaRef = useRef(null);
  const emColunas = useConsultaDeMidia(CONSULTA_COLUNAS);
  const inicio = useRef(null);
  const unica = fotos.length === 1;
  const ajustesFinais = useMemo(
    () => (unica ? [{ ...(ajustes?.[0] || { z: 1, x: 0, y: 0 }), giro: ((ajustes?.[0]?.giro || 0) + giro) % 360, inclina: (ajustes?.[0]?.inclina || 0) + inclina }] : ajustes),
    [unica, ajustes, giro, inclina],
  );

  const pontoNaPrevia = (e) => {
    const r = previaRef.current?.getBoundingClientRect();
    if (!r?.width) return null;
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const aoApertar = (e) => {
    if (!marcando) return;
    const p = pontoNaPrevia(e);
    if (!p) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    inicio.current = p;
    setRascunho({ x: p.x, y: p.y, w: 0, h: 0 });
  };
  const aoArrastar = (e) => {
    if (!marcando || !inicio.current) return;
    const p = pontoNaPrevia(e);
    if (!p) return;
    const a = inicio.current;
    setRascunho({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
  };
  const aoSoltar = () => {
    if (!inicio.current) return;
    inicio.current = null;
    const r = rascunho;
    setRascunho(null);
    if (r && r.w > 0.02 && r.h > 0.02) {
      setAreas((lista) => [...lista, { ...r, tipo: tipoArea, id: `${Date.now()}-${lista.length}` }]);
      setMarcando(false);
    }
  };
  // Texto: pega pela caixa e arrasta; o centro acompanha o dedo e a imagem é redesenhada no lugar novo.
  const pegarTexto = (e) => {
    const p = pontoNaPrevia(e);
    if (!p || !caixaTexto) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pegada.current = { p, centro: { x: caixaTexto.x + caixaTexto.w / 2, y: caixaTexto.y + caixaTexto.h / 2 } };
  };
  const arrastarTexto = (e) => {
    if (!pegada.current) return;
    const p = pontoNaPrevia(e);
    if (!p) return;
    const { p: de, centro } = pegada.current;
    const limite = (v) => Math.min(1, Math.max(0, v));
    setPosTexto({ x: limite(centro.x + p.x - de.x), y: limite(centro.y + p.y - de.y) });
  };
  const soltarTexto = () => {
    pegada.current = null;
  };
  const moverTextoPeloTeclado = (e) => {
    const passo = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!passo || !caixaTexto) return;
    e.preventDefault();
    const limite = (v) => Math.min(1, Math.max(0, v));
    setPosTexto({ x: limite(caixaTexto.x + caixaTexto.w / 2 + passo[0]), y: limite(caixaTexto.y + caixaTexto.h / 2 + passo[1]) });
  };
  const [imagens, setImagens] = useState(null);
  const [erro, setErro] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [previa, setPrevia] = useState(null);
  const canvasRef = useRef(null);

  // O endereço do logo é assinado e a tela o renova de tempos em tempos. Ele é lido na hora de carregar;
  // a troca do endereço, sozinha, não recarrega as fotos nem refaz a prévia.
  const logoUrlRef = useRef(clinica?.logoUrl);
  useEffect(() => {
    logoUrlRef.current = clinica?.logoUrl;
  });
  const temLogo = Boolean(clinica?.logoUrl);

  useEffect(() => {
    let vivo = true;
    const liberar = [];
    setErro(null);
    setImagens(null);
    Promise.all([
      Promise.all(
        fotos.map(async (f) => {
          const r = await carregarImagemDeBlob(await blobDaFoto(f, pacienteId));
          liberar.push(r.liberar);
          return r.img;
        }),
      ),
      carregarLogo(temLogo ? logoUrlRef.current : null),
      carregarFontesDaMarca(),
    ])
      .then(([imgs, logo]) => {
        if (vivo) setImagens({ imgs, logo });
      })
      .catch(() => {
        if (vivo) setErro('Não foi possível carregar a foto. Confira a conexão e tente de novo.');
      });
    return () => {
      vivo = false;
      liberar.forEach((fn) => fn());
    };
  }, [fotos, pacienteId, temLogo, tentativa]);

  useEffect(() => {
    if (!imagens) return;
    try {
      const canvas = montarCanvas({
        fotos: fotos.map((f, i) => ({
          img: imagens.imgs[i],
          titulo: fotos.length > 1 ? (i === 0 ? 'Antes' : 'Depois') : ROTULO_MOMENTO[f.momento] || 'Foto',
          data: formatarDataCalendario(f.dia),
          ajuste: ajustesFinais?.[i],
          pontos: pontos[i],
        })),
        formato,
        rotulos,
        marcacoes: temPontos && marcacoes,
        doses: temPontos && marcacoes && doses,
        areas,
        texto,
        posTexto,
        clinica: { nome: clinica?.nome || '', logo: imagens.logo },
      });
      canvasRef.current = canvas;
      setCaixaTexto(canvas.caixaTexto || null);
      setPrevia(canvas.toDataURL('image/jpeg', 0.8));
    } catch {
      setErro('Não foi possível montar a imagem.');
    }
  }, [imagens, formato, rotulos, fotos, ajustesFinais, clinica?.nome, pontos, temPontos, marcacoes, doses, areas, texto, posTexto]);

  const baixar = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await canvasParaBlob(canvasRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nomeDoArquivo(nomePaciente, fotos.length, formato);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErro('Não foi possível gerar o arquivo.');
    }
  };

  const conteudo = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Baixar imagem com marca d'água"
      className="fixed inset-0 z-[240] flex items-end justify-center bg-black/60 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div className={`flex max-h-[95dvh] w-full flex-col gap-3 rounded-t-2xl bg-white p-4 sm:rounded-2xl sm:p-5 ${emColunas ? 'max-w-5xl' : 'max-w-lg'}`}>
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-[17px] font-bold text-[#0f172a]">Baixar imagem</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className={`${BTN} px-3 text-[#475569] hover:bg-[#f1f5f9]`}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {/* Em tela larga ou deitada: prévia à esquerda, sempre à vista, e as opções rolando à direita.
            Em pé: prévia presa em cima e só as opções rolam. A prévia nunca sai da tela enquanto se ajusta. */}
        <div className={`flex min-h-0 flex-1 gap-4 ${emColunas ? 'flex-row' : 'flex-col'}`}>
          <div className={`flex shrink-0 items-center justify-center rounded-xl bg-[#f1f5f9] p-3 ${emColunas ? 'min-h-0 min-w-0 flex-1 self-stretch' : 'min-h-[180px]'}`}>
            {erro ? (
              <div className="flex flex-col items-center gap-3 text-center">
                <p className="text-[14px] text-[#b91c1c]">{erro}</p>
                <button type="button" onClick={() => setTentativa((t) => t + 1)} className={`${BTN} bg-white text-[#0f172a] shadow-sm`}>
                  Tentar de novo
                </button>
              </div>
            ) : previa && imagens ? (
              <div
                ref={previaRef}
                className={`relative inline-block select-none ${marcando ? 'cursor-crosshair touch-none' : ''}`}
                onPointerDown={aoApertar}
                onPointerMove={aoArrastar}
                onPointerUp={aoSoltar}
                onPointerCancel={aoSoltar}
              >
                <img src={previa} alt="Prévia da imagem com marca d'água" draggable={false} className={`block h-auto w-auto max-w-full rounded-lg shadow ${emColunas ? 'max-h-[calc(95dvh-130px)]' : 'max-h-[36dvh]'}`} />
                {areas.map((a) => (
                  <span
                    key={a.id}
                    className="absolute rounded-md border-2 border-dashed border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,.35)]"
                    style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%` }}
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setAreas((l) => l.filter((x) => x.id !== a.id))}
                      aria-label="Tirar esta área"
                      className="absolute -right-3 -top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0f172a] shadow ring-1 ring-black/10 toque:h-9 toque:w-9"
                    >
                      <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                    </button>
                  </span>
                ))}
                {caixaTexto && !marcando && (
                  <button
                    type="button"
                    aria-label="Texto da imagem: arraste para escolher o lugar"
                    title="Arraste para escolher o lugar"
                    onPointerDown={pegarTexto}
                    onPointerMove={arrastarTexto}
                    onPointerUp={soltarTexto}
                    onPointerCancel={soltarTexto}
                    onKeyDown={moverTextoPeloTeclado}
                    className="absolute cursor-move touch-none rounded-lg border-2 border-dashed border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a88e]"
                    style={{ left: `${caixaTexto.x * 100}%`, top: `${caixaTexto.y * 100}%`, width: `${caixaTexto.w * 100}%`, height: `${caixaTexto.h * 100}%` }}
                  >
                    <span className="absolute -right-3 -top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0f172a] shadow ring-1 ring-black/10" aria-hidden>
                      <Move className="h-4 w-4" strokeWidth={2.25} />
                    </span>
                  </button>
                )}
                {rascunho && (
                  <span
                    className="pointer-events-none absolute rounded-md border-2 border-white bg-white/20"
                    style={{ left: `${rascunho.x * 100}%`, top: `${rascunho.y * 100}%`, width: `${rascunho.w * 100}%`, height: `${rascunho.h * 100}%` }}
                  />
                )}
                {marcando && !rascunho && (
                  <span className="pointer-events-none absolute inset-x-2 bottom-2 rounded-lg bg-black/65 px-3 py-2 text-center text-[13px] font-medium text-white">
                    Arraste sobre a foto para marcar a área
                  </span>
                )}
              </div>
            ) : (
              <Loader2 className="h-7 w-7 animate-spin text-[#00a88e]" aria-label="Montando a imagem" />
            )}
          </div>
          <div className={`flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain pr-1 ${emColunas ? 'w-[min(380px,46%)] shrink-0' : 'flex-1'}`}>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Formato">
              {FORMATOS_EXPORTACAO.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={formato === f.id}
                  onClick={() => {
                    if (f.id !== formato) setAreas([]);
                    setFormato(f.id);
                  }}
                  className={`${BTN} flex-1 border ${formato === f.id ? 'border-[#00a88e] bg-[#e6f7f5] text-[#00775f]' : 'border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'}`}
                >
                  {f.rotulo}
                </button>
              ))}
            </div>

            {unica && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <button
                  type="button"
                  onClick={() => setGiro((g) => (g + 90) % 360)}
                  className={`${BTN} border border-[#e2e8f0] text-[#334155] hover:bg-[#f8fafc]`}
                >
                  <RotateCw className="h-4 w-4" aria-hidden />
                  Girar
                </button>
                <label className="flex min-h-[44px] min-w-[200px] flex-1 items-center gap-3 text-[13px] font-medium text-[#475569]">
                  Endireitar
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.5}
                    value={inclina}
                    onChange={(e) => setInclina(Number(e.target.value))}
                    onDoubleClick={() => setInclina(0)}
                    aria-label="Endireitar a foto"
                    className="h-2 flex-1 accent-[#00a88e]"
                  />
                  <span className="w-10 text-right tabular-nums">{inclina > 0 ? '+' : ''}{inclina}°</span>
                </label>
              </div>
            )}

            <div className="flex flex-col gap-2 rounded-xl border border-[#e2e8f0] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[#0f172a]">
                  <EyeOff className="h-4 w-4 text-[#64748b]" aria-hidden />
                  Esconder uma área
                </span>
                <div className="ml-auto flex rounded-lg bg-[#f1f5f9] p-0.5" role="radiogroup" aria-label="Como esconder">
                  {[['desfoque', 'Desfocar'], ['tarja', 'Tarja']].map(([id, r]) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={tipoArea === id}
                      onClick={() => setTipoArea(id)}
                      className={`min-h-[36px] rounded-md px-3 text-[13px] font-semibold toque:min-h-[44px] ${tipoArea === id ? 'bg-white text-[#0f172a] shadow-sm' : 'text-[#64748b]'}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[12.5px] leading-snug text-[#64748b]">
                Para preservar o anonimato do paciente (olhos, tatuagem, sinal), como pede a regra de publicidade do CFM.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={marcando}
                  onClick={() => setMarcando((v) => !v)}
                  disabled={!previa}
                  className={`${BTN} border ${marcando ? 'border-[#00a88e] bg-[#e6f7f5] text-[#00775f]' : 'border-[#e2e8f0] text-[#334155] hover:bg-[#f8fafc]'} disabled:opacity-50`}
                >
                  {marcando ? 'Cancelar marcação' : 'Marcar área na foto'}
                </button>
                {areas.length > 0 && (
                  <button type="button" onClick={() => setAreas([])} className="min-h-[44px] px-2 text-[13px] font-semibold text-[#0f766e] hover:underline">
                    Tirar todas ({areas.length})
                  </button>
                )}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[#0f172a]">
                <Type className="h-4 w-4 text-[#64748b]" aria-hidden />
                Texto na imagem <span className="font-normal text-[#94a3b8]">(opcional)</span>
              </span>
              <input
                type="text"
                value={texto}
                maxLength={90}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Ex.: Toxina · 15 dias depois"
                className="min-h-[44px] rounded-xl border border-[#e2e8f0] px-3 text-[14px] text-[#0f172a] outline-none placeholder:text-[#94a3b8] focus:border-[#00a88e]"
              />
            </label>
            {texto.trim() && (
              <p className="-mt-2 flex items-center gap-1.5 text-[12.5px] text-[#64748b]">
                <Move className="h-3.5 w-3.5 shrink-0" aria-hidden />
                Arraste o texto na prévia para escolher onde ele fica.
              </p>
            )}
            {!/resultados variam/i.test(texto) && (
              <button
                type="button"
                onClick={() => setTexto((t) => (t.trim() ? `${t.trim()} · Resultados variam de pessoa para pessoa` : 'Resultados variam de pessoa para pessoa'))}
                className="-mt-2 self-start rounded-full border border-dashed border-[#cbd5e1] px-3 py-1.5 text-[12.5px] font-medium text-[#475569] hover:border-[#00a88e] hover:text-[#0f766e] toque:min-h-[44px]"
              >
                + Resultados variam de pessoa para pessoa
              </button>
            )}

            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-[#334155]">
              <input type="checkbox" checked={rotulos} onChange={(e) => setRotulos(e.target.checked)} className="h-5 w-5 accent-[#00a88e]" />
              {fotos.length > 1 ? 'Escrever “Antes” e “Depois” com a data' : 'Escrever o momento e a data na foto'}
            </label>
            {temPontos && (
              <div className="-mt-2 flex flex-col">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-[#334155]">
                  <input type="checkbox" checked={marcacoes} onChange={(e) => setMarcacoes(e.target.checked)} className="h-5 w-5 accent-[#00a88e]" />
                  Mostrar os pontos de aplicação
                </label>
                {marcacoes && temDoses && (
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 pl-8 text-[14px] text-[#334155]">
                    <input type="checkbox" checked={doses} onChange={(e) => setDoses(e.target.checked)} className="h-5 w-5 accent-[#00a88e]" />
                    Com a dose de cada ponto
                  </label>
                )}
              </div>
            )}
            <p className="text-[13px] text-[#475569]">Marca d&apos;água fixa: sua clínica no alto à esquerda, Esteli assinando embaixo. A foto guardada no prontuário não muda.</p>

            <button type="button" onClick={baixar} disabled={!previa || !!erro} className={`${BTN} bg-[#00a88e] text-white hover:bg-[#00957e] disabled:opacity-50`}>
              <Download className="h-5 w-5" aria-hidden />
              Baixar imagem
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body ? createPortal(conteudo, document.body) : conteudo;
}

export default GaleriaExportar;
