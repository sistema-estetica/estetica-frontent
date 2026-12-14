import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { pacientesGaleriaApi } from '../../../services/api.js';
import { buildGaleriaArquivoFallbackPath } from '../../../hooks/usePacienteGaleriaArquivoBlobUrl.js';
import { ROTULO_MOMENTO, pontosDaFoto } from './galeriaAba.js';
import { formatarDataCalendario } from '../../../utils/datasClinica.js';
import {
  FORMATOS_EXPORTACAO,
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
  const [imagens, setImagens] = useState(null);
  const [erro, setErro] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [previa, setPrevia] = useState(null);
  const canvasRef = useRef(null);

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
      carregarLogo(clinica?.logoUrl),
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
  }, [fotos, pacienteId, clinica?.logoUrl, tentativa]);

  useEffect(() => {
    if (!imagens) return;
    try {
      const canvas = montarCanvas({
        fotos: fotos.map((f, i) => ({
          img: imagens.imgs[i],
          titulo: fotos.length > 1 ? (i === 0 ? 'Antes' : 'Depois') : ROTULO_MOMENTO[f.momento] || 'Foto',
          data: formatarDataCalendario(f.dia),
          ajuste: ajustes?.[i],
          pontos: pontos[i],
        })),
        formato,
        rotulos,
        marcacoes: temPontos && marcacoes,
        doses: temPontos && marcacoes && doses,
        clinica: { nome: clinica?.nome || '', logo: imagens.logo },
      });
      canvasRef.current = canvas;
      setPrevia(canvas.toDataURL('image/jpeg', 0.8));
    } catch {
      setErro('Não foi possível montar a imagem.');
    }
  }, [imagens, formato, rotulos, fotos, ajustes, clinica?.nome, pontos, temPontos, marcacoes, doses]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Baixar imagem com marca d'água"
      className="fixed inset-0 z-[240] flex items-end justify-center bg-black/60 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div className="flex max-h-[95vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-[17px] font-bold text-[#0f172a]">Baixar imagem</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className={`${BTN} px-3 text-[#475569] hover:bg-[#f1f5f9]`}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="flex shrink-0 items-center justify-center rounded-xl bg-[#f1f5f9] p-3" style={{ minHeight: 240 }}>
          {erro ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="text-[14px] text-[#b91c1c]">{erro}</p>
              <button type="button" onClick={() => setTentativa((t) => t + 1)} className={`${BTN} bg-white text-[#0f172a] shadow-sm`}>
                Tentar de novo
              </button>
            </div>
          ) : previa && imagens ? (
            <img src={previa} alt="Prévia da imagem com marca d'água" className="max-h-[min(50vh,460px)] w-auto max-w-full rounded-lg shadow" />
          ) : (
            <Loader2 className="h-7 w-7 animate-spin text-[#00a88e]" aria-label="Montando a imagem" />
          )}
        </div>

        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Formato">
          {FORMATOS_EXPORTACAO.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={formato === f.id}
              onClick={() => setFormato(f.id)}
              className={`${BTN} flex-1 border ${formato === f.id ? 'border-[#00a88e] bg-[#e6f7f5] text-[#00775f]' : 'border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'}`}
            >
              {f.rotulo}
            </button>
          ))}
        </div>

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
  );
}

export default GaleriaExportar;
