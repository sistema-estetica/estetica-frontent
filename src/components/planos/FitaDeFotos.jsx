import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GaleriaArquivoImage } from '../patients/GaleriaArquivoImage.jsx';
import { formatarDataCalendario, normalizarDataCalendario } from '../../utils/datasClinica.js';
import { BOTAO_DA_FITA as BOTAO, LADO_DA_MINIATURA as LADO, VAO_DA_FITA as VAO, inicioDaJanela, quantasCabem } from './fitaDeFotosJanela.js';

const diaDaFoto = (f) => normalizarDataCalendario(f?.dataReferencia) || null;

/**
 * Fita de miniaturas do visualizador de fotos do plano.
 * Não rola de lado: mostra só as miniaturas que cabem (a foto atual sempre à vista) e as setas passam
 * de página em página. Com muitas fotos só as visíveis são carregadas, então abrir fica leve.
 * Um traço com a data separa um dia do outro.
 */
export function FitaDeFotos({ fotos, indice, onEscolher, pacienteId }) {
  const ref = useRef(null);
  const [cabem, setCabem] = useState(8);
  const total = fotos.length;

  // a largura é medida pelo observador (ele já avisa ao começar a observar); sem ele, vale o padrão de 8
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setCabem(quantasCabem(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [inicio, setInicio] = useState(() => inicioDaJanela(indice, cabem, total));
  // foto atual mudou (setas, teclado) ou a largura mudou: a janela acompanha, sem tirar a foto de vista
  const chave = `${indice}|${cabem}|${total}`;
  const [chaveVista, setChaveVista] = useState(chave);
  if (chaveVista !== chave) {
    setChaveVista(chave);
    const dentro = indice >= inicio && indice < inicio + cabem;
    setInicio(dentro ? Math.min(inicio, Math.max(0, total - cabem)) : inicioDaJanela(indice, cabem, total));
  }

  const pagina = useCallback(
    (sentido) => setInicio((atual) => Math.min(Math.max(0, atual + sentido * cabem), Math.max(0, total - cabem))),
    [cabem, total],
  );

  if (total <= 1) return null;
  const temPaginas = total > cabem;
  const fim = Math.min(total, inicio + cabem);
  const visiveis = fotos.slice(inicio, fim);
  const seta =
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a88e]';

  return (
    <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-3 pb-2 pt-1.5" data-testid="fita-de-fotos">
      <div ref={ref} className="flex items-end justify-center overflow-hidden" style={{ gap: VAO }}>
        {temPaginas && (
          <button type="button" onClick={() => pagina(-1)} disabled={inicio === 0} aria-label="Fotos anteriores" title="Fotos anteriores" className={seta}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        )}
        <div className="flex min-w-0 items-end justify-center" style={{ gap: VAO }} role="listbox" aria-label="Fotos" aria-orientation="horizontal">
          {visiveis.map((f, i) => {
            const idx = inicio + i;
            const ativo = idx === indice;
            const dia = diaDaFoto(f);
            const anterior = idx > 0 ? diaDaFoto(fotos[idx - 1]) : null;
            const mudouODia = dia && (idx === 0 || i === 0 || dia !== anterior);
            const rotulo = `Foto ${idx + 1} de ${total}${dia ? ` · ${formatarDataCalendario(dia)}` : ''}${f.descricaoLegenda ? ` · ${f.descricaoLegenda}` : ''}`;
            return (
              <div key={f.serverId || f.id || f.fotoId || idx} className="flex shrink-0 flex-col items-center gap-0.5">
                <span className={`h-[14px] whitespace-nowrap text-[10px] font-semibold leading-[14px] ${mudouODia ? 'text-slate-500' : 'text-transparent'}`} aria-hidden>
                  {mudouODia ? formatarDataCalendario(dia, 'diaMes') : '·'}
                </span>
                <button
                  type="button"
                  role="option"
                  aria-selected={ativo}
                  aria-label={rotulo}
                  title={rotulo}
                  onClick={() => onEscolher(idx)}
                  style={{ width: LADO, height: LADO }}
                  className={`overflow-hidden rounded-lg border-2 transition-[opacity,box-shadow,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a88e] ${ativo ? 'border-[#00a88e] shadow-[0_0_0_3px_rgba(0,168,142,.25)]' : 'border-transparent opacity-60 hover:opacity-100'}`}
                >
                  <GaleriaArquivoImage url={f.url} pacienteId={pacienteId} fotoId={f.serverId || f.fotoId || f.id} alt="" className="h-full w-full" imgClassName="h-full w-full object-cover" />
                </button>
              </div>
            );
          })}
        </div>
        {temPaginas && (
          <button type="button" onClick={() => pagina(1)} disabled={fim >= total} aria-label="Próximas fotos" title="Próximas fotos" className={seta}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>
      {temPaginas && (
        <p className="mt-1 text-center text-[11px] font-medium text-slate-500" aria-live="polite">
          {inicio + 1} a {fim} de {total} fotos
        </p>
      )}
    </div>
  );
}

export default FitaDeFotos;
