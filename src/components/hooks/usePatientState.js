import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useRotaAtual } from '../../rotas/useRotaAtual';
import { caminhos, lerQueryPacientes } from '../../rotas/caminhos';
import { applyPatientQuickFilter } from '../patients/patientListFilters.js';
import {
  pacientesApi,
  patientListSortToApiParam,
} from '../../services/api';
import { mapBackendPatient } from '../../utils/patientMapping';
import { hojeDaClinica } from '../../utils/datasClinica.js';
import { useFusoClinica } from './useFusoClinica.js';
import { useAviso } from '../../contexts/useAviso.js';
import { AVISO, PREFIXO_AVISO } from '../../services/avisos/tiposAviso.js';
import { onCacheOrgChanged } from '../../services/orgCacheBus.js';

/** Espera do aviso PACIENTE: avisos juntos dentro dela viram uma rebusca só. */
const DEBOUNCE_AVISO_PACIENTE_MS = 400;
/** Espera da busca digitada: evita 1 GET por tecla mantendo limpeza instantânea quando vazio. */
const DEBOUNCE_BUSCA_PACIENTE_MS = 300;
export const PATIENT_LIST_PAGE_SIZE = 20;

function mergePreservandoPacienteRota(prev, nova, pacienteRotaId) {
  const fica = pacienteRotaId != null ? prev.find((p) => String(p?.id) === String(pacienteRotaId)) : null;
  return fica && !nova.some((p) => String(p.id) === String(pacienteRotaId)) ? [...nova, fica] : nova;
}

/** Posição do paciente na lista; null quando ele não está nela (aberto pela busca do topo, por exemplo). */
function buildProfileNavSnapshot(cpf, items, quickFilter, meta, page) {
  const filtered = applyPatientQuickFilter(items, quickFilter);
  const indexInList = filtered.findIndex((p) => p.cpf === cpf);
  if (indexInList < 0) return null;
  const totalElements =
    typeof meta.totalElements === 'number' && meta.totalElements >= 0
      ? meta.totalElements
      : filtered.length;
  return {
    ids: filtered.map((p) => p.id).filter((x) => x != null),
    indexInList,
    page,
    totalElements,
    quickFilter,
  };
}

/** Termo para GET /pacientes/search — só dígitos quando parece CPF/telefone mascarado. */
function queryForPacientesSearch(raw) {
  const t = String(raw ?? '').trim();
  if (!t) return '';
  const digits = t.replace(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 11 && /\D/.test(t)) return digits;
  return t;
}

/**
 * Lista paginada (`pacientesApi.list`) quando não há texto de busca; com texto, `pacientesApi.search`.
 * Nos dois casos página, ordem e filtros são do servidor.
 *
 * @param {{ authEnabled?: boolean }} [opts]
 */
