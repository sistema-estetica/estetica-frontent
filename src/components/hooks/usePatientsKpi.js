import { useState, useEffect, useCallback, useRef } from 'react';
import { pacientesApi, agendasApi } from '../../services/api';
import { useOrg } from '../../contexts/OrgContext';
import { useAviso } from '../../contexts/useAviso.js';
import { AVISO, PREFIXO_AVISO } from '../../services/avisos/tiposAviso.js';
import { mapBackendPatient } from '../../utils/patientMapping';
import {
  normalizeApiList,
  mapAgendaDtoToDashboardRow,
  isAgendaVisibleOnDashboard,
} from '../../utils/agendaDashboardMapping';
import { isKpiCountableAgendaDto } from '../../utils/agendaKpiDrilldown';
import { hojeDaClinica } from '../../utils/datasClinica.js';
import { useFusoClinica } from './useFusoClinica.js';
import {
  sortAgendamentosHojePulse,
  agruparAgendamentosHojePulse,
} from '../../utils/sortAgendamentosHojePulse.js';
import { sortSemPlanoByUltimaVinda } from '../../utils/sortSemPlanoByUltimaVinda.js';

/**
 * Resposta do byRange de hoje → linhas do painel "Agendamentos de hoje" (ordenadas).
 * @param {unknown} rawAgenda
 * @param {string} fuso IANA da clínica
 */
function mapearAgendaHoje(rawAgenda, fuso) {
  const agendaDtos = normalizeApiList(rawAgenda)
    .filter(isKpiCountableAgendaDto)
    .map(mapAgendaDtoToDashboardRow)
    .filter(Boolean)
    .filter(isAgendaVisibleOnDashboard)
    // Painel "Agendamentos de hoje" (Pacientes) não deve mostrar cancelados —
    // diferente da grade da Agenda, que os exibe riscados como referência.
    .filter((row) => row.status !== 'cancelado');
  return sortAgendamentosHojePulse(agendaDtos, fuso);
}

/** Marca de chamada que falhou (diferente de uma resposta vazia). */
const FALHOU = Symbol('falhou');
const LISTA_SEM_PLANO_VAZIA = [];
const TOTAL_SEM_PLANO_INICIAL = null;
const STATUS_FALLBACK_KPIS = new Set([400, 404, 405]);

function ehPayloadKpisValido(kpis) {
  return (
    Boolean(kpis) &&
    typeof kpis === 'object' &&
    !Array.isArray(kpis) &&
    ('totalAtivos' in kpis || 'totalSemPlano' in kpis || 'semPlanoTop5' in kpis)
  );
}

/**
 * Busca os 5 KPIs da tela Pacientes + listas para o PulseSidebar.
 * Usa `GET /api/v1/pacientes/kpis` (1 chamada) com fallback retrocompatível para 400/404/405.
 * Erros individuais são silenciosos — o campo afetado fica null.
 *
 * @param {{ authEnabled?: boolean, bump?: number, ativo?: boolean }} opts
 */
