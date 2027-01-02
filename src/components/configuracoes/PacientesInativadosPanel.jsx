import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { pacientesApi, getApiErrorDetail } from '../../services/api';
import { maskCPF } from '../utils/formatters';
import { useToast } from '../../contexts/useToast.js';
import { usePapel } from '../../hooks/usePapel.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { ConfigCardStackSkeleton, ConfigTableRowsSkeleton } from '../shared/ConfigPanelSkeletons';
import { formatarInstante } from '../../utils/datasClinica';
import { useFusoClinica } from '../hooks/useFusoClinica';
import { ReativarPacienteModal } from '../patients/ReativarPacienteModal.jsx';

const CLASSES_REATIVAR = [
  'inline-flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-[#f8fafc]',
  'px-3 py-1.5 text-[12px] font-semibold text-[#0f766e] hover:bg-[#f0fdf9]',
  'disabled:opacity-40 disabled:cursor-not-allowed',
].join(' ');

function mapInativoRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw.pacienteId;
  if (id == null || String(id).trim() === '') return null;
  return {
    id: String(id),
    nome: String(raw.nomeCompleto ?? raw.nome ?? '').trim() || '—',
    cpfDigits: String(raw.cpf ?? '').replace(/\D/g, ''),
    dataInativacao: raw.dataInativacao ?? raw.inativadoEm ?? raw.updatedAt ?? null,
    motivo: String(raw.motivoInativacao ?? raw.motivo ?? '').trim(),
    quem: String(raw.inativadoPorNome ?? '').trim(),
  };
}

function maskCpfDigits(digits) {
  const d = String(digits || '').replace(/\D/g, '');
  if (!d) return '—';
  return maskCPF(d);
}

function formatDataPt(isoOrRaw, fuso) {
  if (!isoOrRaw) return '—';
  return formatarInstante(isoOrRaw, fuso, 'data') || String(isoOrRaw);
}

/** O nome abre a ficha (só leitura) quando quem usa a tela pode ver pacientes. */
function NomeDoPaciente({ linha, onAbrir }) {
  if (typeof onAbrir !== 'function') return linha.nome;
  return (
    <button
      type="button"
      onClick={() => onAbrir({ id: linha.id, cpf: linha.cpfDigits, nome: linha.nome })}
      className="max-w-full truncate text-left font-semibold hover:text-[#00a88e] hover:underline"
    >
      {linha.nome}
    </button>
  );
}

/**
 * @param {{ onPacientesCatalogRefresh?: () => void }} props
 */
export function PacientesInativadosPanel({ onPacientesCatalogRefresh, onAbrirPaciente }) {
  const toast = useToast();
  const { fuso } = useFusoClinica();
  const papel = usePapel();
  const isDesktop = useMediaQuery('(min-width: 1280px)');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({
    first: true,
    last: true,
    totalPages: 0,
    number: 0,
  });
  const [rows, setRows] = useState([]);
  const [reativarId, setReativarId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const pageData = await pacientesApi.listInativos({ page, size: 20 });
      const mapped = (pageData.content || []).map(mapInativoRow).filter(Boolean);
      setRows(mapped);
      setMeta({
        first: Boolean(pageData.first),
        last: Boolean(pageData.last),
        totalPages: typeof pageData.totalPages === 'number' ? pageData.totalPages : 0,
        number: typeof pageData.number === 'number' ? pageData.number : 0,
      });
    } catch (e) {
      setRows([]);
      toast.error(getApiErrorDetail(e) || 'Não foi possível carregar pacientes inativados.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPagesUi = Math.max(meta.totalPages, 1);
  const pageLabelNum = meta.number + 1;

  const abrirReativar = (id) => {
    setReativarId(id);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-bold text-[#0f172a]">Pacientes inativados</h3>
        <p className="mt-1 text-sm font-medium text-[#64748b]">
          Histórico preservado. Reative quando o paciente voltar a ser atendido.
        </p>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
        {isDesktop ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-[11px] font-bold uppercase tracking-wide text-[#64748b]">
                <tr>
                  <th className="px-4 py-3">Nome</th>
                  <th className="px-4 py-3">CPF</th>
                  <th className="px-4 py-3">Inativação</th>
                  <th className="px-4 py-3">Motivo</th>
                  <th className="px-4 py-3">Quem inativou</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {loading ? (
                  <ConfigTableRowsSkeleton rows={6} colSpan={6} />
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[13px] font-medium text-[#64748b]">
                      Nenhum paciente inativado.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="bg-white">
                      <td className="max-w-[200px] truncate px-4 py-3 font-semibold text-[#0f172a]" title={r.nome}>
                        <NomeDoPaciente linha={r} onAbrir={onAbrirPaciente} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-[#475569]">
                        {maskCpfDigits(r.cpfDigits)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#475569]">{formatDataPt(r.dataInativacao, fuso)}</td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-[#64748b]" title={r.motivo || undefined}>
                        {r.motivo || '—'}
                      </td>
                      <td className="max-w-[160px] truncate px-4 py-3 text-[#64748b]" title={r.quem || undefined}>
                        {r.quem || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={!papel.canReativarPacientes}
                          onClick={() => abrirReativar(r.id)}
                          className={CLASSES_REATIVAR}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                          Reativar
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : loading ? (
          <div className="p-4">
            <ConfigCardStackSkeleton count={4} className="h-28" />
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px] font-medium text-[#64748b]">
            Nenhum paciente inativado.
          </div>
        ) : (
          <div className="divide-y divide-[#f1f5f9]">
            {rows.map((r) => (
              <div key={r.id} className="space-y-3 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-[#0f172a]" title={r.nome}>
                      <NomeDoPaciente linha={r} onAbrir={onAbrirPaciente} />
                    </p>
                    <p className="mt-0.5 font-mono text-[12px] text-[#475569]">
                      CPF: {maskCpfDigits(r.cpfDigits)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!papel.canReativarPacientes}
                    onClick={() => abrirReativar(r.id)}
                    className={CLASSES_REATIVAR}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Reativar
                  </button>
                </div>
                <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#64748b]">
                      Inativação
                    </dt>
                    <dd className="mt-0.5 text-[#475569]">{formatDataPt(r.dataInativacao, fuso)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#64748b]">
                      Quem inativou
                    </dt>
                    <dd className="mt-0.5 break-words text-[#64748b]">{r.quem || '—'}</dd>
                  </div>
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#64748b]">
                      Motivo
                    </dt>
                    <dd className="mt-0.5 break-words text-[#64748b]">{r.motivo || '—'}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] px-3 py-2.5 sm:px-4">
          <button
            type="button"
            disabled={meta.first || loading}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#475569] transition-colors hover:bg-[#f8fafc] disabled:opacity-40"
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden />
          </button>
          <p className="text-[13px] font-semibold text-[#64748b]">
            Página {pageLabelNum} de {totalPagesUi}
          </p>
          <button
            type="button"
            disabled={meta.last || loading}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#475569] transition-colors hover:bg-[#f8fafc] disabled:opacity-40"
            aria-label="Próxima página"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>

      {reativarId ? (
        <ReativarPacienteModal
          pacienteId={reativarId}
          onClose={() => setReativarId(null)}
          onReativado={() => {
            onPacientesCatalogRefresh?.();
            return load();
          }}
        />
      ) : null}
    </div>
  );
}