export const usePatientState = (opts = {}) => {
  const { authEnabled = false } = opts;
  const { fuso } = useFusoClinica();
  const rota = useRotaAtual();
  const navigate = useNavigate();
  const [patients, setPatients] = useState([]);
  const [patientListItems, setPatientListItems] = useState([]);
  const [patientListLoading, setPatientListLoading] = useState(false);
  const [patientListBump, setPatientListBump] = useState(0);
  /** Bump da rebusca por aviso PACIENTE (separado do `patientListBump`, que liga o loading da lista, do KPI e do perfil). */
  const [patientListAvisoBump, setPatientListAvisoBump] = useState(0);
  /** `true` quando a próxima busca da lista vem de um aviso: sem loading e, em erro, mantém a tela. */
  const rebuscaSilenciosaRef = useRef(false);
  const [patientListMeta, setPatientListMeta] = useState({
    first: true,
    last: true,
    totalPages: 0,
    number: 0,
    totalElements: 0,
  });
  const [profileNavSnapshot, setProfileNavSnapshot] = useState(null);
  // Página, ordem e filtros server-side vêm do endereço (/pacientes?...). Fora de /pacientes (perfil) vale o último lido.
  const queryRef = useRef(lerQueryPacientes(''));
  const naListaRef = useRef(true);
  naListaRef.current = rota.rotaId === 'pacientes';
  const pacienteRotaRef = useRef(null);
  pacienteRotaRef.current = rota.pacienteId ?? null;
  if (naListaRef.current) queryRef.current = rota.query;
  const q = queryRef.current;
  const [, setTick] = useState(0);

  const escreverQuery = useCallback((nova, { navegar = true } = {}) => {
    queryRef.current = nova;
    if (navegar) navigate(caminhos.pacientes(nova), { replace: true });
    else setTick((t) => t + 1);
  }, [navigate]);

  const igual = (x) => x;
  const patientQuickFilter = q.quickFilter ?? 'todos';
  const patientListSortBy = q.ordem;
  const statusPlanoFilter = q.statusPlano ?? '';
  const anamneseDesatualizadaFilter = q.anamneseDesatualizada;
  const semRetornoFilter = q.semRetorno;
  const semAgendamentoFuturoFilter = q.semAgendamentoFuturo;
  const ehNovoFilter = q.ehNovo;
  const ehAniversarianteFilter = q.ehAniversariante;

  // Setters estáveis, com a assinatura de useState (valor ou função) sobre um campo da query; trocar filtro/ordem volta à página 0.
  const {
    setPatientListPage, setPatientQuickFilter, setPatientListSortBy, setStatusPlanoFilter,
    setAnamneseDesatualizadaFilter, setSemRetornoFilter, setSemAgendamentoFuturoFilter,
    setEhNovoFilter, setEhAniversarianteFilter,
  } = useMemo(() => {
    const campo = (nome, paraQuery, doQuery, extra) => (v) => {
      const atual = queryRef.current;
      const anterior = doQuery(atual[nome]);
      const novo = typeof v === 'function' ? v(anterior) : v;
      if (novo === anterior) return;
      escreverQuery({ ...atual, [nome]: paraQuery(novo), ...(extra ? extra(novo) : null), pagina: 0 });
    };
    return {
      // fora de /pacientes (perfil cruzando página) não navega: escreverQuery só guarda no ref (a frente 2B-3 trata o resto)
      setPatientListPage: (v) => {
        const atual = queryRef.current;
        const pagina = Math.max(0, typeof v === 'function' ? v(atual.pagina) : v);
        if (pagina !== atual.pagina) escreverQuery({ ...atual, pagina }, { navegar: naListaRef.current });
      },
      setPatientQuickFilter: campo('quickFilter', (x) => (x === 'todos' ? null : x), (x) => x ?? 'todos'),
      // birthday-asc ignora semRetorno/semAgendamentoFuturo no backend: trocar para esse sort limpa os dois
      setPatientListSortBy: campo('ordem', igual, igual, (o) =>
        (o === 'birthday-asc' ? { semRetorno: false, semAgendamentoFuturo: false } : null)),
      setStatusPlanoFilter: campo('statusPlano', (x) => x || null, (x) => x ?? ''), // '' | 'sem_plano' | 'plano_ativo'
      setAnamneseDesatualizadaFilter: campo('anamneseDesatualizada', Boolean, igual),
      setSemRetornoFilter: campo('semRetorno', Boolean, igual),
      setSemAgendamentoFuturoFilter: campo('semAgendamentoFuturo', Boolean, igual),
      setEhNovoFilter: campo('ehNovo', Boolean, igual),
      setEhAniversarianteFilter: campo('ehAniversariante', Boolean, igual),
    };
  }, [escreverQuery]);

  const [selectedPatientCpf, _setSelectedPatientCpf] = useState(null);
  const [patientSearchQuery, setPatientSearchQueryRaw] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const patientSearchQueryRef = useRef('');
  const patientsBootLoadedRef = useRef(false);
  const [orgBootTick, setOrgBootTick] = useState(0);

  useEffect(() => onCacheOrgChanged(() => {
    patientsBootLoadedRef.current = false;
    setOrgBootTick((n) => n + 1);
  }), []);

  useEffect(() => {
    if (!patientSearchQuery.trim()) return undefined;
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(patientSearchQuery);
    }, DEBOUNCE_BUSCA_PACIENTE_MS);
    return () => clearTimeout(timer);
  }, [patientSearchQuery]);

  // Busca de texto com menos páginas que a do endereço: a página exibida é derivada aqui, sem escrever no endereço.
  const [limitePagina, setLimitePagina] = useState(null);
  const patientListPage =
    limitePagina && limitePagina.de === q.pagina && limitePagina.busca === debouncedSearchQuery.trim()
      ? Math.min(q.pagina, limitePagina.ultima)
      : q.pagina;
  // trocar a busca de texto volta à página 0 (a busca nunca vai no endereço); limpeza para '' é imediata (sem debounce)
  const setPatientSearchQuery = useCallback((v) => {
    const next = typeof v === 'function' ? v(patientSearchQueryRef.current) : v;
    const nextStr = next == null ? '' : String(next);
    patientSearchQueryRef.current = nextStr;
    setPatientSearchQueryRaw(nextStr);
    if (!nextStr.trim()) {
      setDebouncedSearchQuery('');
    }
    if (queryRef.current.pagina > 0) escreverQuery({ ...queryRef.current, pagina: 0 }, { navegar: naListaRef.current });
  }, [escreverQuery]);

  const podePopularCatalogoPelaLista =
    !debouncedSearchQuery.trim() &&
    patientListPage === 0 &&
    !statusPlanoFilter &&
    !anamneseDesatualizadaFilter &&
    !semRetornoFilter &&
    !semAgendamentoFuturoFilter &&
    !ehNovoFilter &&
    !ehAniversarianteFilter &&
    patientListSortBy !== 'birthday-asc';

  /** Uma página da lista com a busca de texto, a ordem e os filtros atuais; devolve { items, meta }. */
  const buscarPagina = useCallback(async (pagina) => {
    const mapOpts = { fuso, hojeIso: hojeDaClinica(fuso) };
    const isBirthday = patientListSortBy === 'birthday-asc';
    const opcoes = {
      page: pagina,
      size: PATIENT_LIST_PAGE_SIZE,
      order: isBirthday ? 'birthday_asc' : undefined,
      sort: isBirthday ? undefined : patientListSortToApiParam(patientListSortBy),
      statusPlano: statusPlanoFilter || undefined,
      anamneseDesatualizada: anamneseDesatualizadaFilter || undefined,
      semRetorno: !isBirthday && semRetornoFilter ? true : undefined,
      semAgendamentoFuturo: !isBirthday && semAgendamentoFuturoFilter ? true : undefined,
      ehNovo: ehNovoFilter || undefined,
      ehAniversarianteMes: ehAniversarianteFilter || undefined,
    };
    const termo = queryForPacientesSearch(debouncedSearchQuery);
    const pageData = await (termo ? pacientesApi.search(termo, opcoes) : pacientesApi.list(opcoes));
    const items = (pageData.content || []).map((dto) => mapBackendPatient(dto, mapOpts)).filter(Boolean);
    return {
      items,
      meta: {
        first: Boolean(pageData.first),
        last: Boolean(pageData.last),
        totalPages: typeof pageData.totalPages === 'number' ? pageData.totalPages : 0,
        number: typeof pageData.number === 'number' ? pageData.number : 0,
        totalElements: typeof pageData.totalElements === 'number' ? pageData.totalElements : items.length,
      },
    };
  }, [
    fuso, debouncedSearchQuery, patientListSortBy, statusPlanoFilter, anamneseDesatualizadaFilter,
    semRetornoFilter, semAgendamentoFuturoFilter, ehNovoFilter, ehAniversarianteFilter,
  ]);

  const refreshPatients = useCallback(async () => {
    if (!authEnabled) return;
    try {
      const pageData = await pacientesApi.search('');
      const lista = pageData.content || [];
      const mapOpts = { fuso, hojeIso: hojeDaClinica(fuso) };
      const nova = lista.map((dto) => mapBackendPatient(dto, mapOpts)).filter(Boolean);
      // Paciente da rota fora da 1ª página: o salvamento já pôs a cópia nova em `patients`; mantê-la evita rebusca e a lista piscando.
      setPatients((prev) => mergePreservandoPacienteRota(prev, nova, pacienteRotaRef.current));
      patientsBootLoadedRef.current = true;
    } catch (err) {
      if (err.status === 401) {
        console.warn('[usePatientState] Sessão ausente ou expirada; lista de pacientes não carregada.');
      } else {
        console.warn('[usePatientState] Falha ao buscar pacientes (search):', err.message);
      }
    }
  }, [authEnabled, fuso]);

  const bumpPatientList = useCallback(() => {
    setPatientListBump((x) => x + 1);
  }, []);

  /**
   * Aviso PACIENTE (criado/editado em outra aba ou aparelho): rebusca a página atual da lista, com os mesmos
   * filtros, ordenação e busca de texto, sem ligar o loading e sem limpar a tela. Não usa `bumpPatientList`.
   */
  const rebuscarListaPorAviso = useCallback((msg) => {
    if (!authEnabled) return;
    if (msg?.tipo === 'aviso' && msg?.aviso?.tipo === AVISO.PACIENTE.ORIENTACAO_ALTERADA) return;
    rebuscaSilenciosaRef.current = true;
    setPatientListAvisoBump((x) => x + 1);
  }, [authEnabled]);
  useAviso(PREFIXO_AVISO.PACIENTE, rebuscarListaPorAviso, { debounceMs: DEBOUNCE_AVISO_PACIENTE_MS });

  const mergePatientById = useCallback((id, updater) => {
    if (!id) return;
    const idStr = String(id);
    setPatients((prev) =>
      prev.map((p) => {
        if (String(p.id) !== idStr) return p;
        const patch = typeof updater === 'function' ? updater(p) : updater;
        return { ...p, ...patch };
      }),
    );
    setPatientListItems((prev) =>
      prev.map((p) => {
        if (String(p.id) !== idStr) return p;
        const patch = typeof updater === 'function' ? updater(p) : updater;
        return { ...p, ...patch };
      }),
    );
  }, []);

  useEffect(() => {
    if (!authEnabled) {
      setPatientListItems([]);
      setPatientListMeta({
        first: true,
        last: true,
        totalPages: 0,
        number: 0,
        totalElements: 0,
      });
      setPatientListLoading(false);
      rebuscaSilenciosaRef.current = false;
      return undefined;
    }

    let cancelled = false;
    const silencioso = rebuscaSilenciosaRef.current;
    rebuscaSilenciosaRef.current = false;
    if (!silencioso) setPatientListLoading(true);

    const qTrim = debouncedSearchQuery.trim();

    const failList = (err) => {
      if (cancelled) return;
      if (silencioso) {
        // rebusca por aviso que falhou: a página que já está na tela continua
        console.warn('[usePatientState] Falha ao rebuscar a lista de pacientes (aviso):', err?.message);
        return;
      }
      setPatientListItems([]);
      setPatientListMeta({
        first: true,
        last: true,
        totalPages: 0,
        number: 0,
        totalElements: 0,
      });
      if (err.status === 401) {
        console.warn('[usePatientState] Sessão ausente ou expirada; página de pacientes não carregada.');
      } else {
        console.warn('[usePatientState] Falha ao carregar lista de pacientes:', err.message);
      }
    };

    buscarPagina(patientListPage)
      .then(({ items, meta }) => {
        if (cancelled) return;
        const ultima = Math.max(0, meta.totalPages - 1);
        if (qTrim && patientListPage > ultima) {
          // a busca seguinte (página ajustada) herda o modo silencioso da rebusca por aviso
          if (silencioso) rebuscaSilenciosaRef.current = true;
          setLimitePagina({ de: patientListPage, busca: qTrim, ultima });
          return;
        }
        setPatientListItems(items);
        if (podePopularCatalogoPelaLista) {
          setPatients((prev) => mergePreservandoPacienteRota(prev, items, pacienteRotaRef.current));
          patientsBootLoadedRef.current = true;
        }
        setPatientListMeta(meta);
      })
      .catch(failList)
      .finally(() => {
        if (!cancelled) setPatientListLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authEnabled,
    patientListPage,
    debouncedSearchQuery,
    podePopularCatalogoPelaLista,
    patientListBump,
    patientListAvisoBump,
    buscarPagina,
  ]);

  useEffect(() => {
    if (!authEnabled) {
      patientsBootLoadedRef.current = false;
      setPatients([]);
      return;
    }
    if (patientsBootLoadedRef.current) return;
    if (podePopularCatalogoPelaLista) return;
    patientsBootLoadedRef.current = true;
    refreshPatients();
  }, [authEnabled, podePopularCatalogoPelaLista, refreshPatients, orgBootTick]);
  const lerCpfSelecionado = (bruto) => {
    const resolved = bruto;
      return resolved != null && String(resolved).trim() !== '' ? String(resolved) : null;
  };
  const setSelectedPatientCpf = useCallback((bruto) => _setSelectedPatientCpf(lerCpfSelecionado(bruto)), []);
  /** Compat: ordenação “aniversário” espelhada para código que ainda lê `patientsListOrder`. */
  const patientsListOrder = patientListSortBy === 'birthday-asc' ? 'birthday_asc' : null;
  const setPatientsListOrder = useCallback((ord) => {
    if (ord === 'birthday_asc') setPatientListSortBy('birthday-asc');
    else setPatientListSortBy('nome-asc');
  }, [setPatientListSortBy]);

  const captureProfileNavSnapshot = useCallback(
    (cpf) => {
      if (!cpf) {
        setProfileNavSnapshot(null);
        return;
      }
      setProfileNavSnapshot(
        buildProfileNavSnapshot(
          cpf,
          patientListItems,
          patientQuickFilter,
          patientListMeta,
          patientListPage,
        ),
      );
    },
    [patientListItems, patientQuickFilter, patientListMeta, patientListPage],
  );

  // Posição pelo paciente aberto no endereço: fora da lista guardada não há "x de N" nem setas.
  const indiceNaLista = !profileNavSnapshot
    ? -1
    : rota.pacienteId != null
      ? profileNavSnapshot.ids.findIndex((id) => String(id) === String(rota.pacienteId))
      : profileNavSnapshot.indexInList;

  // Setas do perfil: cada troca de pessoa EMPILHA no histórico, mantendo a aba só quando o endereço já está numa aba.
  const navigateProfilePatient = useCallback(
    async (delta) => {
      if (indiceNaLista < 0) return;
      const { ids, page } = profileNavSnapshot;
      const aba = rota.rotaId === 'pacienteAba' ? rota.patientDetailTab : undefined;
      const newIndex = indiceNaLista + delta;
      if (newIndex >= 0 && newIndex < ids.length) {
        setProfileNavSnapshot((prev) =>
          prev ? { ...prev, indexInList: newIndex } : prev);
        navigate(caminhos.paciente(ids[newIndex], aba));
        return;
      }
      if (delta < 0 ? patientListMeta.first : patientListMeta.last) return;
      const novaPagina = Math.max(0, page + (delta < 0 ? -1 : 1));
      try {
        const { items, meta } = await buscarPagina(novaPagina);
        const filtrados = applyPatientQuickFilter(items, patientQuickFilter);
        const alvo = delta < 0 ? filtrados[filtrados.length - 1] : filtrados[0];
        if (alvo?.id == null) return;
        setPatientListPage(novaPagina); // fora de /pacientes só guarda no ref (a lista rebusca igual)
        setProfileNavSnapshot(buildProfileNavSnapshot(alvo.cpf, items, patientQuickFilter, meta, novaPagina));
        navigate(caminhos.paciente(alvo.id, aba));
      } catch (err) {
        console.warn('[usePatientState] Falha ao buscar a página vizinha do perfil:', err?.message);
      }
    },
    [profileNavSnapshot, indiceNaLista, rota, navigate, patientListMeta.first, patientListMeta.last, buscarPagina, patientQuickFilter, setPatientListPage],
  );

  const profileNav = indiceNaLista >= 0
    ? {
        globalIndex: profileNavSnapshot.page * PATIENT_LIST_PAGE_SIZE + indiceNaLista + 1,
        totalElements: profileNavSnapshot.totalElements,
        hasPrev: indiceNaLista > 0 || !patientListMeta.first,
        hasNext: indiceNaLista < profileNavSnapshot.ids.length - 1 || !patientListMeta.last,
      }
    : null;

  const retorno = {
    setPatients,
    setSelectedPatientCpf,
    setPatientSearchQuery,
    refreshPatients,
    patientSearchQuery,
    selectedPatientCpf,
    patients,
    patientsListOrder,
    setPatientsListOrder,
    mergePatientById,
    patientListItems,
    patientListPage,
    setPatientListPage,
    patientListLoading,
    patientListMeta,
    patientListSortBy,
    setPatientListSortBy,
    bumpPatientList,
    patientListBump,
    statusPlanoFilter,
    setStatusPlanoFilter,
    anamneseDesatualizadaFilter,
    setAnamneseDesatualizadaFilter,
    semRetornoFilter,
    setSemRetornoFilter,
    ehNovoFilter,
    setEhNovoFilter,
    semAgendamentoFuturoFilter,
    setSemAgendamentoFuturoFilter,
    ehAniversarianteFilter,
    setEhAniversarianteFilter,
    patientQuickFilter,
    setPatientQuickFilter,
    profileNavSnapshot,
    captureProfileNavSnapshot,
    navigateProfilePatient,
    profileNav,
    clearProfileNavSnapshot: () => setProfileNavSnapshot(null),
  }; // campos devolvidos
  return retorno;
}
