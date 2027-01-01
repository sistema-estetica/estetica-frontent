import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { anamneseApi, clinicaApi, dimensoesApi, getApiErrorToastMessage } from '../../services/api';
import { useToast } from '../../contexts/useToast';
import { travar, liberar } from '../../pwa/travaAtualizacao';
import {
  COMPOSE_PENDENTE_TOAST,
  ESCOLHA_INCOMPLETA_TOAST,
  NOME_VAZIO_TOAST,
  SEM_PERGUNTAS_TOAST,
  cloneSecoesFromDocumento,
  composeHasPending,
  countPerguntas,
  findEscolhaSemAlternativas,
  isNomeVazio,
  isSaveGenerationCurrent,
  needsCompartilhamentoModal,
  planPadraoSync,
  secoesToDocumentoPayload,
  shouldDestacarBeforeSave,
  usarFichaNeedsConfirm,
} from './editorDocumentoState.js';
import {
  EDITOR_ACTIONS,
  createInitialEditorState,
  editorDocumentoReducer,
} from './editorDocumentoReducer.js';
import { loadBiblioteca, moduloToAppendSecoes } from './editorDocumentoBiblioteca.js';
import { ViewportDialog } from '../shared/ViewportDialog.jsx';
import { DOC, BTN, BTN_PRIMARY } from './editorDocumentoTokens.js';
import { AnamneseCompartilhamentoModal } from './AnamneseCompartilhamentoModal.jsx';
import { AnamneseDocHead } from './AnamneseDocHead.jsx';
import { AnamneseDocSaveBar } from './AnamneseDocSaveBar.jsx';
import { AnamneseDocRail } from './AnamneseDocRail.jsx';
import { AnamneseDocPreviewOverlay } from './AnamneseDocPreviewOverlay.jsx';
import { AnamneseDocStartScreen } from './AnamneseDocStartScreen.jsx';
import { AnamneseDocUnsavedModal } from './AnamneseDocUnsavedModal.jsx';
import { SortableDocSecao } from './AnamneseDocSecao.jsx';
import { AnamneseDocAddSec } from './AnamneseDocCompose.jsx';

const RAIL_SIDE_MIN_PX = 800;

function ReplaceConfirmModal({ open, onConfirm, onCancel }) {
  return (
    <ViewportDialog open={open} onDismiss={onCancel} titleId="replace-ficha-title">
      <div className="border-b border-[#f1f5f9] bg-[#fbfefe] px-5 py-4">
        <b id="replace-ficha-title" className="block text-[13px] font-semibold text-[#0f172a]">
          Substituir ficha?
        </b>
        <span className="mt-1.5 block text-[13px] leading-relaxed text-[#64748b]">
          Isso substitui a ficha que está aberta. Continuar?
        </span>
      </div>
      <div className="flex justify-end gap-2 px-5 py-4">
        <button type="button" data-dialog-initial-focus className={BTN} onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className={BTN_PRIMARY} onClick={onConfirm}>
          Continuar
        </button>
      </div>
    </ViewportDialog>
  );
}

function findSecaoOfPergunta(secoes, clientKey) {
  return (secoes || []).find((s) => s.perguntas.some((q) => q.clientKey === clientKey));
}

