import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Sparkles, X } from 'lucide-react';
import { UnsavedChangesModal } from '../shared/UnsavedChangesModal.jsx';
import { ViewportDialogLayerContext } from '../shared/viewportDialogLayerContext.js';

function clonarBlocos(blocos) {
  if (!Array.isArray(blocos) || blocos.length === 0) {
    return [{ procedimentoNome: 'Orientações Pós-Procedimento', itens: [] }];
  }
  return blocos.map((b) => ({
    procedimentoNome: String(b?.procedimentoNome || 'Orientações').trim(),
    itens: Array.isArray(b?.itens) ? b.itens.map((x) => String(x || '').trim()).filter(Boolean) : [],
  }));
}

/**
 * Modal de retificação de orientações pós-procedimento.
 * Gera nova versão imutável (`POST /api/v1/orientacoes-envios`) preservando o histórico anterior.
 *
 * Fechada, a janela não guarda nada: cada abertura começa do texto do envio que a abriu,
 * e não do que foi editado na correção anterior (de outro envio).
 */
export function OrientacaoRetificarModal({ open, ...props }) {
  if (!open) return null;
  return <OrientacaoRetificarConteudo {...props} />;
}

function OrientacaoRetificarConteudo({
  blocosIniciais,
  pacienteNome = '',
  salvando = false,
  onClose,
  onConfirmar,
}) {
  const [blocosOverride, setBlocosOverride] = useState(null);
  const [novosTextos, setNovosTextos] = useState({});
  const [confirmarSaida, setConfirmarSaida] = useState(false);

  const blocos = blocosOverride ?? clonarBlocos(blocosIniciais);

  /** Algo mudado: tópico adicionado/removido ou texto digitado ainda não adicionado. */
  const temAlteracao =
    blocosOverride != null || Object.values(novosTextos).some((t) => String(t || '').trim() !== '');

  const handleFechar = () => {
    setConfirmarSaida(false);
    setBlocosOverride(null);
    setNovosTextos({});
    onClose?.();
  };

  /** Esc, X e Cancelar: com algo mudado pergunta antes; sem mudança fecha direto. */
  const pedirFechar = () => {
    if (temAlteracao) {
      setConfirmarSaida(true);
      return;
    }
    handleFechar();
  };

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape' && !salvando) {
        // com a pergunta aberta, o Esc é dela (continua editando)
        if (confirmarSaida) return;
        e.preventDefault();
        if (temAlteracao) {
          setConfirmarSaida(true);
          return;
        }
        setBlocosOverride(null);
        setNovosTextos({});
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [salvando, onClose, temAlteracao, confirmarSaida]);

  /** O que está digitado no campo também vale, mesmo sem tocar em "Adicionar". */
  const comDigitado = blocos.map((b, idx) => {
    const texto = String(novosTextos[idx] || '').trim();
    return texto ? { ...b, itens: [...b.itens, texto] } : b;
  });
  const totalTopicos = comDigitado.reduce((acc, b) => acc + b.itens.length, 0);

  const handleAdicionar = (bIdx) => {
    const texto = String(novosTextos[bIdx] || '').trim();
    if (!texto) return;
    setBlocosOverride(
      blocos.map((b, idx) => (idx === bIdx ? { ...b, itens: [...b.itens, texto] } : b)),
    );
    setNovosTextos((prev) => ({ ...prev, [bIdx]: '' }));
  };

  const handleRemover = (bIdx, iIdx) => {
    setBlocosOverride(
      blocos.map((b, idx) =>
        idx === bIdx ? { ...b, itens: b.itens.filter((_, j) => j !== iIdx) } : b,
      ),
    );
  };

  const handleSalvar = () => {
    const payload = comDigitado
      .map((b) => ({
        procedimentoNome: b.procedimentoNome,
        itens: b.itens.map((x) => x.trim()).filter(Boolean),
      }))
      .filter((b) => b.itens.length > 0);
    if (payload.length === 0) return;
    onConfirmar?.(payload);
  };

  return (
    <div
      className="fixed inset-0 z-[365] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="orientacao-retificar-modal-title"
    >
      {/* o fundo não fecha: toque fora não pode jogar fora o que foi digitado */}
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#00a88e]">
              <Sparkles className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            </span>
            <div>
              <h3
                id="orientacao-retificar-modal-title"
                className="text-[16px] font-bold text-[#0f172a]"
              >
                Retificar orientações pós-procedimento
              </h3>
              <p className="text-[12.5px] text-[#64748b]">
                {pacienteNome ? `${pacienteNome} · ` : ''}
                Uma nova versão imutável será gerada preservando o histórico anterior.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={pedirFechar}
            disabled={salvando}
            aria-label="Fechar retificação"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {blocos.map((bloco, bIdx) => (
            <section
              key={`${bloco.procedimentoNome}-${bIdx}`}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <h4 className="mb-2.5 text-[14px] font-bold text-[#0f172a]">
                {bloco.procedimentoNome}
              </h4>

              {bloco.itens.length > 0 ? (
                <ol className="mb-3 space-y-1.5">
                  {bloco.itens.map((texto, iIdx) => (
                    <li
                      key={`${iIdx}-${texto.slice(0, 20)}`}
                      className="flex items-start gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-[13px] text-[#1e293b]"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">
                        {iIdx + 1}
                      </span>
                      <span className="min-w-0 flex-1 leading-snug">{texto}</span>
                      <button
                        type="button"
                        onClick={() => handleRemover(bIdx, iIdx)}
                        aria-label={`Remover tópico ${iIdx + 1}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mb-3 text-[12.5px] italic text-slate-500">
                  Nenhum tópico neste bloco.
                </p>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={novosTextos[bIdx] || ''}
                  onChange={(e) =>
                    setNovosTextos((prev) => ({ ...prev, [bIdx]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAdicionar(bIdx);
                    }
                  }}
                  placeholder="Adicionar novo cuidado..."
                  className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-[#0f172a] focus:border-[#00a88e] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAdicionar(bIdx)}
                  disabled={!String(novosTextos[bIdx] || '').trim()}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 text-[12.5px] font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar
                </button>
              </div>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
          <button
            type="button"
            onClick={pedirFechar}
            disabled={salvando}
            className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSalvar}
            disabled={salvando || totalTopicos === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#00a88e] px-5 text-[13px] font-semibold text-white hover:bg-[#00967f] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {salvando ? 'Gerando nova versão...' : 'Gerar nova versão'}
          </button>
        </div>
      </div>
      {/* a pergunta abre acima desta janela (z-365) */}
      <ViewportDialogLayerContext.Provider value={380}>
        <UnsavedChangesModal
          isOpen={confirmarSaida}
          title="Sair sem salvar?"
          message="As mudanças feitas nas orientações serão perdidas."
          onContinue={() => setConfirmarSaida(false)}
          onDiscard={handleFechar}
        />
      </ViewportDialogLayerContext.Provider>
    </div>
  );
}
