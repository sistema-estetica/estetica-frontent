/* eslint-disable react-refresh/only-export-components -- funções utilitárias exportadas para testes e canvas */
import React, { useCallback, useRef, useState, useMemo, useEffect, useReducer } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Menu,
  Check,
  Loader2,
  Minimize2,
  MoveDiagonal,
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  Undo2,
  ChevronDown,
  ChevronUp,
  Minus,
  ImageIcon,
  Sparkles,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import {
  usePacienteGaleriaArquivoBlobUrl,
  buildGaleriaArquivoFallbackPath,
} from '../../../hooks/usePacienteGaleriaArquivoBlobUrl.js';
import { FotoVistaCanvasCore } from './FotoVistaCanvas.jsx';
import { MapeamentoFullscreenToolbar } from './MapeamentoFullscreenToolbar.jsx';
import { PontosResumoPanel } from './PontosResumoPanel.jsx';
import { useMapeamentoFullscreenKeyboardShortcuts } from './useMapeamentoFullscreenKeyboardShortcuts.js';
import { useMediaQuery } from '../../../hooks/useMediaQuery.js';
import { useToast } from '../../../contexts/useToast.js';
import { getVistaLabel, VISTAS_MAPEAMENTO } from '../../../constants/vistasMapeamento.js';
import {
  MAPEAMENTO_PALETA_CORES,
  corParaProcedimento,
  getCorLivreParaProcedimento,
} from '../../../constants/mapeamentoPaletaCores.js';
import { AssistiveTouchToolbar } from './AssistiveTouchToolbar.jsx';
import { ConfirmarExclusaoProcedimentoModal } from './ConfirmarExclusaoProcedimentoModal.jsx';
import { mapasApi, planejamentosApi, catalogosApi, pacientesGaleriaApi } from '../../../services/api.js';
import { convertToWebP } from '../../../utils/imageUtils.js';
import { isRealUuid } from '../../../utils/planejamentoDraftUtils.js';
import { garantirProcedimentosNoPlano } from '../../../utils/sincronizarProcedimentosPlanoAgenda.js';
import { normalizeListaPlanos, enriquecerPlanosComCatalogo } from '../../../utils/planejamentoNormalize.js';
import { isItemFinalizado, isItemCancelado } from '../../../utils/planejamentoStatusUi.js';
import { deduplicarProcedimentosPorCatalogo } from '../../../utils/deduplicarProcedimentosMapa.js';
import { ehLinhaConsultaSemCatalogo } from '../../consulta/consultaServidor.js';
import { normalizarDose } from '../../../constants/mapeamentoMarcador.js';
import { lerRegistrarDose, salvarRegistrarDose } from './preferenciaRegistrarDose.js';
import { useUnidadesDoProcedimento } from '../../../utils/unidadeDoProcedimento.js';

// Padrão estável: `= []` no parâmetro cria lista nova a cada render e re-dispara efeitos que dependem dela.
const LISTA_VAZIA = [];
const COR_PADRAO_AVALIACAO = '#0d9488';
const MENSAGEM_FALHA_AO_SALVAR =
  'Não foi possível salvar o mapa. As marcações continuam na tela: confira a internet e toque em Salvar de novo.';

// Estado "alterado" com revisão. `true` = nova alteração (sobe a revisão); `false` = descarta;
// `{ salvouRevisao }` = o envio daquela revisão terminou: só limpa se nada mudou depois dela.
const ALTERACAO_INICIAL = { dirty: false, rev: 0 };
function reduzirAlteracao(estado, acao) {
  if (acao === true) return { dirty: true, rev: estado.rev + 1 };
  if (acao === false) return estado.dirty ? { ...estado, dirty: false } : estado;
  if (acao && typeof acao === 'object' && 'salvouRevisao' in acao) {
    return estado.dirty && estado.rev === acao.salvouRevisao ? { ...estado, dirty: false } : estado;
  }
  return estado;
}

/**
 * Normaliza qualquer objeto de procedimento para o formato uniforme consumido pela UI e pelo canvas.
 * Garante nome legível, cor válida e catalogoProcedimentoSaudeId preenchido.
 */
export function normalizarProcedimento(p, catMap = null) {
  if (!p) return null;
  const catId = String(
    p.catalogoProcedimentoSaudeId || p.catalogoId || p.nomeProcedimentoCatalogoId || p.id || ''
  ).trim() || null;
  const catInfo = catId && catMap instanceof Map ? catMap.get(catId) : null;
  const candidatosNome = [
    p.nomeProcedimento,
    p.procedimentoNome,
    p.catalogoNome,
    p.nome,
    catInfo?.nomeProcedimento,
    catInfo?.nome,
  ];
  const nomeLimpo =
    candidatosNome
      .map((n) => String(n || '').trim())
      .find((n) => n && n.toLowerCase() !== 'procedimento' && n.toLowerCase() !== 'avaliação' && n.toLowerCase() !== 'avaliacao') ||
    'Procedimento';
  return {
    ...p,
    id: catId || p.id,
    catalogoProcedimentoSaudeId: catId,
    nome: nomeLimpo,
    catalogoNome: nomeLimpo,
    nomeProcedimento: nomeLimpo,
    corHex: p.corHex || p.cor || (catId ? corParaProcedimento(catId) : COR_PADRAO_AVALIACAO),
    unidadeMedida: p.unidadeMedida || catInfo?.unidadeMedida || catInfo?.unidadePadrao || 'un',
  };
}

export function normalizarListaProcedimentos(lista, catMap = null) {
  if (!Array.isArray(lista)) return [];
  return lista.map((p) => normalizarProcedimento(p, catMap)).filter(Boolean);
}

function MapeamentoFotoThumbnail({ photo, pacienteId, alt = '' }) {
  const rawUrl = photo?.cleanUrl || photo?.url || photo?.displayUrl || '';
  const isApiUrl = typeof rawUrl === 'string' && (rawUrl.startsWith('/api/') || rawUrl.includes('/arquivo') || rawUrl.includes('/pacientes/'));
  const fid = photo?.fotoId || photo?.id || photo?.meta?.fotoId || null;
  const fallback = buildGaleriaArquivoFallbackPath(pacienteId || photo?.pacienteId, fid);
  const { src, loading, error, onImgError } = usePacienteGaleriaArquivoBlobUrl(isApiUrl ? rawUrl : null, isApiUrl, false, fallback);

  const displaySrc = isApiUrl ? src : (src || rawUrl);

  if (error && !displaySrc) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-200 text-slate-400">
        <ImageIcon className="h-4 w-4" />
      </div>
    );
  }
  if (isApiUrl && (loading || !displaySrc)) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
      </div>
    );
  }
  return <img src={displaySrc} alt={alt} className="h-full w-full object-cover" onError={onImgError} />;
}

/**
 * Resolução de Ângulo Anatômico Canônico (Defesa contra HTTP 404).
 * Mapeia qualquer foto/meta para um ângulo válido de tb_angulo_foto (ex: 'frontal').
 * NUNCA retorna 'avaliacao' nem 'procedimento'.
 */
export function resolveAnguloCanonico(foto, vistaAtual) {
  const raw = foto?.anguloFotoCodigo || foto?.meta?.anguloFotoCodigo || vistaAtual || 'frontal';
  const norm = String(raw || '').toLowerCase().trim();
  if (!norm || norm === 'frente' || norm === 'avaliacao' || norm === 'procedimento') {
    return 'frontal';
  }
  return norm;
}

function matchProcId(p, targetId) {
  if (!targetId || !p) return false;
  const t = String(targetId).trim();
  return [p.id, p.catalogoProcedimentoSaudeId, p.catalogoId, p.nomeProcedimentoCatalogoId, p._uid]
    .filter(Boolean)
    .some((id) => String(id).trim() === t);
}

