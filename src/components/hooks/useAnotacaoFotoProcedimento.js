import { useCallback } from 'react';
import { mapasApi } from '../../services/api.js';
import { marcacoesApiToOverlayPontos } from '../journey/mapeamento/mapaMarcacoesOverlayUtils.js';

const TIPO_MAPA = 'procedimento';
const fotoIdDe = (foto) => foto?.meta?.fotoId || foto?.fotoId || null;
/** Foto que voltou do servidor (página recarregada ou outro aparelho) e cujos pontos ainda não foram lidos. */
const faltaLerPontos = (foto) => Boolean(fotoIdDe(foto)) && !foto.blob && !Array.isArray(foto.pontos);

function anotacaoDoMapa(mapa) {
  if (!mapa) return { mapaId: null, mapaOverlay: null, pontos: [], procedimentosMapeados: [] };
  const pontos = marcacoesApiToOverlayPontos(mapa.marcacoes, mapa.procedimentos);
  const procedimentos = mapa.procedimentos || [];
  const anguloFotoCodigo =
    mapa.marcacoes?.[0]?.anguloFotoCodigo || Object.keys(mapa.fotoGaleriaIdPorVista || {})[0] || null;
  return {
    mapaId: mapa.id,
    ...(anguloFotoCodigo ? { anguloFotoCodigo } : {}),
    mapaOverlay: { mapaId: mapa.id, anguloFotoCodigo, tipoMapaCodigo: TIPO_MAPA, pontos, marcacoes: pontos, procedimentos },
    pontos,
    procedimentosMapeados: procedimentos,
  };
}

/**
 * "Anotar" na foto do procedimento. O servidor troca o mapa inteiro da foto a cada salvamento, então a foto na lista
 * precisa sempre ter todos os pontos: o editor mostra e reenvia o que estiver nela.
 */
export function useAnotacaoFotoProcedimento({ cameraState, journeyState, fotoAnotada, toast }) {
  /** Chamado pelo editor depois de gravar o mapa. Os pontos ficam na foto mesmo se o reenvio do arquivo falhar. */
  const salvar = useCallback(
    async ({ index, newUrl, blob, pontos, mapaId, mapaOverlay, procedimentosMapeados, anguloFotoCodigo }) => {
      const foto = cameraState.procedureCapturedPhotos[index];
      cameraState.replaceProcedureCapturedPhotoAt(index, {
        url: newUrl,
        blob,
        pontos: pontos || [],
        mapaId: mapaId || null,
        mapaOverlay: mapaOverlay || null,
        procedimentosMapeados: procedimentosMapeados || [],
        ...(anguloFotoCodigo ? { anguloFotoCodigo } : {}),
      });
      journeyState.setImageSrc(newUrl);
      journeyState.setPaths([]);
      try {
        // A versão nova do arquivo é gravada na meta da foto pelo próprio envio.
        return await fotoAnotada(foto, blob, 'procedimento');
      } catch {
        return null; // já registrado no envio; o arquivo é a foto limpa que o servidor já tem
      }
    },
    [fotoAnotada, cameraState, journeyState],
  );

  /** Antes de abrir o editor. `false` = não deu para ler os pontos já gravados: abrir vazio os apagaria ao salvar. */
  const carregarMapas = useCallback(async () => {
    const faltam = (cameraState.procedureCapturedPhotos || []).filter(faltaLerPontos);
    if (faltam.length === 0) return true;
    try {
      const lidos = new Map(
        await Promise.all(
          faltam.map(async (foto) => {
            const id = fotoIdDe(foto);
            return [id, anotacaoDoMapa(await mapasApi.buscarPorFotoGaleria(id, TIPO_MAPA))];
          }),
        ),
      );
      cameraState.setProcedureCapturedPhotos((prev) =>
        prev.map((foto) => (faltaLerPontos(foto) && lidos.has(fotoIdDe(foto)) ? { ...foto, ...lidos.get(fotoIdDe(foto)) } : foto)),
      );
      return true;
    } catch (err) {
      console.warn('[consulta] Falha ao ler os pontos da foto:', err?.message || err);
      toast.error('Não foi possível carregar os pontos desta foto. Tente de novo.');
      return false;
    }
  }, [cameraState, toast]);

  return { salvar, carregarMapas };
}