export function usePatientsKpi({ authEnabled = false, bump = 0, ativo = true } = {}) {
  const [totalAtivos, setTotalAtivos] = useState(null);
  const [totalEmRisco, setTotalEmRisco] = useState(null);
  const [totalPlanosAtivos, setTotalPlanosAtivos] = useState(null);
  const [totalNovos, setTotalNovos] = useState(null);
  const [totalAniversariantes, setTotalAniversariantes] = useState(null);
  const [aniversariantesList, setAniversariantesList] = useState([]);
  const [agendamentosHoje, setAgendamentosHoje] = useState([]);
  /** Cards do painel (simples ou grupo), com o mesmo agrupamento da Agenda. */
  const [entradasHoje, setEntradasHoje] = useState([]);
  const [semPlanoList, setSemPlanoList] = useState(LISTA_SEM_PLANO_VAZIA);
  const [totalSemPlano, setTotalSemPlano] = useState(TOTAL_SEM_PLANO_INICIAL);
  const [loading, setLoading] = useState(false);
  const { orgId } = useOrg();
  const orgChave = String(orgId ?? '');
  const { fuso } = useFusoClinica();
  /** Geração da busca da agenda de hoje: resposta de uma busca mais antiga é descartada. */
  const geracaoAgendaRef = useRef(0);
  /** Geração da busca completa (KPIs + listas): resposta de uma busca completa mais antiga é descartada. */
  const geracaoKpiRef = useRef(0);
  /** Marca que houve mount/bump/aviso enquanto `ativo === false` — recarrega em background ao voltar. */
  const staleRef = useRef(false);
  /** Rastreia se já houve carga completa para a org atual (evita limpar tela ao voltar para Pacientes). */
  const loadedOnceRef = useRef({ loaded: false, org: '' });
  /** Último snapshot de `entradasHoje` + org carregada para `ensureEntradasHojeLoaded()`. */
  const entradasHojeRef = useRef([]);
  const entradasHojeLoadedRef = useRef({ loaded: false, org: '' });
  const prevBumpRef = useRef(bump);

  const aplicarAgendaHoje = useCallback(
    (rawAgenda) => {
      const linhas = mapearAgendaHoje(rawAgenda, fuso);
      const entradas = agruparAgendamentosHojePulse(linhas, fuso);
      setAgendamentosHoje(linhas);
      setEntradasHoje(entradas);
      entradasHojeRef.current = entradas;
      entradasHojeLoadedRef.current = { loaded: true, org: orgChave };
      return entradas;
    },
    [fuso, orgChave],
  );

  /**
   * Busca KPIs, listas e a agenda de hoje.
   * `{ silencioso: true }` (avisos AGENDA / retorno de aba): não liga o `loading`, não limpa nada antes e descarta resposta velha.
   */
  const fetchAll = useCallback(async (opts) => {
    const silencioso = opts?.silencioso === true;
    const geracao = ++geracaoAgendaRef.current;
    const geracaoKpi = ++geracaoKpiRef.current;
    if (!authEnabled) {
      setTotalAtivos(null);
      setTotalEmRisco(null);
      setTotalPlanosAtivos(null);
      setTotalNovos(null);
      setTotalAniversariantes(null);
      setAniversariantesList([]);
      setAgendamentosHoje([]);
      setEntradasHoje([]);
      setSemPlanoList(LISTA_SEM_PLANO_VAZIA);
      setTotalSemPlano(() => TOTAL_SEM_PLANO_INICIAL);
      setLoading(false);
      staleRef.current = false;
      loadedOnceRef.current = { loaded: false, org: '' };
      entradasHojeRef.current = [];
      entradasHojeLoadedRef.current = { loaded: false, org: '' };
      return;
    }

    if (!silencioso) setLoading(true);
    const hoje = hojeDaClinica(fuso);
    const mapOpts = { fuso, hojeIso: hoje };
    const mapPaciente = (dto) => mapBackendPatient(dto, mapOpts);

    if (typeof pacientesApi.kpis === 'function') {
      try {
        const kpis = await pacientesApi.kpis();
        if (ehPayloadKpisValido(kpis)) {
          if (geracaoKpi === geracaoKpiRef.current) {
            setTotalAtivos(kpis.totalAtivos ?? null);
            setTotalEmRisco(kpis.totalEmRisco ?? kpis.totalSemAgendamentoFuturo ?? null);
            setTotalPlanosAtivos(kpis.totalPlanosAtivos ?? null);
            setTotalNovos(kpis.totalNovos ?? null);
            setTotalAniversariantes(kpis.totalAniversariantes ?? kpis.totalAniversariantesMes ?? null);
            setAniversariantesList(
              Array.isArray(kpis.aniversariantesTop5)
                ? kpis.aniversariantesTop5.map(mapPaciente).filter(Boolean)
                : [],
            );
            setSemPlanoList(
              Array.isArray(kpis.semPlanoTop5)
                ? sortSemPlanoByUltimaVinda(kpis.semPlanoTop5.map(mapPaciente).filter(Boolean)).slice(0, 5)
                : [],
            );
            setTotalSemPlano(kpis.totalSemPlano ?? null);
            loadedOnceRef.current = { loaded: true, org: orgChave };
          }
          if (geracao === geracaoAgendaRef.current) {
            aplicarAgendaHoje(kpis.agendamentosHoje);
          }
          if (!silencioso) setLoading(false);
          return;
        }
        // Payload vazio/desconhecido (ex.: servidor falso sem rota /kpis) → fallback abaixo.
      } catch (err) {
        const status = Number(err?.status);
        if (!STATUS_FALLBACK_KPIS.has(status)) {
          if (!silencioso) {
            if (geracaoKpi === geracaoKpiRef.current) {
              setTotalAtivos(null);
              setTotalEmRisco(null);
              setTotalPlanosAtivos(null);
              setTotalNovos(null);
              setTotalAniversariantes(null);
              setAniversariantesList([]);
              setSemPlanoList(LISTA_SEM_PLANO_VAZIA);
              setTotalSemPlano(() => TOTAL_SEM_PLANO_INICIAL);
            }
            if (geracao === geracaoAgendaRef.current) {
              setAgendamentosHoje([]);
              setEntradasHoje([]);
              entradasHojeRef.current = [];
            }
            setLoading(false);
          }
          return;
        }
        // Defesa B7: backend sem /api/v1/pacientes/kpis (400/404/405) → fallback silencioso abaixo.
      }
    }

    const safe = async (fn) => {
      try {
        return await fn();
      } catch {
        return FALHOU;
      }
    };

    const [
      pageAtivos,
      pageEmRisco,
      pagePlanos,
      pageNovos,
      pageAniversariantesMes,
      rawAgenda,
      paginaSemPlano,
      pageProximosAniversarios,
    ] = await Promise.all([
      safe(() => pacientesApi.list({ size: 1 })),
      safe(() => pacientesApi.list({ semAgendamentoFuturo: true, size: 1 })),
      safe(() => pacientesApi.list({ size: 1, statusPlano: 'plano_ativo' })),
      safe(() => pacientesApi.list({ size: 1, ehNovo: true })),
      safe(() => pacientesApi.list({ size: 1, ehAniversarianteMes: true })),
      safe(() => agendasApi.byRange(...[hoje, hoje], { excluirCancelado: true })),
      // size 50 + sort client: também fornece totalSemPlano via paginaSemPlano.totalElements (sem chamada #8 redundante).
      safe(() => pacientesApi.list({ size: 50, statusPlano: 'sem_plano' })),
      safe(() => pacientesApi.list({ size: 5, order: 'birthday_asc' })),
    ]);

    /**
     * Aplica o resultado de uma chamada. Carga normal: erro vira `null` (como sempre foi).
     * Silenciosa: chamada que falhou mantém o que está na tela.
     */
    const aplicar = (resultado, setter) => {
      if (resultado === FALHOU) {
        if (!silencioso) setter(null);
        return;
      }
      setter(resultado);
    };

    // Uma busca completa mais nova já saiu: esta resposta é velha e não sobrescreve a tela.
    if (geracaoKpi === geracaoKpiRef.current) {
      aplicar(pageAtivos, (p) => setTotalAtivos(p?.totalElements ?? null));
      aplicar(pageEmRisco, (p) => setTotalEmRisco(p?.totalElements ?? null));
      aplicar(pagePlanos, (p) => setTotalPlanosAtivos(p?.totalElements ?? null));
      aplicar(pageNovos, (p) => setTotalNovos(p?.totalElements ?? null));
      aplicar(pageAniversariantesMes, (p) => setTotalAniversariantes(p?.totalElements ?? null));
      aplicar(pageProximosAniversarios, (p) =>
        setAniversariantesList(Array.isArray(p?.content) ? p.content.map(mapPaciente).filter(Boolean) : []),
      );
      aplicar(paginaSemPlano, (p) => {
        setSemPlanoList(
          Array.isArray(p?.content)
            ? sortSemPlanoByUltimaVinda(p.content.map(mapPaciente).filter(Boolean)).slice(0, 5)
            : [],
        );
        setTotalSemPlano(p?.totalElements ?? null);
      });
      loadedOnceRef.current = { loaded: true, org: orgChave };
    }

    if (geracao === geracaoAgendaRef.current) {
      aplicar(rawAgenda, (raw) => {
        if (raw == null) {
          setAgendamentosHoje([]);
          setEntradasHoje([]);
          entradasHojeRef.current = [];
          return;
        }
        aplicarAgendaHoje(raw);
      });
    }

    if (!silencioso) setLoading(false);
  }, [authEnabled, fuso, orgChave, aplicarAgendaHoje]);

  useEffect(() => {
    const bumpMudou = prevBumpRef.current !== bump;
    prevBumpRef.current = bump;

    if (!authEnabled) {
      fetchAll();
      return;
    }

    if (!ativo) {
      staleRef.current = true;
      if (bumpMudou) {
        entradasHojeLoadedRef.current = { loaded: false, org: '' };
      }
      return;
    }

    const jaCarregadoNaOrg = loadedOnceRef.current.loaded && loadedOnceRef.current.org === orgChave;
    if (!jaCarregadoNaOrg) {
      staleRef.current = false;
      fetchAll();
      return;
    }

    if (bumpMudou) {
      staleRef.current = false;
      fetchAll();
      return;
    }

    if (staleRef.current) {
      staleRef.current = false;
      fetchAll({ silencioso: true });
    }
  }, [authEnabled, ativo, bump, orgChave, fetchAll]);

  /** Recarrega só a agenda de hoje, sem ligar o loading (após Confirmar). */
  const recarregarAgendaHoje = useCallback(async () => {
    if (!authEnabled) return;
    const geracao = ++geracaoAgendaRef.current;
    const hoje = hojeDaClinica(fuso);
    let rawAgenda;
    try {
      rawAgenda = await agendasApi.byRange(hoje, hoje, { excluirCancelado: true });
    } catch {
      return; // mantém o que está na tela
    }
    if (geracao !== geracaoAgendaRef.current) return;
    aplicarAgendaHoje(rawAgenda);
  }, [authEnabled, fuso, aplicarAgendaHoje]);

  /**
   * Defesa B5: garante `entradasHoje` carregadas para a org atual (atalho "Iniciar consulta" fora de Pacientes).
   * Se já carregou para a org atual, devolve direto sem nova chamada de rede.
   */
  const ensureEntradasHojeLoaded = useCallback(async () => {
    if (!authEnabled) return [];
    if (entradasHojeLoadedRef.current.loaded && entradasHojeLoadedRef.current.org === orgChave) {
      return entradasHojeRef.current;
    }
    const geracao = ++geracaoAgendaRef.current;
    const hoje = hojeDaClinica(fuso);
    try {
      const rawAgenda = await agendasApi.byRange(hoje, hoje, { excluirCancelado: true });
      if (geracao !== geracaoAgendaRef.current) return entradasHojeRef.current;
      return aplicarAgendaHoje(rawAgenda);
    } catch {
      return entradasHojeRef.current;
    }
  }, [authEnabled, orgChave, fuso, aplicarAgendaHoje]);

  /** Aviso AGENDA: contadores, listas e agenda de hoje, tudo sem ligar o loading. */
  const recarregarPorAviso = useCallback(() => {
    if (!ativo) {
      staleRef.current = true;
      entradasHojeLoadedRef.current = { loaded: false, org: '' };
      return;
    }
    fetchAll({ silencioso: true });
  }, [ativo, fetchAll]);
  useAviso(PREFIXO_AVISO.AGENDA, recarregarPorAviso, { debounceMs: 400 });
  /**
   * Aviso PACIENTE (criado/editado): contadores (Todos ativos, Sem agenda, Planos ativos, Novos, Aniversariantes) e listas.
   * Ignora o `recarregar` do canal: o handler de AGENDA acima já faz a busca completa (senão seriam duas).
   */
  const recarregarPorAvisoPaciente = useCallback(
    (msg) => {
      if (msg?.tipo === 'recarregar') return;
      if (msg?.tipo === 'aviso' && msg?.aviso?.tipo === AVISO.PACIENTE.ORIENTACAO_ALTERADA) return;
      recarregarPorAviso();
    },
    [recarregarPorAviso],
  );
  useAviso(PREFIXO_AVISO.PACIENTE, recarregarPorAvisoPaciente, { debounceMs: 400 });

  return {
    totalAtivos,
    totalEmRisco,
    totalPlanosAtivos,
    totalNovos,
    totalAniversariantes,
    aniversariantesList,
    agendamentosHoje,
    entradasHoje,
    semPlanoList: semPlanoList,
    totalSemPlano: totalSemPlano,
    loading,
    refresh: fetchAll,
    recarregarAgendaHoje,
    ensureEntradasHojeLoaded,
  };
}