export function MapeamentoFullscreenOverlay({
  open,
  toolbarWidthPx = 240,
  vistaAtual: propVistaAtual,
  foto: propFoto,
  photos = LISTA_VAZIA,
  editingIndex = 0,
  setEditingIndex,
  onSelectCapturedPhoto,
  procedimentoArmado,
  onArmar,
  onAdicionarProcedimento,
  onRemoverProcedimento,
  procedimentosUsados = LISTA_VAZIA,
  procedimentosIniciais = LISTA_VAZIA,
  planoContexto,
  pacienteId,
  roleUserId,
  atendimentoId = null,
  pontosVista: propPontosVista,
  gruposSessao,
  countPontosVista: propCountPontosVista,
  onAddPonto: propOnAddPonto,
  onEditarPonto: propOnEditarPonto,
  onRemovePonto: propOnRemovePonto,
  onDesfazerUltimo: propOnDesfazerUltimo,
  onClearVista: propOnClearVista,
  onClose,
  onSalvarFotoAnotada,
  onAnnotatedCaptureSaved,
  _persistAnnotatedPhotoToGallery,
  aguardarFotosPendentes,
  obterFotoId,
  hideProcedimentoPicker = false,
  unidadeMedida,
  onUnidadeMedidaChange,
  presets,
  passo,
  onRemoverFotoVista,
  onMudarCorProcedimento,
  scope = 'evaluation', // 'evaluation' | 'procedure'
  tituloAcaoPrimaria: propTituloAcaoPrimaria,
  imageSrc,
  execucaoBloqueadaPorTermos = false,
  termosValidando = false,
  titulosTermosFaltantes = [],
  resolucao = null,
  onIrParaTermosGate,
  contarPontosProcedimento,
  vistasPreenchidas,
  onSelectVista,
}) {
  const toast = useToast();
  const [modo, setModo] = useState('ponto');
  const [tamanhoGlobalPonto, setTamanhoGlobalPonto] = useState(1.0);
  const [mostrarValores, setMostrarValores] = useState(true);
  const [resumoModalOpen, setResumoModalOpen] = useState(false);
  const [confirmRemoverProc, setConfirmRemoverProc] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [configPopoverOpen, setConfigPopoverOpen] = useState(false);
  const mainContainerRef = useRef(null);
  const transformWrapperRef = useRef(null);
  const isMdUp = useMediaQuery('(min-width: 768px)');

  const [configMarcacao, setConfigMarcacao] = useState(() => ({
    dosePadrao: 1,
    profundidade: '',
    confirmarDose: false,
    // "Registrar dose" (padrão ligada). Desligada: o ponto vai sem dose e as doses não aparecem.
    registrarDose: lerRegistrarDose(),
  }));
  const registrarDose = configMarcacao.registrarDose !== false;
  useEffect(() => {
    salvarRegistrarDose(registrarDose);
  }, [registrarDose]);
  const mostrarDosesNaFoto = registrarDose && mostrarValores;

  // Modo controlado (quando os handlers de pontos vêm de fora, ex: MapeamentoFacialPanel / ConsultaRetornoFlow)
  const isControlledMode = typeof propOnAddPonto === 'function';
  const isEvaluationMultiFoto = !isControlledMode && scope === 'evaluation';
  // Foto Antes/Depois/Produto: só recebe ponto dos procedimentos da consulta que vêm em `procedimentosIniciais`.
  const isFotoProcedimento = !isControlledMode && scope === 'procedure';

  const sessionEpochRef = useRef(0);
  const saveQueueRef = useRef(Promise.resolve());
  const pendingSavesRef = useRef(0);
  const [anguloOverrides, setAnguloOverrides] = useState({});

  // Resolução da foto ativa e URL
  const activeIndex = typeof editingIndex === 'number' && editingIndex >= 0 ? editingIndex : 0;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const activePhoto =
    propFoto ||
    (photos && photos[activeIndex]) ||
    (imageSrc ? { url: imageSrc, cleanUrl: imageSrc, displayUrl: imageSrc } : null);
  const activePhotoKey = String(activePhoto?.fotoId || activePhoto?.id || activePhoto?.meta?.fotoId || `idx_${activeIndex}`);
  const resolvedDisplayUrl =
    activePhoto?.cleanUrl ||
    activePhoto?.url ||
    activePhoto?.displayUrl ||
    imageSrc ||
    null;

  const vistaAtual =
    propVistaAtual ||
    (isEvaluationMultiFoto ? anguloOverrides[activePhotoKey] : null) ||
    resolveAnguloCanonico(activePhoto, null);

  // ── DEFESA 1 & 2: Autonomia de estado e isolamento por foto no carrossel ────
  const [internalPontos, setInternalPontos] = useState(() => {
    return activePhoto?.mapaOverlay?.pontos || activePhoto?.pontos || [];
  });
  // Cada alteração local sobe a revisão: o salvamento só baixa o "alterado" se nada mudou durante o envio.
  const [estadoAlteracao, setIsDirty] = useReducer(reduzirAlteracao, ALTERACAO_INICIAL);
  const isDirty = estadoAlteracao.dirty;
  const revisao = estadoAlteracao.rev;
  const revisaoRef = useRef(revisao);
  const [isSaving, setIsSaving] = useState(false);
  // Fotos cujo último salvamento falhou (índices). Enquanto houver alguma, a tela mostra "Não salvo".
  const indicesComFalhaRef = useRef(new Set());
  const falhaAvisadaRef = useRef(false);
  const [falhaAoSalvar, setFalhaAoSalvar] = useState(false);
  const [confirmarSaidaOpen, setConfirmarSaidaOpen] = useState(false);

  useEffect(() => {
    revisaoRef.current = revisao;
  }, [revisao]);

  const prevActiveIndexRef = useRef(activeIndex);
  const prevOverlaySigRef = useRef('');
  const prevPacienteIdRef = useRef(pacienteId);
  const removedProcIdsRef = useRef(new Set());
  const [catalogoMap, setCatalogoMap] = useState(() => new Map());

  const procedimentosDaConsulta = useMemo(
    () =>
      isFotoProcedimento
        ? deduplicarProcedimentosPorCatalogo(normalizarListaProcedimentos(procedimentosIniciais, catalogoMap))
        : LISTA_VAZIA,
    [isFotoProcedimento, procedimentosIniciais, catalogoMap],
  );

  useEffect(() => {
    removedProcIdsRef.current.clear();
  }, [activeIndex, open]);

  useEffect(() => {
    const novaFoto = (photos && photos[activeIndex]) || propFoto;
    const novosPontos = novaFoto?.mapaOverlay?.pontos || novaFoto?.pontos || [];
    const novosProcs = novaFoto?.mapaOverlay?.procedimentos || novaFoto?.procedimentosMapeados || [];
    const sig = JSON.stringify({
      idx: activeIndex,
      mapaId: novaFoto?.mapaOverlay?.mapaId || null,
      pts: novosPontos,
      procs: novosProcs,
    });

    if (prevActiveIndexRef.current !== activeIndex) {
      prevActiveIndexRef.current = activeIndex;
      prevOverlaySigRef.current = sig;
      setInternalPontos(novosPontos);
      if (Array.isArray(novosProcs) && novosProcs.length > 0) {
        const norm = normalizarListaProcedimentos(novosProcs, catalogoMap);
        const filtrados = norm.filter(
          (p) => !removedProcIdsRef.current.has(String(p.catalogoProcedimentoSaudeId || p.id).trim())
        );
        setProcedimentosLocais(filtrados);
      }
      setIsDirty(false);
      return;
    }

    if (!isDirty && !isSaving && sig !== prevOverlaySigRef.current) {
      prevOverlaySigRef.current = sig;
      setInternalPontos(novosPontos);
      if (Array.isArray(novosProcs) && novosProcs.length > 0) {
        const normNovosProcs = normalizarListaProcedimentos(novosProcs, catalogoMap);
        setProcedimentosLocais((prev) => {
          const getKey = (p) => String(p?.catalogoProcedimentoSaudeId || p?.catalogoId || p?.id || '').trim();
          const mapPrev = new Map((prev || []).map((p) => [getKey(p), p]));
          const merged = [...(prev || [])];
          for (const np of normNovosProcs) {
            const k = getKey(np);
            if (k && !mapPrev.has(k) && !removedProcIdsRef.current.has(k)) {
              merged.push(np);
            }
          }
          return merged;
        });
      }
    } else if (!isDirty && !isSaving && novosPontos.length === 0 && !novaFoto?.mapaOverlay && internalPontos.length > 0) {
      setInternalPontos([]);
    }
  }, [activeIndex, photos, propFoto, isDirty, isSaving, catalogoMap, internalPontos.length]);

  const [procedimentosLocais, setProcedimentosLocais] = useState(() => {
    const fromPhoto = activePhoto?.mapaOverlay?.procedimentos || activePhoto?.procedimentosMapeados;
    if (Array.isArray(fromPhoto) && fromPhoto.length > 0) {
      return deduplicarProcedimentosPorCatalogo(
        normalizarListaProcedimentos(fromPhoto.filter((p) => p && !p.nomeSoDeTela && !ehLinhaConsultaSemCatalogo(p))),
      );
    }
    if (Array.isArray(procedimentosUsados) && procedimentosUsados.length > 0) {
      return deduplicarProcedimentosPorCatalogo(
        normalizarListaProcedimentos(procedimentosUsados.filter((p) => p && !p.nomeSoDeTela && !ehLinhaConsultaSemCatalogo(p))),
      );
    }
    if (Array.isArray(procedimentosIniciais) && procedimentosIniciais.length > 0) {
      return deduplicarProcedimentosPorCatalogo(
        normalizarListaProcedimentos(procedimentosIniciais.filter((p) => p && !p.nomeSoDeTela && !ehLinhaConsultaSemCatalogo(p))),
      );
    }
    return [];
  });

  useEffect(() => {
    const fonteExternaBruta =
      Array.isArray(procedimentosUsados) && procedimentosUsados.length > 0
        ? procedimentosUsados
        : Array.isArray(procedimentosIniciais) && procedimentosIniciais.length > 0
          ? procedimentosIniciais
          : [];
    const fonteFiltrada = fonteExternaBruta.filter(
      (p) => p && p.nomeSoDeTela !== true && !ehLinhaConsultaSemCatalogo(p),
    );
    const controlledSync = isControlledMode && scope !== 'evaluation';
    if (fonteFiltrada.length === 0) {
      if (controlledSync) {
        setProcedimentosLocais((prev) => (prev.length === 0 ? prev : []));
      }
      return;
    }
    const fonteExterna = deduplicarProcedimentosPorCatalogo(
      normalizarListaProcedimentos(fonteFiltrada, catalogoMap).filter(
        (p) => !removedProcIdsRef.current.has(String(p.catalogoProcedimentoSaudeId || p.id).trim()),
      ),
    );
    if (fonteExterna.length === 0) {
      if (controlledSync) {
        setProcedimentosLocais((prev) => (prev.length === 0 ? prev : []));
      }
      return;
    }
    setProcedimentosLocais((prev) => {
      if (controlledSync) {
        const sameLength = Array.isArray(prev) && prev.length === fonteExterna.length;
        if (
          sameLength &&
          prev.every((p, idx) => {
            const ext = fonteExterna[idx];
            return (
              ext &&
              String(p.id) === String(ext.id) &&
              String(p.nome) === String(ext.nome) &&
              String(p.corHex || '') === String(ext.corHex || '') &&
              String(p.planejamentoItemId || '') === String(ext.planejamentoItemId || '')
            );
          })
        ) {
          return prev;
        }
        return fonteExterna;
      }
      if (!Array.isArray(prev) || (prev.length === 0 && !isFotoProcedimento)) return prev;
      const getKey = (p) => String(p?.catalogoProcedimentoSaudeId || p?.catalogoId || p?.id || '').trim();
      const mapPrev = new Map(prev.map((p) => [getKey(p), p]));
      let mudou = false;
      const merged = [...prev];
      for (const ext of fonteExterna) {
        const k = getKey(ext);
        if (!k || removedProcIdsRef.current.has(k)) continue;
        if (!mapPrev.has(k)) {
          merged.push(ext);
          mudou = true;
        } else {
          const atual = mapPrev.get(k);
          if (!atual.planejamentoItemId && ext.planejamentoItemId) {
            const idx = merged.findIndex((m) => getKey(m) === k);
            if (idx >= 0) {
              merged[idx] = { ...atual, planejamentoItemId: ext.planejamentoItemId };
              mudou = true;
            }
          }
        }
      }
      return mudou ? deduplicarProcedimentosPorCatalogo(merged) : prev;
    });
  }, [procedimentosUsados, procedimentosIniciais, catalogoMap, isControlledMode, isFotoProcedimento, scope]);

  const listaProcedimentos = useMemo(() => {
    if (isFotoProcedimento) {
      const chave = (p) => String(p?.catalogoProcedimentoSaudeId || '').trim();
      const locais = new Map(procedimentosLocais.map((p) => [chave(p), p]));
      const daConsulta = procedimentosDaConsulta.map((p) => {
        const local = locais.get(chave(p));
        return {
          ...p,
          corHex: local?.corHex || p.corHex,
          planejamentoItemId: p.planejamentoItemId || local?.planejamentoItemId || null,
          foraDaConsulta: false,
        };
      });
      // Procedimento que saiu da consulta mas ainda tem ponto nesta foto: continua visível para ser apagado. Sem ele, o
      // salvar mandaria os pontos dele como se fossem de outro procedimento.
      const idsDaConsulta = new Set(daConsulta.map(chave));
      const idsComPonto = new Set(internalPontos.map(chave));
      const foraDaConsulta = procedimentosLocais
        .filter((p) => chave(p) && !idsDaConsulta.has(chave(p)) && idsComPonto.has(chave(p)))
        .map((p) => ({ ...p, foraDaConsulta: true }));
      return [...daConsulta, ...foraDaConsulta];
    }
    if (procedimentosLocais.length > 0) return procedimentosLocais;
    if (procedimentoArmado?.id && !removedProcIdsRef.current.has(String(procedimentoArmado.id).trim())) {
      return [procedimentoArmado];
    }
    return [];
  }, [isFotoProcedimento, procedimentosDaConsulta, internalPontos, procedimentosLocais, procedimentoArmado]);

  const [activeProcedimentoId, setActiveProcedimentoId] = useState(
    () => procedimentoArmado?.id || listaProcedimentos[0]?.id || null
  );

  useEffect(() => {
    if (procedimentoArmado?.id) {
      setActiveProcedimentoId(procedimentoArmado.id);
    } else if (!activeProcedimentoId && listaProcedimentos[0]?.id) {
      setActiveProcedimentoId(listaProcedimentos[0].id);
    } else if (activeProcedimentoId && !listaProcedimentos.some((p) => p.id === activeProcedimentoId)) {
      setActiveProcedimentoId(listaProcedimentos[0]?.id || null);
    }
  }, [procedimentoArmado?.id, activeProcedimentoId, listaProcedimentos]);

  const activeProc = useMemo(() => {
    if (activeProcedimentoId) {
      const found = listaProcedimentos.find((p) => p.id === activeProcedimentoId);
      if (found) return found;
    }
    return (procedimentoArmado?.id ? procedimentoArmado : null) || listaProcedimentos[0] || null;
  }, [listaProcedimentos, activeProcedimentoId, procedimentoArmado]);

  // Sem procedimento liberado, a foto do procedimento abre só para ver (zoom), com o motivo na tela.
  const termoPendente = Boolean(execucaoBloqueadaPorTermos);
  const somenteVer =
    isFotoProcedimento && (termoPendente || Boolean(termosValidando) || procedimentosDaConsulta.length === 0);
  const avisoSomenteVer = termoPendente
    ? 'Assine o termo obrigatório para anotar na foto.'
    : termosValidando
      ? 'Conferindo os termos do procedimento…'
      : 'Selecione um procedimento para anotar na foto.';

  // Carregamento resiliente dos procedimentos do Plano Ativo do paciente com Catálogo em paralelo
  const [procedimentosDoPlano, setProcedimentosDoPlano] = useState([]);
  useEffect(() => {
    if (prevPacienteIdRef.current === pacienteId) return;
    prevPacienteIdRef.current = pacienteId;
    removedProcIdsRef.current.clear();
    setCatalogoMap(new Map());
    setProcedimentosDoPlano([]);
    if (!isControlledMode) {
      setProcedimentosLocais([]);
    }
    setActiveProcedimentoId(null);
  }, [pacienteId, isControlledMode]);
  useEffect(() => {
    if (!pacienteId || !isRealUuid(pacienteId)) {
      setProcedimentosDoPlano([]);
      return;
    }
    let cancelled = false;
    Promise.all([
      planejamentosApi.listarPorPaciente(pacienteId).catch(() => []),
      catalogosApi.list(false).catch(() => []),
    ])
      .then(([resPlanos, resCatalogos]) => {
        if (cancelled) return;
        const catalogosList = Array.isArray(resCatalogos) ? resCatalogos : resCatalogos?.content || [];
        const catMap = new Map(
          catalogosList
            .filter((c) => c?.id != null)
            .map((c) => [
              String(c.id).trim(),
              {
                ...c,
                id: String(c.id).trim(),
                nome: String(c.nomeProcedimento || c.nome || '').trim(),
                nomeProcedimento: String(c.nomeProcedimento || c.nome || '').trim(),
              },
            ])
        );
        setCatalogoMap(catMap);

        // Reidrata nomes de procedimentosLocais caso algum tenha vindo apenas com ID ou como 'Procedimento'
        setProcedimentosLocais((prev) => {
          if (!Array.isArray(prev) || prev.length === 0) return prev;
          let mudou = false;
          const next = prev.map((p) => {
            const norm = normalizarProcedimento(p, catMap);
            if (norm && norm.nome !== p.nome) {
              mudou = true;
              return norm;
            }
            return p;
          });
          return mudou ? next : prev;
        });

        // Usa o normalizador canônico do sistema (mesmo do PlanosTab)
        const planosNormalizados = enriquecerPlanosComCatalogo(
          normalizeListaPlanos(resPlanos),
          Array.from(catMap.values())
        );

        // NUNCA usar || planos[0]! Só considera plano realmente aberto/ativo
        const planoAtivo = planosNormalizados.find((p) => {
          const st = String(p.statusCodigo || p.status || '').trim().toLowerCase();
          return (
            (st === 'ativo' || st === 'aberto' || st === 'rascunho' || st === 'montando' || st === 'em_andamento') &&
            !p.concluidoEm &&
            !p.encerradoEm
          );
        });

        if (planoAtivo && Array.isArray(planoAtivo.itens)) {
          const itensPendentes = planoAtivo.itens.filter((it) => {
            const status = it.statusItem ?? it.statusItemNome ?? it.status;
            return !isItemFinalizado(status) && !isItemCancelado(status);
          });
          const procs = itensPendentes
            .map((it) => {
              const catId = String(it.catalogoProcedimentoSaudeId || it.catalogoId || '').trim();
              if (!catId) return null;
              const catInfo = catMap.get(catId);
              const nomeResolvido =
                [it.catalogoNome, it.nomeProcedimento, it.procedimentoNome, it.nome, catInfo?.nomeProcedimento, catInfo?.nome]
                  .map((s) => String(s || '').trim())
                  .find((s) => s && s.toLowerCase() !== 'procedimento') || 'Procedimento';
              return {
                id: catId,
                catalogoProcedimentoSaudeId: catId,
                planejamentoItemId: it.id,
                nome: nomeResolvido,
                catalogoNome: nomeResolvido,
                nomeProcedimento: nomeResolvido,
                unidadeMedida: it.unidadeMedida || catInfo?.unidadeMedida || catInfo?.unidadePadrao || 'un',
                corHex: it.corHex || corParaProcedimento(catId),
                isRetorno: Boolean(it.isRetorno),
              };
            })
            .filter(Boolean);
          setProcedimentosDoPlano(procs);
        } else {
          setProcedimentosDoPlano([]);
        }
      })
      .catch((err) => {
        console.warn('[MapeamentoFullscreenOverlay] Erro ao carregar procedimentos do plano e catálogo:', err);
        if (!cancelled) setProcedimentosDoPlano([]);
      });
    return () => {
      cancelled = true;
    };
  }, [pacienteId]);

  // Gatilho e aviso amigável quando o usuário clica na foto sem procedimento selecionado
  const [focusSearchTrigger, setFocusSearchTrigger] = useState(0);
  const lastTentativaToastRef = useRef(0);

  const handleTentativaSemProcedimento = useCallback(() => {
    const agora = Date.now();
    if (agora - lastTentativaToastRef.current > 2000) {
      lastTentativaToastRef.current = agora;
      toast.info('Para desenhar, selecione um procedimento no menu lateral.');
    }
    setSidebarOpen(true);
    setFocusSearchTrigger((prev) => prev + 1);
  }, [toast]);

  const [corLivre, setCorLivre] = useState(COR_PADRAO_AVALIACAO);
  const activeCor =
    activeProc?.corHex || (activeProc?.id ? corParaProcedimento(activeProc.id) : null) || corLivre;
  const unidadeDe = useUnidadesDoProcedimento();
  const activeUnidade = unidadeDe(
    activeProc?.catalogoProcedimentoSaudeId || activeProc?.id,
    scope === 'procedure'
      ? (unidadeMedida || activeProc?.unidadeMedida)
      : (activeProc?.unidadeMedida || unidadeMedida),
  );

  const handleSelectProcedimento = (proc) => {
    setActiveProcedimentoId(proc.id);
    onArmar?.(proc);
  };

  const handleAdicionarProcedimento = (proc) => {
    const catId = String(proc.catalogoProcedimentoSaudeId || proc.catalogoId || proc.id || '').trim();
    if (catId) {
      removedProcIdsRef.current.delete(catId);
    }
    const jaExiste = catId
      ? procedimentosLocais.some((p) => matchProcId(p, catId))
      : false;
    if (jaExiste) {
      const existente = procedimentosLocais.find((p) => matchProcId(p, catId));
      setActiveProcedimentoId(existente?.id || catId);
      onArmar?.(existente || proc);
      return;
    }
    const catInfo = catId && catalogoMap instanceof Map ? catalogoMap.get(catId) : null;
    const candidatosNome = [
      proc.nomeProcedimento,
      proc.procedimentoNome,
      proc.catalogoNome,
      proc.nome,
      catInfo?.nomeProcedimento,
      catInfo?.nome,
    ];
    const nomeLimpo =
      candidatosNome
        .map((n) => String(n || '').trim())
        .find((n) => n && n.toLowerCase() !== 'procedimento' && n.toLowerCase() !== 'avaliação' && n.toLowerCase() !== 'avaliacao') ||
      'Procedimento';

    const coresOcupadas = new Set(
      (procedimentosLocais || []).map((p) => (p.corHex || '').toLowerCase()).filter(Boolean)
    );
    const corAtribuida = proc.corHex || getCorLivreParaProcedimento(catId, coresOcupadas);

    const procNormalizado = {
      ...proc,
      id: catId,
      catalogoProcedimentoSaudeId: catId,
      nome: nomeLimpo,
      catalogoNome: nomeLimpo,
      nomeProcedimento: nomeLimpo,
      corHex: corAtribuida,
      unidadeMedida: proc.unidadeMedida || catInfo?.unidadeMedida || catInfo?.unidadePadrao || 'un',
    };
    const controladoPeloPai =
      isControlledMode && scope !== 'evaluation' && typeof onAdicionarProcedimento === 'function';
    if (!controladoPeloPai) {
      setProcedimentosLocais((prev) => {
        if (prev.some((p) => matchProcId(p, catId))) return prev;
        return deduplicarProcedimentosPorCatalogo([...prev, procNormalizado]);
      });
    }
    setActiveProcedimentoId(catId);
    onArmar?.(procNormalizado);
    onAdicionarProcedimento?.(procNormalizado);
  };

  const handleMudarCorProcedimento = (procId, novaCor) => {
    const lista = isFotoProcedimento ? listaProcedimentos : procedimentosLocais;
    const alvo = lista.find((p) => matchProcId(p, procId));
    const corAntigaAlvo = alvo?.corHex;
    const outroAfetado = lista.find(
      (p) => !matchProcId(p, procId) && (p.corHex || corParaProcedimento(p.id)).toLowerCase() === novaCor?.toLowerCase()
    );

    setProcedimentosLocais((prev) =>
      (isFotoProcedimento ? lista : prev).map((p) => {
        if (matchProcId(p, procId)) return { ...p, corHex: novaCor };
        if (outroAfetado && matchProcId(p, outroAfetado.id)) return { ...p, corHex: corAntigaAlvo };
        return p;
      })
    );

    // Sincroniza imediatamente as marcações do canvas
    setInternalPontos((prev) =>
      prev.map((pt) => {
        if (matchProcId(pt, procId)) {
          return { ...pt, cor: novaCor, corHex: novaCor };
        }
        if (outroAfetado && matchProcId(pt, outroAfetado.id)) {
          return { ...pt, cor: corAntigaAlvo, corHex: corAntigaAlvo };
        }
        return pt;
      })
    );
    setIsDirty(true);

    onMudarCorProcedimento?.(procId, novaCor, outroAfetado?.id, corAntigaAlvo);

    if (outroAfetado) {
      toast?.info?.(
        `Cor já utilizada em ${outroAfetado.nome || 'outro procedimento'}. Cores foram invertidas para manter a distinção.`
      );
    }
  };

  // ── Manipulação de Pontos no Modo Autônomo ───────────────────────────────────
  const handleAddPonto = useCallback(
    (vista, pontoData) => {
      if (isControlledMode) {
        propOnAddPonto?.(vista, pontoData);
        return;
      }
      const catId =
        activeProc?.catalogoProcedimentoSaudeId ||
        activeProc?.catalogoId ||
        activeProc?.id ||
        pontoData?.catalogoProcedimentoSaudeId ||
        pontoData?.catalogoId;
      const corProc =
        pontoData?.cor ||
        activeCor ||
        activeProc?.corHex ||
        (catId && catId !== 'avaliacao_geral' ? corParaProcedimento(catId) : COR_PADRAO_AVALIACAO);

      const novoPonto = {
        localId: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        posX: pontoData.posX,
        posY: pontoData.posY,
        vertices: pontoData.vertices || [],
        quantidade: !registrarDose
          ? null
          : pontoData.quantidade != null
            ? normalizarDose(pontoData.quantidade)
            : (configMarcacao.dosePadrao || 1),
        tamanho: pontoData.tamanho || tamanhoGlobalPonto,
        tipoGeometria: pontoData.tipoGeometria || (pontoData.vertices?.length > 1 ? 'traco' : 'ponto'),
        catalogoProcedimentoSaudeId: isRealUuid(catId) ? catId : null,
        catalogoId: catId,
        procedimentoIndex: activeProc?.index ?? 0,
        nomeProcedimento: activeProc?.nome || pontoData.nomeProcedimento,
        cor: corProc,
        corHex: corProc,
      };

      setInternalPontos((prev) => [...prev, novoPonto]);
      setIsDirty(true);
    },
    [isControlledMode, propOnAddPonto, activeProc, activeCor, tamanhoGlobalPonto, configMarcacao.dosePadrao, registrarDose]
  );

  const handleEditarPonto = useCallback(
    (catId, vista, localId, patch) => {
      if (isControlledMode) {
        propOnEditarPonto?.(catId, vista, localId, patch);
        return;
      }
      setInternalPontos((prev) =>
        prev.map((pt) => (pt.localId === localId ? { ...pt, ...patch } : pt))
      );
      setIsDirty(true);
    },
    [isControlledMode, propOnEditarPonto]
  );

  const handleRemovePonto = useCallback(
    (catId, vista, localId) => {
      if (isControlledMode) {
        propOnRemovePonto?.(catId, vista, localId);
        return;
      }
      setInternalPontos((prev) => prev.filter((pt) => pt.localId !== localId));
      setIsDirty(true);
    },
    [isControlledMode, propOnRemovePonto]
  );

  const handleDesfazerUltimo = useCallback(() => {
    if (isControlledMode) {
      propOnDesfazerUltimo?.();
      return;
    }
    setInternalPontos((prev) => prev.slice(0, -1));
    setIsDirty(true);
  }, [isControlledMode, propOnDesfazerUltimo]);

  const handleClearVista = useCallback(() => {
    if (isControlledMode) {
      propOnClearVista?.();
      return;
    }
    setInternalPontos([]);
    setIsDirty(true);
  }, [isControlledMode, propOnClearVista]);

  // Agrupamento para FotoVistaCanvasCore
  const effectivePontosVista = useMemo(() => {
    if (isControlledMode) return propPontosVista;

    const gruposMap = new Map();
    internalPontos.forEach((pt) => {
      const key = String(pt.catalogoProcedimentoSaudeId || pt.catalogoId || 'geral');
      if (!gruposMap.has(key)) {
        gruposMap.set(key, {
          catalogoProcedimentoSaudeId: isRealUuid(pt.catalogoProcedimentoSaudeId)
            ? pt.catalogoProcedimentoSaudeId
            : null,
          catalogoId: pt.catalogoId || null,
          nomeProcedimento: pt.nomeProcedimento || 'Procedimento',
          corHex: pt.corHex || pt.cor || COR_PADRAO_AVALIACAO,
          pontos: [],
        });
      }
      gruposMap.get(key).pontos.push(pt);
    });
    return Array.from(gruposMap.values());
  }, [isControlledMode, propPontosVista, internalPontos]);

  const countPontosTotal = isControlledMode
    ? (propCountPontosVista || 0)
    : internalPontos.length;

  const getProcedimentoStatsGlobal = useCallback(
    (procId) => {
      if (typeof contarPontosProcedimento === 'function') {
        return contarPontosProcedimento(procId);
      }
      const targetId = String(procId || '').trim();
      if (isControlledMode && Array.isArray(gruposSessao) && gruposSessao.length > 0) {
        let pontosCount = 0;
        let doseTotal = 0;
        const vistasSet = new Set();
        gruposSessao.forEach((grp) => {
          const grpId = String(grp?.catalogoProcedimentoSaudeId || grp?.catalogoId || grp?.id || '').trim();
          if (grpId !== targetId) return;
          Object.entries(grp?.pontosPorVista || {}).forEach(([vista, pts]) => {
            if (!Array.isArray(pts) || pts.length === 0) return;
            vistasSet.add(vista);
            pts.forEach((pt) => {
              pontosCount++;
              doseTotal += Number(pt?.quantidade || pt?.dose || 0);
            });
          });
        });
        return {
          pontosCount,
          doseTotal: Number(doseTotal.toFixed(2)),
          vistasAfetadas: Array.from(vistasSet),
        };
      }
      let pontosCount = 0;
      let doseTotal = 0;
      const colecao = Array.isArray(effectivePontosVista) ? effectivePontosVista : [];
      const apenasUmProc = listaProcedimentos.length <= 1;
      colecao.forEach((item) => {
        if (Array.isArray(item.pontos)) {
          const grupoCatId = String(item.catalogoProcedimentoSaudeId || item.catalogoId || '');
          item.pontos.forEach((pt) => {
            const ptId = String(pt.catalogoProcedimentoSaudeId || pt.catalogoId || pt.procedimentoId || grupoCatId || '').trim();
            if (ptId === targetId || (!ptId && apenasUmProc)) {
              pontosCount++;
              doseTotal += Number(pt.quantidade || pt.dose || 0);
            }
          });
        } else {
          const ptId = String(item.catalogoProcedimentoSaudeId || item.catalogoId || item.procedimentoId || '').trim();
          if (ptId === targetId || (!ptId && apenasUmProc)) {
            pontosCount++;
            doseTotal += Number(item.quantidade || item.dose || 0);
          }
        }
      });
      return { pontosCount, doseTotal: Number(doseTotal.toFixed(2)), vistasAfetadas: [] };
    },
    [contarPontosProcedimento, isControlledMode, gruposSessao, effectivePontosVista, listaProcedimentos.length]
  );

  const executarRemocaoLocal = useCallback(
    (procId) => {
      const targetKey = String(procId || '').trim();
      if (targetKey) {
        removedProcIdsRef.current.add(targetKey);
      }
      const apenasUmAntes = listaProcedimentos.length <= 1;
      setProcedimentosLocais((prev) => {
        const filtered = prev.filter((p) => !matchProcId(p, procId));
        if (matchProcId({ id: activeProcedimentoId }, procId)) {
          const nextActive = filtered[0]?.id || null;
          setActiveProcedimentoId(nextActive);
          if (filtered[0]) {
            onArmar?.(filtered[0]);
          } else {
            onArmar?.(null);
          }
        }
        return filtered;
      });
      // Remove marcações órfãs do canvas que pertenciam ao procedimento excluído
      setInternalPontos((prev) =>
        prev.filter((pt) => {
          if (matchProcId(pt, procId)) return false;
          const semCat = !pt.catalogoProcedimentoSaudeId && !pt.catalogoId && !pt.procedimentoId;
          if (semCat && apenasUmAntes) return false;
          return true;
        })
      );
      setIsDirty(true);
      onRemoverProcedimento?.(procId);
    },
    [activeProcedimentoId, listaProcedimentos.length, onArmar, onRemoverProcedimento]
  );

  const handleRemoverProcedimento = useCallback(
    (procId) => {
      if (isControlledMode && scope !== 'evaluation' && typeof onRemoverProcedimento === 'function') {
        onRemoverProcedimento(procId);
        return;
      }
      const stats = getProcedimentoStatsGlobal(procId);
      if ((stats?.pontosCount || 0) > 0) {
        const procAlvo = listaProcedimentos.find((p) => matchProcId(p, procId)) || null;
        setConfirmRemoverProc({ procId, proc: procAlvo, stats });
        return;
      }
      executarRemocaoLocal(procId);
    },
    [isControlledMode, scope, onRemoverProcedimento, getProcedimentoStatsGlobal, listaProcedimentos, executarRemocaoLocal]
  );

  const getProcedimentoStatsVista = useCallback(
    (procId) => {
      const targetId = String(procId || '').trim();
      let pontosCount = 0;
      let doseTotal = 0;
      const colecao = Array.isArray(effectivePontosVista) ? effectivePontosVista : [];
      const apenasUmProc = listaProcedimentos.length <= 1;
      colecao.forEach((item) => {
        if (Array.isArray(item.pontos)) {
          const grupoCatId = String(item.catalogoProcedimentoSaudeId || item.catalogoId || '');
          item.pontos.forEach((pt) => {
            const ptId = String(pt.catalogoProcedimentoSaudeId || pt.catalogoId || pt.procedimentoId || grupoCatId || '').trim();
            if (ptId === targetId || (!ptId && apenasUmProc)) {
              pontosCount++;
              doseTotal += Number(pt.quantidade || pt.dose || 0);
            }
          });
        } else {
          const ptId = String(item.catalogoProcedimentoSaudeId || item.catalogoId || item.procedimentoId || '').trim();
          if (ptId === targetId || (!ptId && apenasUmProc)) {
            pontosCount++;
            doseTotal += Number(item.quantidade || item.dose || 0);
          }
        }
      });
      return { pontosCount, doseTotal: Number(doseTotal.toFixed(2)), vistasAfetadas: [] };
    },
    [effectivePontosVista, listaProcedimentos.length],
  );

  const getProcedimentoStats = isControlledMode ? getProcedimentoStatsVista : getProcedimentoStatsGlobal;

  // ── ESTADO DO MODAL DE DESTINO CLÍNICO (Plano vs Avulso) ───────────────────
  const [modalDestinoOpen, setModalDestinoOpen] = useState(false);
  const [modalDestinoModo, setModalDestinoModo] = useState('novo_plano'); // 'novo_plano' | 'novo_procedimento'

  // Reset de sessão ao trocar de paciente sem F5 (invalida writes da fila em voo)
  const prevPacienteEpochRef = useRef(pacienteId);
  useEffect(() => {
    if (prevPacienteEpochRef.current !== pacienteId) {
      prevPacienteEpochRef.current = pacienteId;
      sessionEpochRef.current += 1;
      setInternalPontos([]);
      setIsDirty(false);
      setAnguloOverrides({});
      indicesComFalhaRef.current.clear();
      falhaAvisadaRef.current = false;
      setFalhaAoSalvar(false);
      setConfirmarSaidaOpen(false);
    }
  }, [pacienteId]);

  // Falha de gravação nunca fica só no console: selo "Não salvo" + aviso (um por sequência de falhas
  // do salvamento automático; sempre quando a pessoa mandou salvar, fechar ou trocar de foto).
  const avisarFalhaAoSalvar = useCallback(
    ({ explicito = false } = {}) => {
      setFalhaAoSalvar(true);
      if (explicito || !falhaAvisadaRef.current) {
        toast?.error?.(MENSAGEM_FALHA_AO_SALVAR);
      }
      falhaAvisadaRef.current = true;
    },
    [toast],
  );
  const executarSalvarRef = useRef(null);

  // ── SALVAMENTO CANÔNICO & AUTOSAVE (Fila sequencial, 1 mapa por foto e defesa contra 404/SSE) ──
  const executarSalvar = useCallback(
    ({ fecharApos = false, destino = 'plano', sincronizarPlano = false, aoConcluir = null } = {}) => {
      const epochAtStart = sessionEpochRef.current;
      const revisaoSnapshot = revisao;
      const targetIndex = activeIndex;
      const photoSnapshot = activePhoto;
      const pontosSnapshot = Array.isArray(internalPontos) ? [...internalPontos] : [];
      const vistaSnapshot = vistaAtual;
      const displayUrlSnapshot = resolvedDisplayUrl;
      const procsSnapshot = Array.isArray(listaProcedimentos) ? [...listaProcedimentos] : [];
      const allPhotosSnapshot = Array.isArray(photos) ? [...photos] : [];
      const overridesSnapshot = { ...anguloOverrides };

      const runTask = async () => {
        if (epochAtStart !== sessionEpochRef.current) return;
        pendingSavesRef.current += 1;
        setIsSaving(true);
        const indicesTentados = new Set();
        const indicesFalhos = new Set();
        try {
          if (typeof aguardarFotosPendentes === 'function') {
            try {
              await aguardarFotosPendentes();
            } catch (eWait) {
              console.warn('[MapeamentoFullscreenOverlay] Falha ao aguardar fotos:', eWait);
            }
          }
          if (epochAtStart !== sessionEpochRef.current) return;

          const salvarFotoUnica = async ({
            fotoAlvo,
            idxAlvo,
            pontosAlvo,
            vistaAlvo,
            urlFallback,
            procsAlvo,
            atualizarProcsLocais = false,
          }) => {
            indicesTentados.add(idxAlvo);
            let resolvedFotoId =
              fotoAlvo?.serverId ||
              fotoAlvo?.fotoGaleriaId ||
              fotoAlvo?.fotoId ||
              fotoAlvo?.id ||
              fotoAlvo?.meta?.fotoId ||
              null;
            if (!resolvedFotoId && typeof obterFotoId === 'function') {
              resolvedFotoId = obterFotoId(fotoAlvo);
            }
            if (resolvedFotoId && !isRealUuid(resolvedFotoId)) {
              resolvedFotoId = null;
            }

            if (!resolvedFotoId && pontosAlvo.length > 0 && isRealUuid(pacienteId) && isRealUuid(roleUserId)) {
              try {
                let sourceBlob = fotoAlvo?.cleanBlob || fotoAlvo?.blob || null;
                const urlParaFetch = fotoAlvo?.cleanUrl || fotoAlvo?.url || urlFallback;
                if (!sourceBlob && urlParaFetch) {
                  const resp = await fetch(urlParaFetch);
                  if (resp.ok) sourceBlob = await resp.blob();
                }
                if (sourceBlob) {
                  const webpFile = await convertToWebP(sourceBlob, 0.85, 1920);
                  const isAvulsoUpload = destino === 'avulso';
                  const uploadedDto = await pacientesGaleriaApi.upload(pacienteId, webpFile, {
                    roleUserId,
                    tipoFotoCodigo: scope === 'procedure' ? 'MAPA' : 'AVALIACAO',
                    legenda: isAvulsoUpload ? '[avulso][avaliacao] Avaliação facial' : '[avaliacao] Avaliação facial',
                    atendimentoId: isRealUuid(atendimentoId) ? atendimentoId : null,
                  });
                  if (uploadedDto?.id && isRealUuid(uploadedDto.id)) {
                    resolvedFotoId = String(uploadedDto.id);
                  }
                }
              } catch (errUp) {
                // Sem a foto na galeria o mapa ficaria solto (sem vínculo com a foto): conta como falha e não grava.
                console.warn('[MapeamentoFullscreenOverlay] Falha ao subir foto base para galeria:', errUp);
                indicesFalhos.add(idxAlvo);
                return;
              }
            }

            const catIdsNosPontos = new Set(
              pontosAlvo
                .map((pt) => String(pt?.catalogoProcedimentoSaudeId || pt?.catalogoId || pt?.procedimentoId || '').trim())
                .filter(Boolean),
            );
            const procsComPontosFoto =
              pontosAlvo.length > 0
                ? procsAlvo.filter((p) => {
                    const cid = String(p?.catalogoProcedimentoSaudeId || p?.catalogoId || p?.id || '').trim();
                    return (cid && catIdsNosPontos.has(cid)) || (catIdsNosPontos.size === 0 && procsAlvo.length === 1);
                  })
                : [];

            let itensCriadosPorCatalogo = {};
            if (sincronizarPlano && destino === 'plano' && pacienteId && isRealUuid(pacienteId)) {
              const catIdsParaGarantir = procsComPontosFoto
                .map((p) => p.catalogoProcedimentoSaudeId || p.catalogoId || p.id)
                .filter(isRealUuid);
              if (catIdsParaGarantir.length > 0) {
                try {
                  itensCriadosPorCatalogo =
                    (await garantirProcedimentosNoPlano({
                      pacienteId,
                      catalogoProcedimentoSaudeIds: catIdsParaGarantir,
                      roleUserId,
                    })) || {};
                } catch (errGarantir) {
                  console.warn('[MapeamentoFullscreenOverlay] Falha ao garantir procedimentos no plano:', errGarantir);
                }
              }
            }

            const anguloCanonico = resolveAnguloCanonico(fotoAlvo, vistaAlvo);

            const listaProcedimentosEnriquecida = procsAlvo.map((proc) => {
              const catId = String(proc.catalogoProcedimentoSaudeId || proc.catalogoId || proc.id || '').trim();
              const resolvedPiId =
                destino === 'plano'
                  ? (proc.planejamentoItemId || itensCriadosPorCatalogo[catId] || null)
                  : null;
              return {
                ...proc,
                catalogoProcedimentoSaudeId: isRealUuid(catId) ? catId : proc.catalogoProcedimentoSaudeId,
                planejamentoItemId: isRealUuid(resolvedPiId) ? resolvedPiId : null,
              };
            });
            if (atualizarProcsLocais && epochAtStart === sessionEpochRef.current && activeIndexRef.current === idxAlvo) {
              setProcedimentosLocais(listaProcedimentosEnriquecida);
            }

            const procedimentosPayload = listaProcedimentosEnriquecida
              .filter((proc) => {
                const cid = String(proc.catalogoProcedimentoSaudeId || proc.catalogoId || proc.id || '').trim();
                const temPonto = (cid && catIdsNosPontos.has(cid)) || (catIdsNosPontos.size === 0 && pontosAlvo.length > 0 && listaProcedimentosEnriquecida.length === 1);
                return temPonto && (isRealUuid(proc.catalogoProcedimentoSaudeId || proc.id) || isRealUuid(proc.planejamentoItemId));
              })
              .map((proc, idx) => ({
                catalogoProcedimentoSaudeId: isRealUuid(proc.catalogoProcedimentoSaudeId || proc.id)
                  ? proc.catalogoProcedimentoSaudeId || proc.id
                  : null,
                catalogoNome: proc.nome,
                ordem: idx + 1,
                corHex: proc.corHex || corParaProcedimento(proc.id),
                planejamentoItemId: isRealUuid(proc.planejamentoItemId) ? proc.planejamentoItemId : null,
              }));

            const clampCoord = (n) => Math.max(0, Math.min(100, Number(Number(n ?? 0).toFixed(4))));

            const marcacoesPayload = pontosAlvo.map((pt) => {
              const ptCatId = isRealUuid(pt.catalogoProcedimentoSaudeId)
                ? pt.catalogoProcedimentoSaudeId
                : isRealUuid(pt.catalogoId)
                  ? pt.catalogoId
                  : null;

              let procIndex = procedimentosPayload.findIndex(
                (proc) =>
                  (ptCatId && (proc.catalogoProcedimentoSaudeId === ptCatId || proc.id === ptCatId)) ||
                  (pt.planejamentoItemId && proc.planejamentoItemId === pt.planejamentoItemId),
              );
              if (procIndex < 0 && procedimentosPayload.length === 1) {
                procIndex = 0;
              }

              return {
                anguloFotoCodigo: anguloCanonico,
                tipoGeometria: pt.tipoGeometria || (pt.vertices?.length > 1 ? 'traco' : 'ponto'),
                quantidade: normalizarDose(pt.quantidade),
                tamanho: pt.tamanho != null ? Number(pt.tamanho) : 1,
                procedimentoIndex: procIndex >= 0 ? procIndex : 0,
                catalogoProcedimentoSaudeId: ptCatId,
                corHex: pt.corHex || pt.cor || (ptCatId ? corParaProcedimento(ptCatId) : COR_PADRAO_AVALIACAO),
                vertices: pt.vertices?.length
                  ? pt.vertices.map((v, i) => ({
                      ordem: i + 1,
                      posX: clampCoord(v.posX ?? v.x),
                      posY: clampCoord(v.posY ?? v.y),
                    }))
                  : [{
                      ordem: 1,
                      posX: clampCoord(pt.posX),
                      posY: clampCoord(pt.posY),
                    }],
              };
            });

            const effectivePlanItemId =
              destino === 'plano'
                ? (procedimentosPayload.find((p) => isRealUuid(p.planejamentoItemId))?.planejamentoItemId ||
                  listaProcedimentosEnriquecida.find((p) => isRealUuid(p.planejamentoItemId))?.planejamentoItemId ||
                  null)
                : null;
            const effectivePlanId = destino === 'plano' ? (planoContexto?.id || itensCriadosPorCatalogo?.planoId || null) : null;
            const resolvedTipoMapaCodigo = scope === 'procedure' ? 'procedimento' : scope === 'retorno' ? 'retorno' : 'avaliacao';

            const mapaPayload = {
              pacienteId: pacienteId || null,
              tipoMapaCodigo: resolvedTipoMapaCodigo,
              planejamentoId: effectivePlanId,
              planejamentoItemId: effectivePlanItemId,
              ...(effectivePlanItemId ? { origemTipo: 'planejamento', origemId: effectivePlanItemId } : {}),
              fotoGaleriaIdPorVista: resolvedFotoId ? { [anguloCanonico]: resolvedFotoId } : {},
              procedimentos: procedimentosPayload,
              marcacoes: marcacoesPayload,
              atendimentoId: isRealUuid(atendimentoId) ? atendimentoId : null,
            };

            let savedMapa = null;
            if (pontosAlvo.length > 0) {
              try {
                // Defesa em profundidade: se destino='plano' em foto sem mapaId, pré-cria mapa próprio avulso antes de vincular ao plano
                const fotoJaTemMapa = Boolean(fotoAlvo?.mapaId || fotoAlvo?.mapaOverlay?.mapaId);
                if (isEvaluationMultiFoto && destino === 'plano' && effectivePlanItemId && resolvedFotoId && !fotoJaTemMapa) {
                  await mapasApi.salvar({
                    ...mapaPayload,
                    planejamentoId: null,
                    planejamentoItemId: null,
                    origemTipo: undefined,
                    origemId: undefined,
                    procedimentos: procedimentosPayload.map((p) => ({ ...p, planejamentoItemId: null })),
                  });
                }
                savedMapa = await mapasApi.salvar(mapaPayload);
              } catch (errSalvar) {
                console.warn('[MapeamentoFullscreenOverlay] Erro ao salvar mapa:', errSalvar);
                indicesFalhos.add(idxAlvo);
                return;
              }
            } else if (resolvedFotoId && typeof mapasApi.limparPorFotoGaleria === 'function') {
              try {
                await mapasApi.limparPorFotoGaleria(resolvedFotoId, {
                  tipoMapaCodigo: resolvedTipoMapaCodigo,
                  atendimentoId: isRealUuid(atendimentoId) ? atendimentoId : null,
                });
                savedMapa = null;
              } catch (errLimpar) {
                console.warn('[MapeamentoFullscreenOverlay] Erro ao limpar mapa da foto:', errLimpar);
                indicesFalhos.add(idxAlvo);
                return;
              }
            }

            if (epochAtStart !== sessionEpochRef.current) return;

            const cleanBlob = fotoAlvo?.cleanBlob || fotoAlvo?.blob || null;
            const cleanUrl = fotoAlvo?.cleanUrl || fotoAlvo?.url || urlFallback;
            const saveCallback = onSalvarFotoAnotada || onAnnotatedCaptureSaved;
            if (typeof saveCallback === 'function') {
              saveCallback({
                index: idxAlvo,
                newUrl: cleanUrl,
                blob: cleanBlob,
                cleanBlob,
                cleanUrl,
                anguloFotoCodigo: anguloCanonico,
                procedimentosMapeados: pontosAlvo.length > 0 ? listaProcedimentosEnriquecida : [],
                pontos: pontosAlvo,
                isAnnotated: pontosAlvo.length > 0,
                mapaId: pontosAlvo.length > 0 ? (savedMapa?.id || null) : null,
                planejamentoId: effectivePlanId,
                planejamentoItemId: effectivePlanItemId,
                destinoAvaliacao: destino,
                isAvulso: destino === 'avulso',
                fotoId: resolvedFotoId,
                mapaOverlay: pontosAlvo.length > 0 ? {
                  mapaId: savedMapa?.id || null,
                  anguloFotoCodigo: anguloCanonico,
                  tipoMapaCodigo: resolvedTipoMapaCodigo,
                  tipoMapaNome: resolvedTipoMapaCodigo === 'procedimento' ? 'Procedimento' : resolvedTipoMapaCodigo === 'retorno' ? 'Retorno' : 'Avaliação',
                  pontos: pontosAlvo,
                  marcacoes: pontosAlvo,
                  procedimentos: listaProcedimentosEnriquecida,
                  planejamentoId: effectivePlanId,
                  planejamentoItemId: effectivePlanItemId,
                } : null,
              });
            }
          };

          if (isEvaluationMultiFoto && fecharApos && allPhotosSnapshot.length > 1) {
            for (let idx = 0; idx < allPhotosSnapshot.length; idx++) {
              if (epochAtStart !== sessionEpochRef.current) return;
              const ph = allPhotosSnapshot[idx];
              const isAtual = idx === targetIndex;
              const pts = isAtual
                ? pontosSnapshot
                : (ph?.mapaOverlay?.pontos || ph?.pontos || []);
              if (!isAtual && pts.length === 0) continue;
              const phKey = String(ph?.fotoId || ph?.id || ph?.meta?.fotoId || `idx_${idx}`);
              const vistaPh = isAtual
                ? vistaSnapshot
                : (overridesSnapshot[phKey] || resolveAnguloCanonico(ph, null));
              const procsUniao = deduplicarProcedimentosPorCatalogo(
                normalizarListaProcedimentos(
                  [
                    ...(ph?.mapaOverlay?.procedimentos || ph?.procedimentosMapeados || []),
                    ...procsSnapshot,
                    ...(procedimentosDoPlano || []),
                  ],
                  catalogoMap,
                ),
              );
              await salvarFotoUnica({
                fotoAlvo: ph,
                idxAlvo: idx,
                pontosAlvo: pts,
                vistaAlvo: vistaPh,
                urlFallback: isAtual ? displayUrlSnapshot : (ph?.cleanUrl || ph?.url || null),
                procsAlvo: procsUniao.length > 0 ? procsUniao : procsSnapshot,
                atualizarProcsLocais: isAtual,
              });
            }
          } else {
            await salvarFotoUnica({
              fotoAlvo: photoSnapshot,
              idxAlvo: targetIndex,
              pontosAlvo: pontosSnapshot,
              vistaAlvo: vistaSnapshot,
              urlFallback: displayUrlSnapshot,
              procsAlvo: procsSnapshot,
              atualizarProcsLocais: true,
            });
          }

          if (epochAtStart !== sessionEpochRef.current) return;

          const tinhaFalhaAntes = indicesComFalhaRef.current.size > 0;
          indicesTentados.forEach((i) => indicesComFalhaRef.current.delete(i));
          indicesFalhos.forEach((i) => indicesComFalhaRef.current.add(i));
          if (indicesFalhos.size > 0) {
            // Não finge que salvou: mantém as marcações na tela, não fecha e avisa.
            avisarFalhaAoSalvar({ explicito: fecharApos || typeof aoConcluir === 'function' });
            return;
          }
          if (indicesComFalhaRef.current.size === 0) {
            setFalhaAoSalvar(false);
            if (tinhaFalhaAntes && falhaAvisadaRef.current) toast?.success?.('Mapa salvo.');
            falhaAvisadaRef.current = false;
          }

          const continuaNaMesmaFoto = activeIndexRef.current === targetIndex;
          const mudouDuranteEnvio = revisaoRef.current !== revisaoSnapshot;
          if (continuaNaMesmaFoto) {
            // Só baixa o "alterado" se nada foi marcado depois do retrato enviado.
            setIsDirty({ salvouRevisao: revisaoSnapshot });
          }
          const temSaida = fecharApos || typeof aoConcluir === 'function';
          if (temSaida && mudouDuranteEnvio && continuaNaMesmaFoto) {
            // Marcação feita enquanto o envio ia: grava de novo, com ela, antes de sair.
            executarSalvarRef.current?.({ fecharApos, destino, sincronizarPlano, aoConcluir });
            return;
          }
          if (typeof aoConcluir === 'function') {
            aoConcluir();
          }
          if (fecharApos) {
            onClose?.();
          }
        } catch (err) {
          console.error('[MapeamentoFullscreenOverlay] Erro ao persistir anotações:', err);
          if (epochAtStart === sessionEpochRef.current) {
            indicesComFalhaRef.current.add(targetIndex);
            avisarFalhaAoSalvar({ explicito: fecharApos || typeof aoConcluir === 'function' });
          }
        } finally {
          pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
          if (pendingSavesRef.current === 0) {
            setIsSaving(false);
          }
        }
      };

      const nextPromise = saveQueueRef.current.catch(() => {}).then(runTask);
      saveQueueRef.current = nextPromise;
      return nextPromise;
    },
    [
      activeIndex,
      activePhoto,
      internalPontos,
      vistaAtual,
      resolvedDisplayUrl,
      listaProcedimentos,
      photos,
      anguloOverrides,
      aguardarFotosPendentes,
      obterFotoId,
      pacienteId,
      roleUserId,
      scope,
      atendimentoId,
      planoContexto,
      onSalvarFotoAnotada,
      onAnnotatedCaptureSaved,
      isEvaluationMultiFoto,
      procedimentosDoPlano,
      catalogoMap,
      onClose,
      revisao,
      avisarFalhaAoSalvar,
      toast,
    ],
  );

  useEffect(() => {
    executarSalvarRef.current = executarSalvar;
  }, [executarSalvar]);

  // Iniciação do fluxo de salvamento com guarda do Destino Clínico
  const handleIniciarSalvar = useCallback(
    (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (isControlledMode) {
        onClose?.();
        return;
      }
      if (scope !== 'evaluation') {
        executarSalvar({ fecharApos: true });
        return;
      }
      const totalPontosSessao = (photos || []).reduce((acc, ph, idx) => {
        const pts = idx === activeIndex ? internalPontos : (ph?.mapaOverlay?.pontos || ph?.pontos || []);
        return acc + (Array.isArray(pts) ? pts.length : 0);
      }, (photos && photos.length > 0) ? 0 : internalPontos.length);

      if (totalPontosSessao === 0) {
        executarSalvar({ fecharApos: true, destino: 'avulso', sincronizarPlano: false });
        return;
      }

      const planoIdsSet = new Set(
        (procedimentosDoPlano || [])
          .map((p) => String(p.catalogoProcedimentoSaudeId || p.id).trim())
          .filter(Boolean),
      );

      const procsTodasFotos = deduplicarProcedimentosPorCatalogo(
        normalizarListaProcedimentos(
          [
            ...listaProcedimentos,
            ...(photos || []).flatMap((ph) => ph?.mapaOverlay?.procedimentos || ph?.procedimentosMapeados || []),
          ],
          catalogoMap,
        ),
      );

      const procsPendentes = procsTodasFotos.filter((p) => {
        const id = String(p.catalogoProcedimentoSaudeId || p.catalogoId || p.id || '').trim();
        return id && !planoIdsSet.has(id);
      });

      const temPlano = Boolean(planoContexto?.id || procedimentosDoPlano.length > 0);

      if (procsPendentes.length > 0 || !temPlano) {
        setModalDestinoModo(temPlano ? 'novo_procedimento' : 'novo_plano');
        setModalDestinoOpen(true);
      } else {
        executarSalvar({ fecharApos: true, destino: 'plano', sincronizarPlano: true });
      }
    },
    [isControlledMode, scope, photos, activeIndex, internalPontos, procedimentosDoPlano, listaProcedimentos, catalogoMap, planoContexto?.id, executarSalvar],
  );

  // Autosave 700ms debounced — NUNCA toca no plano de tratamento em segundo plano.
  // Cada revisão é enviada uma vez; se a gravação falhou, tenta de novo sozinho a cada 5 s
  // (a rede voltando, o mapa se salva e o "Não salvo" some sem a pessoa fazer nada).
  const revisaoAutosaveRef = useRef(-1);
  useEffect(() => {
    if (isControlledMode || !isDirty) return undefined;
    const jaEnviada = revisaoAutosaveRef.current === revisao;
    if (jaEnviada && !falhaAoSalvar) return undefined;
    const timer = setTimeout(() => {
      revisaoAutosaveRef.current = revisao;
      executarSalvar({ fecharApos: false, destino: 'avulso', sincronizarPlano: false });
    }, jaEnviada ? 5000 : 700);
    return () => clearTimeout(timer);
  }, [isControlledMode, isDirty, executarSalvar, revisao, falhaAoSalvar]);

  const handleResetView = useCallback(() => {
    if (transformWrapperRef.current?.resetTransform) {
      transformWrapperRef.current.resetTransform();
    }
  }, []);

  // Toda saída da tela cheia passa por aqui: com alteração pendente salva antes; se a última gravação
  // falhou, pergunta em vez de sair calado ou prender a pessoa na tela.
  const handleFechar = useCallback(() => {
    if (isControlledMode) {
      onClose?.();
      return;
    }
    if (falhaAoSalvar) {
      setConfirmarSaidaOpen(true);
      return;
    }
    if (isDirty) {
      handleIniciarSalvar();
    } else {
      onClose?.();
    }
  }, [isControlledMode, falhaAoSalvar, isDirty, handleIniciarSalvar, onClose]);

  const handleSairSemSalvar = useCallback(() => {
    setConfirmarSaidaOpen(false);
    indicesComFalhaRef.current.clear();
    falhaAvisadaRef.current = false;
    setFalhaAoSalvar(false);
    // Descarta o que não foi gravado: ao reabrir, a tela volta a mostrar o último mapa salvo.
    prevOverlaySigRef.current = '';
    setIsDirty(false);
    onClose?.();
  }, [onClose]);

  const handleEscape = useCallback(() => {
    if (confirmarSaidaOpen) {
      setConfirmarSaidaOpen(false);
      return;
    }
    if (confirmRemoverProc) {
      setConfirmRemoverProc(null);
      return;
    }
    if (modalDestinoOpen) {
      setModalDestinoOpen(false);
      return;
    }
    if (configPopoverOpen) {
      setConfigPopoverOpen(false);
      return;
    }
    if (resumoModalOpen) {
      setResumoModalOpen(false);
      return;
    }
    handleFechar();
  }, [confirmarSaidaOpen, confirmRemoverProc, modalDestinoOpen, configPopoverOpen, resumoModalOpen, handleFechar]);

  useMapeamentoFullscreenKeyboardShortcuts({
    enabled: open,
    blocked: Boolean(confirmRemoverProc || modalDestinoOpen || confirmarSaidaOpen),
    onSetModo: setModo,
    onDesfazer: somenteVer ? undefined : handleDesfazerUltimo,
    onResetZoom: handleResetView,
    onToggleDoses: () => setMostrarValores((v) => !v),
    onEscape: handleEscape,
  });

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[140] flex min-w-0 flex-row overflow-hidden bg-slate-300 text-slate-800 select-none">
      {somenteVer ? null : (
      <MapeamentoFullscreenToolbar
        vistaAtual={vistaAtual}
        toolbarWidthPx={toolbarWidthPx}
        procedimentoArmado={activeProc}
        procedimentos={listaProcedimentos}
        procedimentosDoPlano={procedimentosDoPlano}
        focusSearchTrigger={focusSearchTrigger}
        activeProcedimentoId={activeProc?.id}
        onSelectProcedimento={handleSelectProcedimento}
        onAdicionarProcedimento={handleAdicionarProcedimento}
        onArmar={onArmar}
        onRemoverProcedimento={handleRemoverProcedimento}
        podeRemoverProcedimento={isFotoProcedimento ? (p) => p.foraDaConsulta === true : undefined}
        onMudarCorProcedimento={handleMudarCorProcedimento}
        corLivre={corLivre}
        onMudarCorLivre={setCorLivre}
        getProcedimentoStats={getProcedimentoStats}
        getProcedimentoStatsGlobal={isControlledMode ? getProcedimentoStatsGlobal : undefined}
        countPontosVista={countPontosTotal}
        onClose={handleFechar}
        configMarcacao={configMarcacao}
        setConfigMarcacao={setConfigMarcacao}
        unidadeMedida={activeUnidade}
        onClearVista={handleClearVista}
        onRemoverFotoVista={onRemoverFotoVista}
        hasFoto={Boolean(resolvedDisplayUrl)}
        hideProcedimentoPicker={hideProcedimentoPicker}
        drawerOpen={sidebarOpen}
        onCloseDrawer={() => setSidebarOpen(false)}
        modo={modo}
        setModo={setModo}
        tamanho={tamanhoGlobalPonto}
        setTamanho={setTamanhoGlobalPonto}
        mostrarValores={mostrarDosesNaFoto}
        onToggleMostrarValores={() => setMostrarValores((v) => !v)}
        onDesfazerUltimo={handleDesfazerUltimo}
        onOpenResumo={() => setResumoModalOpen(true)}
        configPopoverOpen={configPopoverOpen}
        onConfigPopoverOpenChange={setConfigPopoverOpen}
        onSaveAction={
          isControlledMode
            ? onClose
            : handleIniciarSalvar
        }
        tituloAcaoPrimaria={
          propTituloAcaoPrimaria ||
          (isControlledMode
            ? 'Concluir Mapeamento'
            : scope === 'procedure'
              ? 'Salvar Foto'
              : 'Salvar Avaliação')
        }
        isSaving={isSaving}
        scope={scope}
        execucaoBloqueadaPorTermos={execucaoBloqueadaPorTermos}
        termosValidando={termosValidando}
        titulosTermosFaltantes={titulosTermosFaltantes}
        resolucao={resolucao}
        onIrParaTermosGate={onIrParaTermosGate}
      />
      )}

      {/* ── ÁREA DA FOTO E ILHA FLUTUANTE DE FERRAMENTAS (Mesa de Luz Clínica) ── */}
      <main ref={mainContainerRef} className="relative flex min-h-0 min-w-0 flex-1 flex-col p-0 overflow-hidden bg-slate-300">
        {!isMdUp && !sidebarOpen && !somenteVer ? (
          <button
            type="button"
            aria-label="Abrir menu de ferramentas"
            title="Abrir menu"
            onClick={() => setSidebarOpen(true)}
            className="absolute left-3 top-3.5 z-[50] flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-md hover:bg-slate-50 hover:text-emerald-700 cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>
        ) : null}

        {/* Barra Superior Discreta Flutuante */}
        <div className={`absolute top-3.5 ${somenteVer ? 'left-4' : 'left-14 md:left-4'} right-4 z-40 pointer-events-none flex items-center justify-between gap-2`}>
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-white/95 px-3 py-1.5 backdrop-blur-xl border border-slate-200/90 shadow-md text-slate-800 max-w-[70%] overflow-x-auto">
            {isEvaluationMultiFoto ? (
              <select
                aria-label="Selecionar vista da foto"
                value={vistaAtual || 'frontal'}
                onChange={(e) => {
                  const novaVista = e.target.value;
                  setAnguloOverrides((prev) => ({ ...prev, [activePhotoKey]: novaVista }));
                  if (internalPontos.length > 0) setIsDirty(true);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {VISTAS_MAPEAMENTO.map((v) => (
                  <option key={v.codigo} value={v.codigo}>
                    {v.label}
                  </option>
                ))}
              </select>
            ) : isControlledMode && Array.isArray(vistasPreenchidas) && vistasPreenchidas.length > 1 && typeof onSelectVista === 'function' ? (
              <div className="flex items-center gap-1" role="tablist" aria-label="Vistas do mapa">
                {vistasPreenchidas.map((cod) => {
                  const ativa = cod === vistaAtual;
                  return (
                    <button
                      key={cod}
                      type="button"
                      role="tab"
                      aria-selected={ativa}
                      onClick={() => onSelectVista(cod)}
                      className={`rounded-lg px-2 py-0.5 text-xs font-bold transition-colors cursor-pointer ${
                        ativa
                          ? 'bg-teal-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {getVistaLabel(cod)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs font-bold text-slate-800">
                {vistaAtual ? getVistaLabel(vistaAtual) : (scope === 'procedure' ? 'Mapeamento Procedimento' : 'Avaliação Facial')}
              </span>
            )}
            {photos.length > 1 && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                Foto {activeIndex + 1} de {photos.length}
              </span>
            )}
            {activeProc?.nome && !somenteVer && (
              <span
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold border shadow-2xs"
                style={{
                  backgroundColor: `${activeCor}15`,
                  borderColor: `${activeCor}40`,
                  color: activeCor,
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: activeCor }} />
                <span className="truncate max-w-[140px]">{activeProc.nome}</span>
              </span>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {falhaAoSalvar && !isSaving && (
              <span
                role="status"
                title="A última gravação falhou. As marcações continuam na tela; toque em Salvar para tentar de novo."
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 text-red-700 text-xs font-bold border border-red-200 shadow-md"
              >
                <AlertTriangle className="h-4 w-4" />
                <span>Não salvo</span>
              </span>
            )}
            {!isControlledMode && !somenteVer && (
              <button
                type="button"
                onClick={handleIniciarSalvar}
                disabled={isSaving}
                aria-label="Salvar anotação"
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold shadow-xl shadow-teal-500/25 disabled:opacity-60 transition-all scale-100 active:scale-95 cursor-pointer"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 stroke-[2.5]" />}
                <span>{scope === 'procedure' ? 'Salvar Foto' : 'Salvar Avaliação'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFechar}
              title="Fechar tela cheia (Esc)"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-700 hover:text-slate-950 text-xs font-bold shadow-md border border-slate-300 backdrop-blur-xl transition-all scale-100 active:scale-95 cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[2.5] text-slate-600" />
              <span>Fechar</span>
            </button>
          </div>
        </div>

        {somenteVer ? (
          <div
            role="status"
            data-testid="foto-somente-ver-aviso"
            className="absolute left-1/2 top-16 z-40 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[13px] font-semibold text-amber-950 shadow-md"
          >
            <span>{avisoSomenteVer}</span>
            {termoPendente && typeof onIrParaTermosGate === 'function' ? (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onIrParaTermosGate();
                }}
                className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
              >
                Assinar termo
              </button>
            ) : null}
          </div>
        ) : null}

        {/* BOLINHA FLUTUANTE ASSISTIVETOUCH (Idêntica ao Procedimento) */}
        {somenteVer ? null : (
        <AssistiveTouchToolbar
          modo={modo}
          setModo={setModo}
          mostrarDoses={mostrarDosesNaFoto}
          setMostrarDoses={registrarDose ? setMostrarValores : undefined}
          onUndo={handleDesfazerUltimo}
          canUndo={countPontosTotal > 0}
          activeCor={activeCor}
          activeProc={activeProc}
          procedimentos={listaProcedimentos}
          onArmar={handleSelectProcedimento}
          onMudarCor={(novaCor) => {
            if (activeProc) {
              handleMudarCorProcedimento(activeProc.id, novaCor);
            } else {
              setCorLivre(novaCor);
            }
          }}
          containerRef={mainContainerRef}
        />
        )}

        {/* DEFESA 3: Canvas Nativo Consolidado com normalização de URL */}
        <FotoVistaCanvasCore
          transformWrapperRef={transformWrapperRef}
          readOnly={somenteVer}
          vistaAtual={vistaAtual}
          pacienteId={pacienteId || activePhoto?.pacienteId || null}
          foto={{
            ...activePhoto,
            displayUrl: resolvedDisplayUrl,
            url: resolvedDisplayUrl,
            fotoGaleriaId: activePhoto?.fotoId || activePhoto?.id || activePhoto?.meta?.fotoId || null,
            pacienteId: pacienteId || activePhoto?.pacienteId || null,
          }}
          procedimentoArmado={activeProc}
          pontosVista={effectivePontosVista}
          onAddPonto={handleAddPonto}
          onEditarPonto={handleEditarPonto}
          onRemovePonto={handleRemovePonto}
          onTentativaSemProcedimento={handleTentativaSemProcedimento}
          tamanhoGlobalPonto={tamanhoGlobalPonto}
          modo={modo}
          setModo={setModo}
          showToolbar={false}
          fillViewport
          className="h-full min-h-0 w-full flex-1"
          unidadeMedida={activeUnidade}
          onUnidadeMedidaChange={onUnidadeMedidaChange}
          presets={presets}
          passo={passo}
          externalModo={somenteVer ? 'mover' : modo}
          onModoChange={setModo}
          configMarcacao={configMarcacao}
          mostrarValores={mostrarDosesNaFoto}
          desenhoBloqueado={Boolean(
            activeProc?.foraDaConsulta ||
              (scope === 'procedure' && (execucaoBloqueadaPorTermos || termosValidando)),
          )}
          onDesenhoBloqueadoClick={() =>
            toast.warning(
              activeProc?.foraDaConsulta
                ? `${activeProc.nome} não está mais na consulta. Escolha outro procedimento para marcar.`
                : termosValidando
                  ? 'Aguarde a validação dos termos de consentimento.'
                  : 'Assine os termos pendentes antes de desenhar no mapa.'
            )
          }
        />

        {/* DEFESA 2: Carrossel de Miniaturas com troca protegida por flush */}
        {photos.length > 1 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-2 p-1.5 rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-xl max-w-[90vw] overflow-x-auto">
            {photos.map((ph, idx) => (
              <button
                key={ph.id || ph.fotoId || idx}
                type="button"
                onClick={() => {
                  if (idx === activeIndex) return;
                  const trocar = () => {
                    if (typeof onSelectCapturedPhoto === 'function') onSelectCapturedPhoto(idx);
                    if (typeof setEditingIndex === 'function') setEditingIndex(idx);
                  };
                  if (isDirty || falhaAoSalvar) {
                    // Só troca depois de gravar: se falhar, fica na foto e as marcações não se perdem.
                    executarSalvar({ fecharApos: false, destino: 'avulso', sincronizarPlano: false, aoConcluir: trocar });
                    return;
                  }
                  trocar();
                }}
                className={`relative h-12 w-12 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${idx === activeIndex
                    ? 'border-teal-500 scale-105 shadow-md'
                    : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                title={`Foto ${idx + 1}`}
              >
                <MapeamentoFotoThumbnail
                  photo={ph}
                  pacienteId={pacienteId}
                  alt={`Foto ${idx + 1}`}
                />
              </button>
            ))}
          </div>
        )}

        {resumoModalOpen ? (
          <div className="absolute inset-0 z-[150] flex items-center justify-center bg-black/60 p-4">
            <div className="relative w-full max-w-sm">
              <button
                type="button"
                aria-label="Fechar resumo"
                onClick={() => setResumoModalOpen(false)}
                className="absolute -right-2 -top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#64748b] shadow-md hover:text-app-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              <PontosResumoPanel
                vistaAtual={vistaAtual}
                gruposPontos={effectivePontosVista}
                gruposSessao={gruposSessao}
                unidadeMedida={activeUnidade}
                isModal={true}
              />
            </div>
          </div>
        ) : null}

        {/* Modal de Escolha do Destino da Avaliação (Plano vs Avulso) */}
        {modalDestinoOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-100 flex flex-col scale-100 transition-all">
              <div className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
                  {modalDestinoModo === 'novo_plano' ? (
                    <Sparkles className="h-6 w-6 stroke-[2]" />
                  ) : (
                    <Layers className="h-6 w-6 stroke-[2]" />
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-800">
                  {modalDestinoModo === 'novo_plano'
                    ? 'Criar Plano de Tratamento?'
                    : 'Adicionar ao Plano de Tratamento?'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {modalDestinoModo === 'novo_plano'
                    ? 'Você mapeou procedimentos durante a avaliação. Deseja criar automaticamente um Plano de Tratamento para este paciente com estes itens?'
                    : 'Identificamos procedimentos na avaliação que ainda não constam no Plano Ativo. Deseja incluí-los como novos itens no plano?'}
                </p>
              </div>
              <div className="flex flex-col gap-2 bg-slate-50 p-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setModalDestinoOpen(false);
                    executarSalvar({ fecharApos: true, destino: 'plano', sincronizarPlano: true });
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white shadow-md hover:bg-teal-500 active:scale-98 transition-all cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {modalDestinoModo === 'novo_plano'
                      ? 'Sim, Criar Plano de Tratamento'
                      : 'Sim, Incluir no Plano Ativo'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalDestinoOpen(false);
                    executarSalvar({ fecharApos: true, destino: 'avulso', sincronizarPlano: false });
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 active:scale-98 transition-all cursor-pointer"
                >
                  <span>Apenas Salvar Avaliação (Avulsa)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalDestinoOpen(false)}
                  className="mt-1 text-center text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Voltar para a Foto
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Saída com gravação que falhou: nunca sai calado nem prende a pessoa na tela */}
        {confirmarSaidaOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mapa-nao-salvo-titulo"
            className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fadeIn"
          >
            <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-100 flex flex-col">
              <div className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                  <AlertTriangle className="h-6 w-6 stroke-[2]" />
                </div>
                <h3 id="mapa-nao-salvo-titulo" className="text-base font-bold text-slate-800">
                  O mapa não foi salvo
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  A gravação falhou e as últimas marcações ainda não estão guardadas. Se sair agora, elas serão perdidas.
                </p>
              </div>
              <div className="flex flex-col gap-2 bg-slate-50 p-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmarSaidaOpen(false);
                    handleIniciarSalvar();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white shadow-md hover:bg-teal-500 active:scale-98 transition-all cursor-pointer"
                >
                  <span>Tentar salvar de novo</span>
                </button>
                <button
                  type="button"
                  onClick={handleSairSemSalvar}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white py-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 active:scale-98 transition-all cursor-pointer"
                >
                  <span>Sair sem salvar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmarSaidaOpen(false)}
                  className="mt-1 text-center text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Voltar para a Foto
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmarExclusaoProcedimentoModal
          open={Boolean(confirmRemoverProc)}
          procedimentoNome={confirmRemoverProc?.proc?.nome || confirmRemoverProc?.proc?.nomeProcedimento || 'Procedimento'}
          pontosCount={confirmRemoverProc?.stats?.pontosCount || 0}
          doseTotal={confirmRemoverProc?.stats?.doseTotal || 0}
          unidadeMedida={confirmRemoverProc?.proc?.unidadeMedida || activeUnidade}
          vistasAfetadas={confirmRemoverProc?.stats?.vistasAfetadas || []}
          onCancel={() => setConfirmRemoverProc(null)}
          onConfirm={() => {
            const alvoId = confirmRemoverProc?.procId;
            setConfirmRemoverProc(null);
            if (alvoId) {
              executarRemocaoLocal(alvoId);
            }
          }}
        />
      </main>
    </div>,
    document.body
  );
}
