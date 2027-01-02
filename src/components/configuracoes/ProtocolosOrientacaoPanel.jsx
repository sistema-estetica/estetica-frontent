import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import {
  clinicaProcedimentoApi,
  getApiErrorToastMessage,
  protocolosOrientacaoApi,
} from '../../services/api.js';
import { useToast } from '../../contexts/useToast.js';
import { usePapel } from '../../hooks/usePapel.js';
import { PERMISSOES } from '../../constants/permissoes.js';
import { ConfigFormSectionsSkeleton } from '../shared/ConfigPanelSkeletons';
import { UnsavedChangesModal } from '../shared/UnsavedChangesModal';
import { ViewportDialog } from '../shared/ViewportDialog.jsx';
import { BarraSalvarConfig } from './BarraSalvarConfig.jsx';
import { useAvisoNaoSalvo } from './useAvisoNaoSalvo.js';

function normalizarCatalogoItem(item) {
  const proc = item?.procedimento || {};
  const id = String(
    item?.catalogoProcedimentoSaudeId ?? item?.id ?? proc?.id ?? '',
  ).trim();
  const nome = String(
    item?.nomeProcedimento ?? item?.procedimentoNome ?? item?.nome ?? proc?.nomeProcedimento ?? proc?.nome ?? '',
  ).trim();
  if (!id || !nome) return null;
  return { id, nome };
}

function listasIguais(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  return a.every((v, idx) => String(v).trim() === String(b[idx]).trim());
}

/**
 * Painel de Configurações → Protocolos de Orientações Pós-Procedimento.
 * - Catálogo de procedimentos da clínica à esquerda; editor numerado (ZERO checkboxes) à direita.
 * - Leitura liberada para quem acessa a tela; edição (PUT/DELETE) gated por `CLINICA_CATALOGO_EDITAR`.
 */
