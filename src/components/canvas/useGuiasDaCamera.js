import { useEffect, useMemo, useState } from 'react';
import { pacientesGaleriaApi } from '../../services/api.js';
import { buildGaleriaArquivoFallbackPath } from '../../hooks/usePacienteGaleriaArquivoBlobUrl.js';
import { normalizePacienteGaleriaResponse } from '../../utils/pacienteGaleria.js';
import { referenciasDaGaleria, referenciasDaSessao } from './fotosDeReferencia.js';

const CHAVE = 'esteli_camera_guias';
const PADRAO = { grade: false, fantasma: false, opacidade: 40 };

function lerPreferencias() {
  try {
    return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') };
  } catch {
    return PADRAO;
  }
}

/** Liga/desliga a grade e a foto fantasma; lembra a escolha neste aparelho. */
export function usePreferenciasDaCamera() {
  const [pref, setPref] = useState(lerPreferencias);
  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(pref));
    } catch {
      /* modo privado: só não lembra */
    }
  }, [pref]);
  return [pref, (mudanca) => setPref((p) => ({ ...p, ...mudanca }))];
}

/**
 * Fotos de referência: as desta consulta e, se a foto fantasma estiver ligada, até 6 da galeria do paciente
 * (baixadas uma vez por abertura da câmera; os endereços temporários são liberados ao fechar).
 */
export function useFotosDeReferencia({ pacienteId, fotosDaSessao, ativo }) {
  const daSessao = useMemo(() => referenciasDaSessao(fotosDaSessao), [fotosDaSessao]);
  const [daGaleria, setDaGaleria] = useState([]);
  useEffect(() => {
    if (!ativo || !pacienteId) return undefined;
    let vivo = true;
    const urls = [];
    (async () => {
      try {
        const itens = referenciasDaGaleria(normalizePacienteGaleriaResponse(await pacientesGaleriaApi.list(pacienteId)));
        const prontas = await Promise.all(
          itens.map(async (r) => {
            try {
              let blob;
              try {
                blob = await pacientesGaleriaApi.fetchArquivoBlob(r.url);
              } catch {
                const reserva = buildGaleriaArquivoFallbackPath(pacienteId, r.serverId);
                if (!reserva) return null;
                blob = await pacientesGaleriaApi.fetchArquivoBlob(reserva);
              }
              const url = URL.createObjectURL(blob);
              urls.push(url);
              return { ...r, url };
            } catch {
              return null;
            }
          }),
        );
        if (vivo) setDaGaleria(prontas.filter(Boolean));
      } catch {
        /* sem a galeria, ficam só as fotos desta consulta */
      }
    })();
    return () => {
      vivo = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
      setDaGaleria([]);
    };
  }, [ativo, pacienteId]);
  return useMemo(() => [...daSessao, ...daGaleria], [daSessao, daGaleria]);
}