export function AnamneseDocumentoEditor({
  fichaId,
  onBack,
  onFichaNomeChange,
  onSaved,
  onDirtyChange,
}) {
  const toast = useToast();
  const [state, dispatch] = useReducer(editorDocumentoReducer, undefined, createInitialEditorState);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [, setLastSavedAt] = useState(null);
  const [especialidades, setEspecialidades] = useState([]);
  const [biblioteca, setBiblioteca] = useState({ FICHAS: [], MODULOS: [], BANCO: [] });
  const [bibliotecaLoading, setBibliotecaLoading] = useState(false);
  const [bibliotecaError, setBibliotecaError] = useState(false);
  const [clinica, setClinica] = useState(null);
  const [railTab, setRailTab] = useState('fichas');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewGhost, setPreviewGhost] = useState(null);
  const [modal, setModal] = useState(null);
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  const [replaceDoc, setReplaceDoc] = useState(null);
  const [railSheetOpen, setRailSheetOpen] = useState(false);
  const [railBeside, setRailBeside] = useState(false);
  const saveGen = useRef(0);
  const pendingBack = useRef(false);
  const editorShellRef = useRef(null);
  const bibliotecaInFlightRef = useRef(false);
  const bibliotecaLoadedRef = useRef(false);
  const isMountedRef = useRef(true);
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const onFichaNomeChangeRef = useRef(onFichaNomeChange);
  onFichaNomeChangeRef.current = onFichaNomeChange;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const isEmptyDoc = (state.secoes?.length || 0) === 0;
  const previewState = previewGhost || state;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  useEffect(() => {
    onDirtyChangeRef.current?.(Boolean(state.dirty));
  }, [state.dirty]);

  useEffect(() => () => onDirtyChangeRef.current?.(false), []);

  useEffect(() => {
    if (!state.dirty) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    travar('ficha');
    window.addEventListener('beforeunload', handler);
    return () => {
      liberar('ficha');
      window.removeEventListener('beforeunload', handler);
    };
  }, [state.dirty]);

  useEffect(() => {
    if (!state.focusSecaoKey) return;
    const nodes = document.querySelectorAll('.secname');
    nodes[nodes.length - 1]?.focus();
    dispatch({ type: EDITOR_ACTIONS.SET_FOCUS, focusSecaoKey: null });
  }, [state.focusSecaoKey]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [esps, clinicaData, ficha] = await Promise.all([
          dimensoesApi.especialidades().catch(() => []),
          clinicaApi.buscar().catch(() => null),
          fichaId ? anamneseApi.getFicha(fichaId) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setEspecialidades(Array.isArray(esps) ? esps : []);
        setClinica(clinicaData);
        if (fichaId && ficha) {
          const padrao =
            Boolean(clinicaData?.anamnesePadraoId) &&
            String(clinicaData.anamnesePadraoId) === String(ficha.id);
          dispatch({ type: EDITOR_ACTIONS.LOAD, ficha, padrao });
          onFichaNomeChangeRef.current?.(ficha.nome || 'Ficha');
          setLastSavedAt(new Date());
        } else {
          dispatch({ type: EDITOR_ACTIONS.INIT_BLANK });
          onFichaNomeChangeRef.current?.('Nova ficha');
          setLastSavedAt(null);
        }
      } catch (err) {
        if (cancelled) return;
        toastRef.current?.error(err.message || 'Erro ao carregar ficha.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fichaId]);

  const ensureBibliotecaLoaded = useCallback(async () => {
    if (bibliotecaLoadedRef.current || bibliotecaInFlightRef.current) return;
    bibliotecaInFlightRef.current = true;
    setBibliotecaError(false);
    setBibliotecaLoading(true);
    try {
      const biblio = await loadBiblioteca({
        listStarters: () => anamneseApi.listStarters(),
        getStarterDocumento: (codigo) => anamneseApi.getStarterDocumento(codigo),
      });
      if (!isMountedRef.current) return;
      setBiblioteca(biblio);
      bibliotecaLoadedRef.current = true;
    } catch {
      if (isMountedRef.current) {
        setBibliotecaError(true);
      }
    } finally {
      bibliotecaInFlightRef.current = false;
      if (isMountedRef.current) {
        setBibliotecaLoading(false);
      }
    }
  }, []);

  const shouldLoadBiblioteca =
    !loading && (railBeside || railSheetOpen || (state.loaded && isEmptyDoc));

  useEffect(() => {
    if (!shouldLoadBiblioteca) return;
    ensureBibliotecaLoaded();
  }, [shouldLoadBiblioteca, ensureBibliotecaLoaded]);

  useEffect(() => {
    onFichaNomeChange?.(state.nome || (state.fichaId ? 'Ficha' : 'Nova ficha'));
  }, [state.nome, state.fichaId, onFichaNomeChange]);

  useEffect(() => {
    if (loading) return undefined;
    const el = editorShellRef.current;
    if (!el) return undefined;
    const apply = (width) => {
      const beside = width >= RAIL_SIDE_MIN_PX;
      setRailBeside(beside);
      if (beside) setRailSheetOpen(false);
    };
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (typeof w === 'number') apply(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  const syncPadraoAfterSave = useCallback(
    async (savedFichaId, padrao) => {
      const patch = planPadraoSync({
        padrao,
        fichaId: savedFichaId,
        clinicaPadraoId: clinica?.anamnesePadraoId,
      });
      if (!patch) return;
      try {
        await clinicaApi.atualizar(patch);
        const refreshed = await clinicaApi.buscar().catch(() => null);
        if (refreshed) setClinica(refreshed);
      } catch (err) {
        toast.error(getApiErrorToastMessage(err, 'Erro ao atualizar ficha padrão da clínica.'));
      }
    },
    [clinica?.anamnesePadraoId, toast]
  );

  const doSave = useCallback(
    async (opts = {}) => {
      if (!state.editavel) return null;
      const notify = (msg) => {
        if (!opts.silent) toast.error(msg);
      };
      if (isNomeVazio(state.nome)) {
        notify(NOME_VAZIO_TOAST);
        return null;
      }
      if (composeHasPending(state.compose)) {
        notify(COMPOSE_PENDENTE_TOAST);
        return null;
      }
      if (countPerguntas(state.secoes) < 1) {
        notify(SEM_PERGUNTAS_TOAST);
        return null;
      }
      const escolhaIncompleta = findEscolhaSemAlternativas(state.secoes);
      if (escolhaIncompleta) {
        notify(ESCOLHA_INCOMPLETA_TOAST);
        return null;
      }
      const gen = ++saveGen.current;
      setSaving(true);
      try {
        let id = state.fichaId;
        if (!id) {
          const shell = await anamneseApi.createFicha({
            nome: state.nome.trim(),
            especialidadeId: state.especialidadeId || null,
            itens: [],
            textoDeclaracao: state.textoDeclaracao,
          });
          id = shell.id;
          dispatch({ type: EDITOR_ACTIONS.SET_FICHA_ID, fichaId: id });
        }
        const payload = secoesToDocumentoPayload({
          nome: state.nome,
          especialidadeId: state.especialidadeId || null,
          textoDeclaracao: state.textoDeclaracao,
          secoes: state.secoes,
          allowEmpty: false,
        });
        const updated = await anamneseApi.salvarDocumento(id, payload);
        if (!isSaveGenerationCurrent(gen, saveGen.current)) return null;
        dispatch({ type: EDITOR_ACTIONS.SAVE_SUCCESS, ficha: updated });
        setLastSavedAt(new Date());
        onSaved?.(updated);
        await syncPadraoAfterSave(id, state.padrao);
        if (!opts.silent) toast.success('Ficha salva');
        return updated;
      } catch (err) {
        if (isSaveGenerationCurrent(gen, saveGen.current) && !opts.silent) {
          if (err?.status === 409) {
            toast.error(
              (err.body && typeof err.body.error === 'string' && err.body.error) ||
                'Já existe uma ficha com esse nome nesta organização'
            );
          } else {
            toast.error(getApiErrorToastMessage(err, 'Erro ao salvar documento.'));
          }
        }
        return null;
      } finally {
        if (isSaveGenerationCurrent(gen, saveGen.current)) setSaving(false);
      }
    },
    [state, toast, onSaved, syncPadraoAfterSave]
  );

  const handlePerguntaBlur = useCallback((pergunta) => {
    if (!needsCompartilhamentoModal(pergunta)) return;
    setModal({ pergunta, patch: { descricao: pergunta.descricao }, pending: true });
  }, []);

  const resolveModal = useCallback(async (action) => {
    if (!modal?.pergunta) return;
    setModal((m) => ({ ...m, loading: true }));
    try {
      if (shouldDestacarBeforeSave(action)) {
        const destacada = await anamneseApi.destacarPergunta(state.fichaId, modal.pergunta.id);
        dispatch({
          type: EDITOR_ACTIONS.UPDATE_PERGUNTA,
          clientKey: modal.pergunta.clientKey,
          patch: {
            ...modal.patch,
            id: destacada.pergunta?.id ?? destacada.perguntaId,
            outrasFichasCount: 0,
          },
        });
      } else {
        dispatch({
          type: EDITOR_ACTIONS.UPDATE_PERGUNTA,
          clientKey: modal.pergunta.clientKey,
          patch: modal.patch,
        });
      }
      setModal(null);
    } catch (err) {
      toast.error(err.message || 'Erro ao processar pergunta compartilhada.');
      setModal((m) => ({ ...m, loading: false }));
    }
  }, [modal, state.fichaId, toast]);

  const handleKeyDown = useCallback((e, focusKey, pergunta) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const secao = findSecaoOfPergunta(state.secoes, focusKey);
      if (secao) {
        dispatch({
          type: EDITOR_ACTIONS.OPEN_COMPOSE,
          secKey: secao.clientKey,
          afterKey: focusKey,
        });
      }
    } else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const secao = findSecaoOfPergunta(state.secoes, focusKey);
      const isFirst = secao?.perguntas?.[0]?.clientKey === focusKey;
      if (isFirst && !pergunta?.perguntaPaiClientKey) {
        toast.info('A primeira pergunta da seção não pode depender de outra');
        return;
      }
      dispatch({ type: EDITOR_ACTIONS.KEY_TAB, focusKey });
    } else if (e.key === 'Escape') {
      dispatch({ type: EDITOR_ACTIONS.KEY_ESC });
    }
  }, [state.secoes, toast]);

  // Sem os dados da clínica não dá para dizer se a ficha é a padrão: o botão diz isso e confere de novo.
  const padraoDesconhecido = Boolean(state.fichaId) && !clinica && !state.padrao;

  const conferirPadrao = async () => {
    const dados = await clinicaApi.buscar().catch(() => null);
    if (!isMountedRef.current) return;
    if (!dados) {
      toast.error('Não foi possível conferir a ficha padrão. Tente novamente.');
      return;
    }
    dispatch({
      type: EDITOR_ACTIONS.PADRAO_CONFERIDO,
      padrao: String(dados.anamnesePadraoId ?? '') === String(state.fichaId),
    });
    setClinica(dados);
  };

  const handleTogglePadrao = () => {
    if (padraoDesconhecido) {
      void conferirPadrao();
      return;
    }
    const next = !state.padrao;
    dispatch({ type: EDITOR_ACTIONS.SET_PADRAO, padrao: next });
    toast.success(
      next
        ? 'Passa a ser usada por padrão nos atendimentos'
        : 'Deixou de ser a ficha padrão'
    );
  };

  const applyReplace = (ficha) => {
    dispatch({ type: EDITOR_ACTIONS.REPLACE_DOCUMENTO, documento: ficha });
    const n = ficha.secoes?.length || 0;
    const m = countPerguntas(ficha.secoes);
    toast.success(`${ficha.nome} carregada: ${n} seções e ${m} perguntas. Edite o que quiser.`);
  };

  const handleUseFicha = (ficha) => {
    if (usarFichaNeedsConfirm(state.secoes)) {
      setReplaceDoc(ficha);
      return;
    }
    applyReplace(ficha);
  };

  const handleAppendModulo = (modulo) => {
    dispatch({ type: EDITOR_ACTIONS.APPEND_SECOES, secoes: moduloToAppendSecoes(modulo) });
    toast.success(`"${modulo.nome}" adicionada — ${modulo.nPerguntas} perguntas`);
  };

  const handleAddBank = (p) => {
    const lastNome = state.secoes[state.secoes.length - 1]?.nome;
    dispatch({
      type: EDITOR_ACTIONS.ADD_BANK,
      patch: {
        descricao: p.descricao,
        tipoRespostaCodigo: p.tipoRespostaCodigo || 'texto',
        prioridade: p.prioridade || 'NORMAL',
        alternativas: p.alternativas,
      },
    });
    toast.success(`Adicionada em "${lastNome || 'seção'}"`);
  };

  const handleEspiar = (ficha) => {
    setPreviewGhost({
      nome: ficha.nome,
      textoDeclaracao: ficha.textoDeclaracao,
      secoes: cloneSecoesFromDocumento(ficha.secoes),
    });
    setPreviewOpen(true);
  };

  const handleSecaoDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = state.secoes.map((s) => s.clientKey);
    const oldIndex = ids.indexOf(active.id);
    const newIndex = ids.indexOf(over.id);
    dispatch({ type: EDITOR_ACTIONS.REORDER_SECOES, secoes: arrayMove(state.secoes, oldIndex, newIndex) });
  };

  const handleMoveSecao = (index, dir) => {
    const j = index + dir;
    if (j < 0 || j >= state.secoes.length) return;
    dispatch({ type: EDITOR_ACTIONS.REORDER_SECOES, secoes: arrayMove(state.secoes, index, j) });
  };

  const closeRailSheet = () => setRailSheetOpen(false);

  const railProps = {
    railTab,
    onRailTabChange: setRailTab,
    fichas: biblioteca.FICHAS,
    modulos: biblioteca.MODULOS,
    banco: biblioteca.BANCO,
    onUseFicha: (f) => {
      handleUseFicha(f);
      closeRailSheet();
    },
    onAddModulo: (m) => {
      handleAppendModulo(m);
      closeRailSheet();
    },
    onAddBank: (p) => {
      handleAddBank(p);
      closeRailSheet();
    },
    onEspiar: handleEspiar,
  };

  const requestBack = useCallback(() => {
    if (state.dirty) {
      pendingBack.current = true;
      setUnsavedOpen(true);
      return;
    }
    onBack?.();
  }, [state.dirty, onBack]);

  const handleSaveAndLeave = async () => {
    const saved = await doSave();
    if (!saved) return;
    setUnsavedOpen(false);
    if (pendingBack.current) {
      pendingBack.current = false;
      onBack?.();
    }
  };

  const handleDiscardLeave = () => {
    setUnsavedOpen(false);
    pendingBack.current = false;
    onBack?.();
  };

  const sortableIds = useMemo(() => state.secoes.map((s) => s.clientKey), [state.secoes]);

  if (loading) {
    return (
      <div className="anamnese-sora flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
        <span className="ml-2 text-[13px] text-[#64748b]">Carregando editor...</span>
      </div>
    );
  }

  return (
    <div className="anamnese-sora">
      <AnamneseCompartilhamentoModal
        open={Boolean(modal?.pending)}
        perguntaDescricao={modal?.pergunta?.descricao}
        outrasFichasCount={modal?.pergunta?.outrasFichasCount}
        loading={modal?.loading}
        onAlterarTodas={() => resolveModal('global')}
        onUsarSoNesta={() => resolveModal('destacar')}
        onCancel={() => setModal(null)}
      />

      <AnamneseDocUnsavedModal
        open={unsavedOpen}
        saving={saving}
        onSaveAndLeave={handleSaveAndLeave}
        onDiscard={handleDiscardLeave}
        onCancel={() => {
          setUnsavedOpen(false);
          pendingBack.current = false;
        }}
      />

      <ReplaceConfirmModal
        open={Boolean(replaceDoc)}
        onCancel={() => setReplaceDoc(null)}
        onConfirm={() => {
          const doc = replaceDoc;
          setReplaceDoc(null);
          if (doc) applyReplace(doc);
        }}
      />

      <AnamneseDocPreviewOverlay
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewGhost(null);
        }}
        state={previewState}
      />

      <div
        ref={editorShellRef}
        className={`mx-auto grid min-h-0 min-w-0 w-full max-w-[1440px] items-stretch gap-5 ${
          railBeside ? 'grid-cols-[minmax(0,1fr)_300px]' : 'grid-cols-1'
        }`}
      >
        <div className={`relative min-w-0 w-full ${DOC}`}>
          <AnamneseDocHead
            state={state}
            dispatch={dispatch}
            editavel={state.editavel}
            onTogglePadrao={handleTogglePadrao}
            padraoDesconhecido={padraoDesconhecido}
            onBack={requestBack}
            especialidades={especialidades}
            onOpenBiblioteca={!railBeside ? () => setRailSheetOpen(true) : undefined}
            onPreview={
              !isEmptyDoc
                ? () => {
                    setPreviewGhost(null);
                    setPreviewOpen(true);
                  }
                : undefined
            }
          />

          <div className="body min-h-[200px] min-w-0 pb-24">
            {isEmptyDoc ? (
              <>
                <AnamneseDocStartScreen
                  fichas={biblioteca.FICHAS}
                  modulos={biblioteca.MODULOS}
                  dispatch={dispatch}
                  onUseFicha={handleUseFicha}
                  onAppendModulo={handleAppendModulo}
                  onEspiar={handleEspiar}
                  onForkChange={(tab) => {
                    setRailTab(tab);
                    setRailSheetOpen(true);
                  }}
                />
                {bibliotecaLoading ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mx-[30px] mb-4 flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-[#fbfcfd] px-3 py-2 text-[12px] text-[#64748b]"
                  >
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-600" />
                    <span>Carregando modelos prontos da biblioteca...</span>
                  </div>
                ) : bibliotecaError && biblioteca.FICHAS.length === 0 ? (
                  <div
                    role="status"
                    className="mx-[30px] mb-4 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[12px] text-amber-900"
                  >
                    <span>Não foi possível carregar os modelos da biblioteca.</span>
                    <button
                      type="button"
                      onClick={ensureBibliotecaLoaded}
                      className="shrink-0 font-semibold text-teal-700 underline hover:text-teal-800"
                    >
                      Tentar novamente
                    </button>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSecaoDragEnd}>
                  <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
                    {state.secoes.map((secao, i) => (
                      <SortableDocSecao
                        key={secao.clientKey}
                        secao={secao}
                        secaoIndex={i}
                        secoesCount={state.secoes.length}
                        editavel={state.editavel}
                        dispatch={dispatch}
                        onPerguntaBlur={handlePerguntaBlur}
                        onKeyDown={handleKeyDown}
                        compose={state.compose}
                        stickyTipo={state.stickyTipo}
                        onMoveSecao={handleMoveSecao}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
                <AnamneseDocAddSec
                  onClick={() => dispatch({ type: EDITOR_ACTIONS.ADD_SECAO })}
                  disabled={!state.editavel}
                />
              </>
            )}
          </div>

          {!isEmptyDoc ? (
            <AnamneseDocSaveBar
              dirty={state.dirty}
              saving={saving}
              editavel={state.editavel}
              onSave={() => doSave()}
              onCancel={requestBack}
            />
          ) : null}
        </div>

        {railBeside ? (
          <div className="min-w-0 w-[300px] shrink-0">
            <div className="sticky top-0 max-h-[calc(100dvh-8rem)] overflow-y-auto">
              {bibliotecaLoading && biblioteca.FICHAS.length === 0 ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="min-h-[260px] rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center gap-2 text-[12px] font-medium text-[#64748b]">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-600" />
                    <span>Carregando biblioteca...</span>
                  </div>
                  <div className="mt-4 space-y-2.5" aria-hidden="true">
                    <div className="h-16 rounded-xl bg-[#f1f5f9]" />
                    <div className="h-16 rounded-xl bg-[#f1f5f9]" />
                    <div className="h-16 rounded-xl bg-[#f1f5f9]" />
                  </div>
                </div>
              ) : bibliotecaError && biblioteca.FICHAS.length === 0 ? (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-[12px] text-amber-900 shadow-sm"
                >
                  <p>Não foi possível carregar os modelos da biblioteca.</p>
                  <button
                    type="button"
                    onClick={ensureBibliotecaLoaded}
                    className="mt-2 font-semibold text-teal-700 underline hover:text-teal-800"
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : (
                <AnamneseDocRail {...railProps} />
              )}
            </div>
          </div>
        ) : null}
      </div>

      {!railBeside && railSheetOpen ? (
        <div
          className="anamnese-sora fixed inset-0 z-[90] flex flex-col justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Biblioteca"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeRailSheet();
          }}
        >
          <div className="flex max-h-[min(85dvh,720px)] min-h-0 flex-col rounded-t-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#f1f5f9] px-4 py-3">
              <b className="text-[14px] font-semibold text-[#0f172a]">Biblioteca</b>
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#e2e8f0] text-[13px] font-semibold text-[#475569]"
                onClick={closeRailSheet}
              >
                Fechar
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {bibliotecaLoading && biblioteca.FICHAS.length === 0 ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex min-h-[180px] flex-col items-center justify-center gap-2 text-[13px] text-[#64748b]"
                >
                  <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
                  <span>Carregando biblioteca...</span>
                </div>
              ) : bibliotecaError && biblioteca.FICHAS.length === 0 ? (
                <div
                  role="status"
                  className="flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center text-[13px] text-amber-900"
                >
                  <span>Não foi possível carregar os modelos da biblioteca.</span>
                  <button
                    type="button"
                    onClick={ensureBibliotecaLoaded}
                    className="rounded-lg bg-teal-600 px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-teal-700"
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : (
                <AnamneseDocRail {...railProps} embedded />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
