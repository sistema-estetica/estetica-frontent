import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  cpfTemOnzeDigitos,
  extrairTextosOrientacoes,
  resolverBlocosOrientacoesConsulta,
  textosParaPayloadOrientacoes,
} from './orientacoesResumo.js';

/**
 * Drawer lateral para revisar/editar orientações pós-procedimento (lista direta numerada, ZERO checkboxes).
 * - Pré-visualiza o protocolo oficial sem disparar PATCH prematuro; só grava quando há edição explícita.
 * - Fecha com `Esc` e com `Concluir revisão ✓` (não encerra a consulta).
 * - Suporta modo opcional de envio manual (ex.: Retorno puro) via `modoEnvioManual` + `onEnviarManual`.
 */
export function OrientacoesPosDrawer({
  open,
  onClose,
  itensOrientacoes = [],
  procedimentosLote = [],
  protocolosPorCatalogo = {},
  setOrientacoesDoItem = () => {},
  pacienteCpf = '',
  pacienteNome = '',
  modoEnvioManual = false,
  blocosManuaisIniciais = null,
  onEnviarManual = null,
  isEnviandoManual = false,
}) {
  const [novosTextos, setNovosTextos] = useState({});
  const [blocosLocaisOverride, setBlocosLocaisOverride] = useState(null);

  const blocosManuaisBase = useMemo(() => {
    if (!modoEnvioManual) return [];
    if (Array.isArray(blocosManuaisIniciais) && blocosManuaisIniciais.length > 0) {
      return blocosManuaisIniciais.map((b, idx) => ({
        indice: idx,
        catalogoId: b.catalogoId || null,
        procedimentoNome: String(b.procedimentoNome || 'Orientações de Retorno').trim(),
        itens: extrairTextosOrientacoes(b.itens),
        protocoloOficial: extrairTextosOrientacoes(b.protocoloOficial ?? b.itens),
        customizado: false,
      }));
    }
    return [
      {
        indice: 0,
        catalogoId: null,
        procedimentoNome: 'Orientações de Retorno',
        itens: [],
        protocoloOficial: [],
        customizado: false,
      },
    ];
  }, [modoEnvioManual, blocosManuaisIniciais]);

  const handleFechar = () => {
    setBlocosLocaisOverride(null);
    setNovosTextos({});
    onClose?.();
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setBlocosLocaisOverride(null);
        setNovosTextos({});
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const blocosConsulta = useMemo(
    () =>
      resolverBlocosOrientacoesConsulta({
        itensOrientacoes,
        procedimentosLote,
        protocolosPorCatalogo,
      }),
    [itensOrientacoes, procedimentosLote, protocolosPorCatalogo],
  );

  const blocos = modoEnvioManual ? blocosLocaisOverride ?? blocosManuaisBase : blocosConsulta;
  const totalTopicos = useMemo(
    () => blocos.reduce((acc, b) => acc + b.itens.length, 0),
    [blocos],
  );
  const semCpf = !cpfTemOnzeDigitos(pacienteCpf);

  if (!open) return null;

  const atualizarBloco = (bloco, novosItens) => {
    const limpos = novosItens.map((t) => String(t || '').trim()).filter(Boolean);
    if (modoEnvioManual) {
      setBlocosLocaisOverride((prev) =>
        (prev ?? blocosManuaisBase).map((b) =>
          b.indice === bloco.indice ? { ...b, itens: limpos, customizado: true } : b,
        ),
      );
      return;
    }
    setOrientacoesDoItem(bloco.indice, textosParaPayloadOrientacoes(limpos));
  };

  const handleAdicionar = (bloco) => {
    const texto = String(novosTextos[bloco.indice] || '').trim();
    if (!texto) return;
    atualizarBloco(bloco, [...bloco.itens, texto]);
    setNovosTextos((prev) => ({ ...prev, [bloco.indice]: '' }));
  };

  const handleRemover = (bloco, itemIdx) => {
    const proximos = bloco.itens.filter((_, idx) => idx !== itemIdx);
    atualizarBloco(bloco, proximos);
  };

  const handleRestaurarPadrao = (bloco) => {
    if (!bloco.protocoloOficial.length) return;
    if (modoEnvioManual) {
      setBlocosLocaisOverride((prev) =>
        (prev ?? blocosManuaisBase).map((b) =>
          b.indice === bloco.indice
            ? { ...b, itens: [...b.protocoloOficial], customizado: false }
            : b,
        ),
      );
      return;
    }
    setOrientacoesDoItem(bloco.indice, textosParaPayloadOrientacoes(bloco.protocoloOficial));
  };

  const handleConfirmarManual = () => {
    if (typeof onEnviarManual !== 'function') return;
    const blocosPayload = blocos
      .map((b) => ({ procedimentoNome: b.procedimentoNome, itens: b.itens }))
      .filter((b) => b.itens.length > 0);
    onEnviarManual(blocosPayload);
  };

  return (
    <div
      className="fixed inset-0 z-[340] flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="orientacoes-pos-drawer-title"
      onClick={handleFechar}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#00a88e]">
                <Sparkles className="h-4 w-4" strokeWidth={2.2} aria-hidden />
              </span>
              <h3
                id="orientacoes-pos-drawer-title"
                className="truncate text-[16px] font-bold text-[#0f172a]"
              >
                Orientações Pós-Procedimento
              </h3>
            </div>
            <p className="mt-1 text-[13px] text-[#64748b]">
              {pacienteNome ? `Paciente: ${pacienteNome} · ` : ''}
              {totalTopicos} {totalTopicos === 1 ? 'tópico' : 'tópicos'} em {blocos.length}{' '}
              {blocos.length === 1 ? 'procedimento' : 'procedimentos'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleFechar}
            aria-label="Fechar orientações"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {semCpf ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
              <p>
                <strong>Paciente sem CPF cadastrado.</strong> Você pode revisar os cuidados normalmente, mas o link público com confirmação por CPF só será gerado quando o CPF estiver preenchido.
              </p>
            </div>
          ) : null}

          {blocos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-[13.5px] text-[#64748b]">
              Selecione ao menos um procedimento para revisar ou adicionar orientações pós-procedimento.
            </div>
          ) : (
            blocos.map((bloco) => {
              const valorInput = novosTextos[bloco.indice] || '';
              return (
                <section
                  key={`${bloco.itemId || bloco.catalogoId || bloco.indice}`}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-[14px] font-bold text-[#0f172a]">
                        {bloco.procedimentoNome}
                      </h4>
                      <span className="text-[12px] text-[#64748b]">
                        {bloco.customizado
                          ? 'Personalizado para esta paciente'
                          : bloco.protocoloOficial.length > 0
                            ? 'Protocolo oficial da clínica'
                            : 'Sem protocolo padrão cadastrado'}
                      </span>
                    </div>
                    {bloco.customizado && bloco.protocoloOficial.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => handleRestaurarPadrao(bloco)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
                        Restaurar padrão
                      </button>
                    ) : null}
                  </div>

                  {bloco.itens.length === 0 ? (
                    <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] italic text-slate-500">
                      Nenhum cuidado listado ainda. Adicione abaixo um cuidado pontual para esta paciente.
                    </p>
                  ) : (
                    <ol className="mb-3 space-y-2">
                      {bloco.itens.map((texto, idx) => (
                        <li
                          key={`${idx}-${texto.slice(0, 24)}`}
                          className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-[13.5px] text-[#1e293b]"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1 leading-snug">{texto}</span>
                          <button
                            type="button"
                            onClick={() => handleRemover(bloco, idx)}
                            aria-label={`Remover orientação ${idx + 1} de ${bloco.procedimentoNome}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={2.4} />
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={valorInput}
                      onChange={(e) =>
                        setNovosTextos((prev) => ({ ...prev, [bloco.indice]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAdicionar(bloco);
                        }
                      }}
                      placeholder="Adicionar cuidado pontual para esta paciente..."
                      className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] text-[#0f172a] placeholder:text-slate-400 focus:border-[#00a88e] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => handleAdicionar(bloco)}
                      disabled={!valorInput.trim()}
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 text-[13px] font-semibold text-teal-800 transition-colors hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden />
                      Adicionar
                    </button>
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4">
          {modoEnvioManual ? (
            <>
              <button
                type="button"
                onClick={handleFechar}
                disabled={isEnviandoManual}
                className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-[14px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarManual}
                disabled={isEnviandoManual || totalTopicos === 0 || semCpf}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#00a88e] px-5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-[#00967f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isEnviandoManual ? 'Gerando...' : 'Gerar orientações e enviar'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleFechar}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#00a88e] px-6 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-[#00967f]"
            >
              <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />
              Concluir revisão ✓
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
