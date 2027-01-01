import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { pacientesApi, getApiErrorDetail } from '../../services/api';
import { useToast } from '../../contexts/useToast.js';
import { NoViewport } from '../shared/NoViewport.jsx';
import { erroDeSenha } from './erroDeSenha.js';

/** Confirmação de reativar com a senha de quem está logado (Configurações e ficha do paciente). */
export function ReativarPacienteModal({ pacienteId, onClose, onReativado }) {
  const toast = useToast();
  const [senha, setSenha] = useState('');
  const [senhaErro, setSenhaErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  // ESC fecha a confirmação (fora do salvamento), como nos demais modais de Configurações.
  useEffect(() => {
    if (salvando) return undefined;
    const aoTeclar = (evento) => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [salvando, onClose]);

  const confirmar = async () => {
    setSenhaErro('');
    if (!senha.trim()) {
      setSenhaErro('Informe sua senha para confirmar.');
      return;
    }
    setSalvando(true);
    try {
      await pacientesApi.reativar(pacienteId, { senha: senha.trim() });
      toast.success('Paciente reativado.');
      onClose();
      await onReativado?.();
    } catch (e) {
      const detail = getApiErrorDetail(e);
      if (erroDeSenha(e)) setSenhaErro(detail || 'Senha incorreta.');
      else toast.error(detail || e.message || 'Não foi possível reativar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <NoViewport>
    <div
      className="fixed inset-0 z-[240] flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reativar-paciente-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !salvando) onClose();
      }}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 id="reativar-paciente-title" className="text-[17px] font-bold text-[#0f172a]">
            Reativar paciente?
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={salvando}
            className="rounded-lg border border-[#e2e8f0] p-1.5 text-[#64748b]"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748b]">
          Informe sua senha para confirmar a reativação. O paciente voltará a aparecer na listagem principal.
        </p>
        <div className="mt-4">
          <label htmlFor="reativar-senha" className="mb-1 block text-[12px] font-semibold text-[#475569]">
            Senha <span className="text-red-600">*</span>
          </label>
          <input
            id="reativar-senha"
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => {
              setSenha(e.target.value);
              if (senhaErro) setSenhaErro('');
            }}
            className={`w-full rounded-lg border px-3 py-2 text-[14px] outline-none focus:border-[#00a88e]/40 ${
              senhaErro ? 'border-red-400 bg-red-50/40' : 'border-[#e2e8f0]'
            }`}
            disabled={salvando}
          />
          {senhaErro ? (
            <p className="mt-1 text-[12px] font-medium text-red-600">{senhaErro}</p>
          ) : null}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={salvando}
            onClick={onClose}
            className="rounded-lg border border-[#e2e8f0] px-4 py-2.5 text-[14px] font-semibold text-[#64748b]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={confirmar}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#00a88e] px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-[#00967f] disabled:opacity-60"
          >
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Confirmar
          </button>
        </div>
      </div>
    </div>
    </NoViewport>
  );
}
