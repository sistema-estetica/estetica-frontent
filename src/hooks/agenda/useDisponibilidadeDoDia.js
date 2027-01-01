import { useCallback, useEffect, useState } from 'react';
import { useDisponibilidadeRevision } from '../../contexts/useDisponibilidadeRevision.js';
import { agendaDisponibilidadeApi } from '../../services/api.js';
import { normalizeApiList } from '../../utils/agendaDashboardMapping.js';

/**
 * @param {{ data?: string, roleUserId?: string, especialidadeId?: string, ignorarAgendaIds?: string[], enabled?: boolean }} opts
 */
export function useDisponibilidadeDoDia({ data, roleUserId, especialidadeId, ignorarAgendaIds, enabled = true }) {
  const ignorar = (ignorarAgendaIds || []).join(',');
  const { revision } = useDisponibilidadeRevision();
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const reload = useCallback(() => {
    if (!data || !enabled) return;
    setLoading(true);
    setError(null);
    agendaDisponibilidadeApi
      .slotsDoDia({ data, roleUserId, especialidadeId, duracaoMinutos: 30, ignorarAgendaIds: ignorar ? ignorar.split(',') : undefined })
      .then((raw) => setSlots(normalizeApiList(raw)))
      .catch((e) => {
        setError(e);
        setSlots([]);
      })
      .finally(() => setLoading(false));
  }, [data, roleUserId, especialidadeId, ignorar, enabled]);

  useEffect(() => {
    if (!data || !enabled) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    agendaDisponibilidadeApi
      .slotsDoDia({ data, roleUserId, especialidadeId, duracaoMinutos: 30, ignorarAgendaIds: ignorar ? ignorar.split(',') : undefined })
      .then((raw) => {
        if (!cancelled) setSlots(normalizeApiList(raw));
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e);
          setSlots([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [data, roleUserId, especialidadeId, ignorar, enabled, revision]);

  return { slots, loading, error, reload };
}