export function ProtocolosOrientacaoPanel({ onDirtyChange }) {
  const { success, error: toastError } = useToast();
  const { hasPerm, isDono, isAdmin } = usePapel();
  const podeEditar = Boolean(isDono || isAdmin || hasPerm?.(PERMISSOES.CLINICA_CATALOGO_EDITAR));

  const [loading, setLoading] = useState(true);
  const [catalogo, setCatalogo] = useState([]);
  const [protocolosSalvos, setProtocolosSalvos] = useState({});
  const [selecionadoId, setSelecionadoId] = useState(null);
  const [itensEditando, setItensEditando] = useState([]);
  const [novoTexto, setNovoTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [trocaPendenteId, setTrocaPendenteId] = useState(null);
  const [confirmandoLimpeza, setConfirmandoLimpeza] = useState(false);
  const salvandoRef = useRef(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const [vinculosRaw, protocolosRaw] = await Promise.all([
        clinicaProcedimentoApi.listar(),
        protocolosOrientacaoApi.listar(),
      ]);
      const listaCat = (Array.isArray(vinculosRaw) ? vinculosRaw : vinculosRaw?.content || [])
        .map(normalizarCatalogoItem)
        .filter(Boolean)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

      const mapaProto = {};
      for (const p of Array.isArray(protocolosRaw) ? protocolosRaw : []) {
        const catId = String(p?.catalogoProcedimentoSaudeId || '').trim();
        if (catId) {
          mapaProto[catId] = {
            itens: Array.isArray(p?.itens) ? p.itens.map((x) => String(x || '').trim()).filter(Boolean) : [],
            atualizadoEm: p?.atualizadoEm || null,
            atualizadoPorNome: p?.atualizadoPorNome || '',
          };
        }
      }

      setCatalogo(listaCat);
      setProtocolosSalvos(mapaProto);
      if (listaCat.length > 0) {
        const primeiroId = listaCat[0].id;
        setSelecionadoId((prev) => {
          const idFinal = prev && listaCat.some((c) => c.id === prev) ? prev : primeiroId;
          setItensEditando(mapaProto[idFinal]?.itens ? [...mapaProto[idFinal].itens] : []);
          return idFinal;
        });
      }
    } catch (e) {
      toastError(getApiErrorToastMessage(e, 'Erro ao carregar protocolos de orientações.'));
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const catalogoFiltrado = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return catalogo;
    return catalogo.filter((c) => c.nome.toLowerCase().includes(q));
  }, [catalogo, busca]);

  const procSelecionado = useMemo(
    () => catalogo.find((c) => c.id === selecionadoId) || null,
    [catalogo, selecionadoId],
  );

  const procTrocaPendente = useMemo(
    () => (trocaPendenteId ? catalogo.find((c) => c.id === trocaPendenteId) || null : null),
    [catalogo, trocaPendenteId],
  );

  const salvoAtual = selecionadoId ? protocolosSalvos[selecionadoId]?.itens || [] : [];
  const sujo = selecionadoId != null && !listasIguais(itensEditando, salvoAtual);
  const temAlteracoesNaoSalvas = podeEditar && (sujo || novoTexto.trim().length > 0);
  useAvisoNaoSalvo(temAlteracoesNaoSalvas, onDirtyChange, 'protocolos');

  const aplicarTrocaProcedimento = useCallback(
    (id) => {
      setSelecionadoId(id);
      setItensEditando(protocolosSalvos[id]?.itens ? [...protocolosSalvos[id].itens] : []);
      setNovoTexto('');
      setTrocaPendenteId(null);
    },
    [protocolosSalvos],
  );

  const handleSelecionar = (id) => {
    if (id === selecionadoId) return;
    if (temAlteracoesNaoSalvas) {
      setTrocaPendenteId(id);
      return;
    }
    aplicarTrocaProcedimento(id);
  };

  const handleAdicionar = () => {
    if (!podeEditar) return;
    const limpo = novoTexto.trim();
    if (!limpo) return;
    setItensEditando((prev) => [...prev, limpo]);
    setNovoTexto('');
  };

  const handleRemoverItem = (idx) => {
    if (!podeEditar) return;
    setItensEditando((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSalvar = async () => {
    if (!podeEditar || !selecionadoId || salvandoRef.current) return false;
    salvandoRef.current = true;
    setSalvando(true);
    try {
      const pendente = novoTexto.trim();
      const base = itensEditando.map((x) => x.trim()).filter(Boolean);
      const limpos = pendente ? [...base, pendente] : base;
      const salvo = await protocolosOrientacaoApi.salvar(selecionadoId, limpos);
      const itensResp = Array.isArray(salvo?.itens) ? salvo.itens : limpos;
      setProtocolosSalvos((prev) => ({
        ...prev,
        [selecionadoId]: {
          itens: itensResp,
          atualizadoEm: salvo?.atualizadoEm || null,
          atualizadoPorNome: salvo?.atualizadoPorNome || '',
        },
      }));
      setItensEditando([...itensResp]);
      setNovoTexto('');
      success('Protocolo oficial salvo com sucesso.');
      return true;
    } catch (e) {
      toastError(getApiErrorToastMessage(e, 'Erro ao salvar protocolo.'));
      return false;
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  };

  const handleSalvarETrocar = async () => {
    if (trocaPendenteId == null) return;
    const destinoId = trocaPendenteId;
    const ok = await handleSalvar();
    if (ok) {
      aplicarTrocaProcedimento(destinoId);
    }
  };

  const handleRemoverProtocolo = async () => {
    setConfirmandoLimpeza(false);
    if (!podeEditar || !selecionadoId || removendo) return;
    setRemovendo(true);
    try {
      await protocolosOrientacaoApi.remover(selecionadoId);
      setProtocolosSalvos((prev) => {
        const next = { ...prev };
        delete next[selecionadoId];
        return next;
      });
      setItensEditando([]);
      success('Protocolo removido deste procedimento.');
    } catch (e) {
      toastError(getApiErrorToastMessage(e, 'Erro ao remover protocolo.'));
    } finally {
      setRemovendo(false);
    }
  };

  const handleCancelar = () => {
    setItensEditando([...salvoAtual]);
    setNovoTexto('');
  };

  if (loading) {
    return <ConfigFormSectionsSkeleton sections={2} />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-[18px] font-bold text-[#0f172a]">
          <Sparkles className="h-5 w-5 text-[#00a88e]" strokeWidth={2.2} aria-hidden />
          Protocolos de Orientações Pós-Procedimento
        </h2>
        <p className="mt-1 text-[13px] text-[#64748b]">
          Defina os cuidados oficiais da clínica por procedimento. Eles são carregados automaticamente durante a consulta e no envio público.
        </p>
      </div>

      {!podeEditar ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          Você tem acesso de visualização. Apenas perfis com permissão de editar o catálogo podem alterar os protocolos oficiais.
        </div>
      ) : null}

      {catalogo.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-[13.5px] text-[#64748b]">
          Nenhum procedimento ativo vinculado à clínica. Vincule procedimentos em Configurações → Procedimentos primeiro.
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[260px_1fr]">
          {/* Coluna esquerda: catálogo */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-3">
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar procedimento..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-[13px] text-[#0f172a] placeholder:text-slate-400 focus:border-[#00a88e] focus:outline-none"
              />
            </div>
            <div className="max-h-[420px] space-y-1 overflow-y-auto pr-0.5">
              {catalogoFiltrado.map((proc) => {
                const count = protocolosSalvos[proc.id]?.itens?.length || 0;
                const ativo = proc.id === selecionadoId;
                return (
                  <button
                    key={proc.id}
                    type="button"
                    onClick={() => handleSelecionar(proc.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-colors ${
                      ativo
                        ? 'bg-teal-50 font-semibold text-teal-900 ring-1 ring-teal-200'
                        : 'text-[#334155] hover:bg-white'
                    }`}
                  >
                    <span className="truncate">{proc.nome}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        count > 0
                          ? 'bg-teal-100 text-teal-800'
                          : 'bg-slate-200/70 text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Coluna direita: editor numerado */}
          <div className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
            {procSelecionado ? (
              <>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#0f172a]">
                      {procSelecionado.nome}
                    </h3>
                    <p className="text-[12px] text-[#64748b]">
                      {itensEditando.length} {itensEditando.length === 1 ? 'tópico' : 'tópicos'} no protocolo
                      {protocolosSalvos[procSelecionado.id]?.atualizadoPorNome
                        ? ` · Atualizado por ${protocolosSalvos[procSelecionado.id].atualizadoPorNome}`
                        : ''}
                    </p>
                  </div>
                  {podeEditar && salvoAtual.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setConfirmandoLimpeza(true)}
                      disabled={removendo}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-[12px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      {removendo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Limpar protocolo
                    </button>
                  ) : null}
                </div>

                {itensEditando.length === 0 ? (
                  <p className="mb-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-[13px] text-slate-500">
                    Nenhum tópico cadastrado para este procedimento ainda.
                  </p>
                ) : (
                  <ol className="mb-4 space-y-2">
                    {itensEditando.map((texto, idx) => (
                      <li
                        key={`${idx}-${texto.slice(0, 24)}`}
                        className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-[13.5px] text-[#1e293b]"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">
                          {idx + 1}
                        </span>
                        <span className="min-w-0 flex-1 leading-snug">{texto}</span>
                        {podeEditar ? (
                          <button
                            type="button"
                            onClick={() => handleRemoverItem(idx)}
                            aria-label={`Remover tópico ${idx + 1}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={2.4} />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}

                {podeEditar ? (
                  <div className="mb-5 flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <input
                      type="text"
                      value={novoTexto}
                      onChange={(e) => setNovoTexto(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAdicionar();
                        }
                      }}
                      placeholder="Digite um cuidado pós-procedimento e pressione Enter..."
                      className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] text-[#0f172a] placeholder:text-slate-400 focus:border-[#00a88e] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                    <button
                      type="button"
                      onClick={handleAdicionar}
                      disabled={!novoTexto.trim()}
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3.5 text-[13px] font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden />
                      Adicionar
                    </button>
                  </div>
                ) : null}

                {podeEditar ? (
                  <BarraSalvarConfig
                    sujo={temAlteracoesNaoSalvas}
                    salvando={salvando}
                    podeSalvar
                    onSalvar={handleSalvar}
                    onCancelar={handleCancelar}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      )}

      {trocaPendenteId != null ? (
        <ViewportDialog
          open
          onDismiss={() => {
            if (!salvando) setTrocaPendenteId(null);
          }}
          titleId="protocolo-nao-salvo-titulo"
        >
          <div className="p-5">
            <h3
              id="protocolo-nao-salvo-titulo"
              className="text-[16px] font-bold text-[#0f172a]"
            >
              Alterações não salvas
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#475569]">
              Você fez alterações em{' '}
              <strong className="font-semibold text-[#0f172a]">
                {procSelecionado?.nome || 'este procedimento'}
              </strong>
              . O que deseja fazer antes de trocar para{' '}
              <strong className="font-semibold text-[#0f172a]">
                {procTrocaPendente?.nome || 'o outro procedimento'}
              </strong>
              ?
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={salvando}
                data-dialog-initial-focus
                onClick={() => setTrocaPendenteId(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-[#334155] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continuar editando
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={() => aplicarTrocaProcedimento(trocaPendenteId)}
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-[13px] font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Descartar alterações
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={handleSalvarETrocar}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00a88e] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#00967f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                Salvar e trocar
              </button>
            </div>
          </div>
        </ViewportDialog>
      ) : null}

      <UnsavedChangesModal
        isOpen={confirmandoLimpeza}
        title="Limpar protocolo?"
        message={`O protocolo de ${procSelecionado?.nome || 'este procedimento'} será apagado para toda a clínica. Não dá para desfazer.`}
        discardLabel="Limpar protocolo"
        continueLabel="Cancelar"
        onContinue={() => setConfirmandoLimpeza(false)}
        onDiscard={handleRemoverProtocolo}
      />
    </div>
  );
}
