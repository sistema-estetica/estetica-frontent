import { useEffect, useState } from 'react';
import { agendasApi } from '../../services/api.js';
import { mapAgendaDtoToDashboardRow, normalizeApiList } from '../../utils/agendaDashboardMapping.js';
import { hojeDaClinica } from '../../utils/datasClinica.js';
import { agendasDoCancelamento, periodoDosRetornos, retornosVinculados } from './retornosVinculados.js';

const SEM_RETORNOS = [];

/**
 * Retornos ligados ao que o modal de cancelamento vai cancelar, lidos do servidor quando ele abre.
 * @param {{ agenda?: object, groupAppointments?: object[] } | null} alvo
 * @param {string} fuso IANA da clínica
 */
export function useRetornosVinculados(alvo, fuso) {
  const [resposta, setResposta] = useState(null);
  const agendas = agendasDoCancelamento(alvo);
  const periodo = periodoDosRetornos(agendas, hojeDaClinica(fuso));
  const inicio = periodo?.inicio;
  const fim = periodo?.fim;

  useEffect(() => {
    if (!alvo || !inicio) return undefined;
    let vivo = true;
    agendasApi
      .byRange(inicio, fim, { excluirCancelado: true })
      .then((raw) => {
        const linhas = normalizeApiList(raw).map(mapAgendaDtoToDashboardRow).filter(Boolean);
        if (vivo) setResposta({ alvo, retornos: retornosVinculados(linhas, agendasDoCancelamento(alvo)) });
      })
      .catch(() => {
        if (vivo) setResposta({ alvo, retornos: SEM_RETORNOS, falhou: true });
      });
    return () => {
      vivo = false;
    };
  }, [alvo, inicio, fim]);

  const atual = resposta?.alvo === alvo ? resposta : null;
  return {
    retornos: atual?.retornos || SEM_RETORNOS,
    buscando: Boolean(periodo) && !atual,
    falhou: Boolean(atual?.falhou),
  };
}
