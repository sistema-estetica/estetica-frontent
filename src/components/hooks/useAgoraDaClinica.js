import { useEffect, useMemo, useState } from 'react';
import {
  agoraDaClinica,
  hojeDaClinica,
  instanteDoHorarioDaClinica,
  somarDias,
} from '../../utils/datasClinica';
import { useFusoClinica } from './useFusoClinica';

const HORA_MS = 3600_000;
const MIN_TIMEOUT_MS = 1000;

function msAteMeiaNoiteNoFuso(fuso, agoraMs = Date.now()) {
  const hoje = hojeDaClinica(fuso, agoraMs);
  const amanha = somarDias(hoje, 1);
  const meiaNoiteMs = instanteDoHorarioDaClinica(amanha, '00:00', fuso);
  if (!Number.isFinite(meiaNoiteMs)) return HORA_MS;
  return Math.max(MIN_TIMEOUT_MS, meiaNoiteMs - agoraMs);
}

/**
 * Relógio da clínica atualizado a cada `intervaloMs`.
 * Recalcula na hora quando o fuso muda (ex.: UF salva). Sem fuso: valores null.
 * @returns {{ pronto: boolean, fuso: string | null, hojeIso: string | null, hhmm: string | null, minutos: number | null, agora: ReturnType<typeof agoraDaClinica> | null, agoraMs: number }}
 */
export function useAgoraDaClinica(intervaloMs = 30000) {
  const { fuso, pronto } = useFusoClinica();
  const [agoraMs, setAgoraMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setAgoraMs(Date.now()), intervaloMs);
    return () => clearInterval(timer);
  }, [intervaloMs]);

  return useMemo(() => {
    if (!pronto) {
      return { pronto: false, fuso: null, hojeIso: null, hhmm: null, minutos: null, agora: null, agoraMs };
    }
    const agora = agoraDaClinica(fuso, agoraMs);
    return { pronto: true, fuso, hojeIso: agora.dataIso, hhmm: agora.hhmm, minutos: agora.minutos, agora, agoraMs };
  }, [pronto, fuso, agoraMs]);
}

/**
 * Data de hoje ("AAAA-MM-DD") no fuso da clínica sem tick periódico de 30s.
 * Revalida no limite de 1h / virada de meia-noite e no retorno de aba (`visibilitychange`),
 * disparando re-render apenas quando o dia realmente muda (tolerante a DST e hibernação).
 * @returns {{ pronto: boolean, fuso: string | null, hojeIso: string | null }}
 */
export function useHojeDaClinica() {
  const { fuso, pronto } = useFusoClinica();
  const [hojeCalculado, setHojeCalculado] = useState(() =>
    pronto ? { fuso, hojeIso: hojeDaClinica(fuso) } : { fuso: null, hojeIso: null },
  );

  const hojeIso = useMemo(() => {
    if (!pronto) return null;
    if (hojeCalculado.fuso === fuso && hojeCalculado.hojeIso) {
      return hojeCalculado.hojeIso;
    }
    return hojeDaClinica(fuso);
  }, [pronto, fuso, hojeCalculado]);

  useEffect(() => {
    if (!pronto || !fuso) return undefined;
    let timerId = null;

    const sincronizar = () => {
      const novoHoje = hojeDaClinica(fuso);
      setHojeCalculado((prev) =>
        prev.fuso === fuso && prev.hojeIso === novoHoje ? prev : { fuso, hojeIso: novoHoje },
      );
    };

    const agendar = () => {
      const msAteMeiaNoite = msAteMeiaNoiteNoFuso(fuso);
      const delay = Math.max(MIN_TIMEOUT_MS, Math.min(msAteMeiaNoite, HORA_MS));
      timerId = setTimeout(() => {
        sincronizar();
        agendar();
      }, delay);
    };

    sincronizar();
    agendar();

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        sincronizar();
        if (timerId != null) clearTimeout(timerId);
        agendar();
      }
    };

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      if (timerId != null) clearTimeout(timerId);
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [pronto, fuso]);

  return useMemo(() => {
    if (!pronto) {
      return { pronto: false, fuso: null, hojeIso: null };
    }
    return { pronto: true, fuso, hojeIso };
  }, [pronto, fuso, hojeIso]);
}
