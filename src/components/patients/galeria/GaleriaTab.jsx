import React, { useMemo, useState } from 'react';
import { Columns2, Images, SlidersHorizontal, X } from 'lucide-react';
import { formatarDataCalendario } from '../../../utils/datasClinica.js';
import { FotoGaleria } from './FotoGaleria.jsx';
import {
  FILTROS_GALERIA_INICIAIS,
  MOMENTOS_GALERIA,
  PERIODOS_GALERIA,
  ROTULO_MOMENTO,
  agruparPorDia,
  opcoesDosFiltros,
  ordenarParaComparar,
  paresSugeridos,
  passaNosFiltros,
  prepararFotos,
} from './galeriaAba.js';
import { GaleriaVisor } from './GaleriaVisor.jsx';
import { GaleriaComparar } from './GaleriaComparar.jsx';
import { GaleriaExportar } from './GaleriaExportar.jsx';

const BTN_MOMENTO =
  'inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-[12px] font-bold transition-colors toque:min-h-[44px]';

/**
 * Aba Galeria do perfil do paciente: todas as fotos, por dia, com filtros, comparação e download com marca d'água.
 * @param {{ pacienteId: string, nomePaciente: string, itens: object[], fuso: string, hojeIso: string,
 *   carregando?: boolean, clinica: { nome: string, logoUrl?: string } }} props
 */
export function GaleriaTab({ pacienteId, nomePaciente, itens, fuso, hojeIso, carregando = false, clinica }) {
  const [filtros, setFiltros] = useState(FILTROS_GALERIA_INICIAIS);
  const [painelFiltros, setPainelFiltros] = useState(false);
  const [selecionando, setSelecionando] = useState(false);
  const [selecao, setSelecao] = useState([]);
  const [visor, setVisor] = useState(null); // id da foto aberta
  const [comparar, setComparar] = useState(null); // [fotoA, fotoB]
  const [exportar, setExportar] = useState(null); // { fotos, ajustes, voltarPara }

  const fotos = useMemo(() => prepararFotos(itens, fuso), [itens, fuso]);
  const opcoes = useMemo(() => opcoesDosFiltros(fotos), [fotos]);
  const base = useMemo(() => fotos.filter((f) => passaNosFiltros(f, filtros, hojeIso, true)), [fotos, filtros, hojeIso]);
  const lista = useMemo(() => base.filter((f) => passaNosFiltros(f, filtros, hojeIso)), [base, filtros, hojeIso]);
  const grupos = useMemo(() => agruparPorDia(lista), [lista]);
  const pares = useMemo(() => (selecionando ? [] : paresSugeridos(base)), [base, selecionando]);

  const mudar = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor }));
  const limpar = () => setFiltros(FILTROS_GALERIA_INICIAIS);
  const nFiltros =
    (filtros.procedimento !== 'todos') + (filtros.plano !== 'todos') + (filtros.periodo !== 'tudo') + (!filtros.marcacoes);
  const rotuloPlano = (id) => (id === 'sem' ? 'Sem plano' : opcoes.planos.find((p) => p.id === id)?.rotulo || 'Plano');

  const abrirComparacao = (a, b) => {
    setSelecionando(false);
    setSelecao([]);
    setVisor(null);
    setComparar(ordenarParaComparar(a, b));
  };

  const tocarFoto = (f) => {
    if (!selecionando) {
      setVisor(f.id);
      return;
    }
    const jaTem = selecao.includes(f.id);
    const nova = jaTem ? selecao.filter((x) => x !== f.id) : [...selecao, f.id];
    if (nova.length === 2) {
      abrirComparacao(fotos.find((x) => x.id === nova[0]), fotos.find((x) => x.id === nova[1]));
      return;
    }
    setSelecao(nova);
  };

  if (carregando && !fotos.length) {
    return (
      <div className="animate-pulse space-y-3" aria-busy="true">
        <div className="h-9 w-2/3 rounded-lg bg-slate-100" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-square rounded-xl bg-slate-100" />)}
        </div>
      </div>
    );
  }

  if (!fotos.length) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#cbd5e1] px-6 py-12 text-center">
        <Images className="h-8 w-8 text-[#94a3b8]" strokeWidth={1.75} aria-hidden />
        <p className="text-[15px] font-semibold text-[#0f172a]">Nenhuma foto ainda</p>
        <p className="max-w-sm text-[13px] text-[#64748b]">
          As fotos tiradas na consulta (avaliação, antes, mapa e depois) aparecem aqui, reunidas por data.
        </p>
      </div>
    );
  }

  const botoesMomento = [
    { id: 'todas', rotulo: 'Todas', n: base.length },
    ...MOMENTOS_GALERIA.map((m) => ({ ...m, n: base.filter((f) => f.momento === m.id).length })),
  ].filter((b) => b.id === 'todas' || b.n > 0);

  const fotoAberta = visor ? fotos.find((f) => f.id === visor) : null;
  const sel = 'h-11 w-full rounded-xl border border-[#e2e8f0] bg-white px-3 text-[14px] font-normal normal-case tracking-normal text-[#0f172a]';
  const rotuloCampo = 'block space-y-1 text-[12px] font-bold uppercase tracking-wide text-[#94a3b8]';

  return (
    <div className="space-y-4" data-testid="galeria-aba">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="group" aria-label="Momento da foto">
          {botoesMomento.map((b) => {
            const ativo = filtros.momento === b.id;
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => mudar('momento', b.id)}
                className={`${BTN_MOMENTO} ${ativo
                  ? 'bg-[#00a88e] text-white shadow-2xs'
                  : 'border border-[#e2e8f0] bg-white text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]'}`}
              >
                <span>{b.rotulo}</span>
                <span className={`rounded-full px-1.5 text-[10px] ${ativo ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>{b.n}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-expanded={painelFiltros}
          onClick={() => setPainelFiltros((v) => !v)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold toque:min-h-[44px] ${painelFiltros || nFiltros
            ? 'border-[#00a88e] bg-[#e6f7f5] text-[#0f766e]'
            : 'border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f8fafc]'}`}
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={2.25} aria-hidden />
          Filtros
          {nFiltros > 0 && <span className="rounded-full bg-[#00a88e] px-1.5 text-[11px] text-white">{nFiltros}</span>}
        </button>
        <button
          type="button"
          onClick={() => {
            setSelecionando((v) => !v);
            setSelecao([]);
          }}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold toque:min-h-[44px] ${selecionando
            ? 'border border-[#e2e8f0] bg-white text-[#334155]'
            : 'bg-[#00a88e] text-white shadow-sm hover:bg-[#00957e]'}`}
        >
          {selecionando ? <X className="h-4 w-4" strokeWidth={2.5} aria-hidden /> : <Columns2 className="h-4 w-4" strokeWidth={2.25} aria-hidden />}
          {selecionando ? 'Cancelar' : 'Comparar'}
        </button>
      </div>

      {painelFiltros && (
        <div className="grid gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 sm:grid-cols-3">
          <label className={rotuloCampo}>
            <span>Procedimento</span>
            <select className={sel} value={filtros.procedimento} onChange={(e) => mudar('procedimento', e.target.value)}>
              <option value="todos">Todos</option>
              {opcoes.procedimentos.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className={rotuloCampo}>
            <span>Plano</span>
            <select className={sel} value={filtros.plano} onChange={(e) => mudar('plano', e.target.value)}>
              <option value="todos">Todos</option>
              {opcoes.planos.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
              {opcoes.temSemPlano && <option value="sem">Sem plano</option>}
            </select>
          </label>
          <label className={rotuloCampo}>
            <span>Período</span>
            <select className={sel} value={filtros.periodo} onChange={(e) => mudar('periodo', e.target.value)}>
              {PERIODOS_GALERIA.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
            </select>
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-[14px] font-medium text-[#334155] sm:col-span-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#00a88e]"
              checked={filtros.marcacoes}
              onChange={(e) => mudar('marcacoes', e.target.checked)}
            />
            Mostrar as marcações do mapa nas fotos
          </label>
        </div>
      )}

      {nFiltros > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            filtros.procedimento !== 'todos' && ['procedimento', filtros.procedimento],
            filtros.plano !== 'todos' && ['plano', rotuloPlano(filtros.plano)],
            filtros.periodo !== 'tudo' && ['periodo', PERIODOS_GALERIA.find((p) => p.id === filtros.periodo)?.rotulo],
            !filtros.marcacoes && ['marcacoes', 'Mapa sem marcações'],
          ]
            .filter(Boolean)
            .map(([campo, rotulo]) => (
              <button
                key={campo}
                type="button"
                onClick={() => mudar(campo, FILTROS_GALERIA_INICIAIS[campo])}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#e6f7f5] px-3 text-[12px] font-semibold text-[#0f766e] toque:min-h-[44px]"
                aria-label={`Tirar filtro ${rotulo}`}
              >
                {rotulo}
                <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
              </button>
            ))}
          <button type="button" onClick={limpar} className="min-h-[32px] px-2 text-[12px] font-semibold text-[#64748b] hover:underline toque:min-h-[44px]">
            Limpar filtros
          </button>
        </div>
      )}

      {selecionando && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-[#00a88e]/30 bg-[#e6f7f5] px-3 py-2.5 text-[13px] font-medium text-[#0f766e]">
          <Columns2 className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
          {selecao.length ? 'Agora escolha a 2ª foto.' : 'Toque em 2 fotos para comparar.'}
        </div>
      )}

      {pares.length > 0 && (
        <div>
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Comparações prontas</div>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {pares.map(({ antes, depois }) => (
              <button
                key={`${antes.id}-${depois.id}`}
                type="button"
                onClick={() => abrirComparacao(antes, depois)}
                className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl border border-[#e2e8f0] bg-white p-1.5 pr-3 text-left transition-colors hover:border-[#00a88e]/50 hover:bg-[#f8fafc]"
              >
                <span className="flex overflow-hidden rounded-lg">
                  <span className="block h-11 w-9"><FotoGaleria foto={antes} pacienteId={pacienteId} marcacoes={false} /></span>
                  <span className="block h-11 w-9 border-l-2 border-white"><FotoGaleria foto={depois} pacienteId={pacienteId} marcacoes={false} /></span>
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-[#0f172a]">{antes.nomeProcedimento}</span>
                  <span className="block text-[12px] text-[#64748b]">
                    {formatarDataCalendario(antes.dia, 'diaMes')} → {formatarDataCalendario(depois.dia, 'diaMes')}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {grupos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-[13px] text-slate-500">
          Nenhuma foto com esses filtros.{' '}
          <button type="button" onClick={limpar} className="font-semibold text-[#0f766e] underline">Limpar filtros</button>
        </div>
      ) : (
        grupos.map((g, gi) => (
          <section key={g.dia} className={`space-y-2.5 ${gi ? 'border-t border-[#f1f5f9] pt-4' : ''}`}>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h4 className="text-[14px] font-bold text-[#0f172a]">{formatarDataCalendario(g.dia)}</h4>
              <span className="min-w-0 flex-1 text-[13px] font-medium text-[#64748b]">{g.procedimentos.join(', ') || 'Fotos da consulta'}</span>
              <span className="text-[12px] font-semibold text-[#94a3b8]">
                {[g.temPlano && 'Plano', g.temSemPlano && 'Sem plano'].filter(Boolean).join(' · ')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-5">
              {g.fotos.map((f) => {
                const ordem = selecionando ? selecao.indexOf(f.id) : -1;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => tocarFoto(f)}
                    aria-label={`${ROTULO_MOMENTO[f.momento]} · ${f.nomeProcedimento || 'Foto'} · ${formatarDataCalendario(f.dia)}`}
                    className={`group relative aspect-square w-full overflow-hidden rounded-xl border bg-[#e6f7f5] text-left transition-transform hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-[#00a88e] ${ordem >= 0 ? 'border-[#00a88e] ring-2 ring-[#00a88e]' : 'border-[#00a88e]/15'}`}
                  >
                    <FotoGaleria foto={f} pacienteId={pacienteId} marcacoes={filtros.marcacoes} />
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                      {ROTULO_MOMENTO[f.momento]}
                    </span>
                    {selecionando && (
                      <span className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[13px] font-bold shadow ${ordem >= 0 ? 'bg-[#00a88e] text-white' : 'bg-black/30 text-transparent'}`}>
                        {ordem >= 0 ? ordem + 1 : ''}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}

      {fotoAberta && (
        <GaleriaVisor
          foto={fotoAberta}
          lista={lista}
          pacienteId={pacienteId}
          marcacoes={filtros.marcacoes}
          onNavegar={setVisor}
          onFechar={() => setVisor(null)}
          onComparar={(f) => {
            setVisor(null);
            setSelecionando(true);
            setSelecao([f.id]);
          }}
          onBaixar={(f) => {
            setVisor(null);
            setExportar({ fotos: [f], ajustes: [{ z: 1, x: 0, y: 0 }], voltar: () => setVisor(f.id) });
          }}
        />
      )}
      {comparar && !exportar && (
        <GaleriaComparar
          fotos={comparar}
          pacienteId={pacienteId}
          marcacoes={filtros.marcacoes}
          onFechar={() => setComparar(null)}
          onTrocar={() => {
            const [a] = comparar;
            setComparar(null);
            setSelecionando(true);
            setSelecao([a.id]);
          }}
          onExportar={(ajustes) => setExportar({ fotos: comparar, ajustes, voltar: () => {} })}
        />
      )}
      {exportar && (
        <GaleriaExportar
          fotos={exportar.fotos}
          ajustes={exportar.ajustes}
          pacienteId={pacienteId}
          nomePaciente={nomePaciente}
          clinica={clinica}
          onFechar={() => {
            const v = exportar.voltar;
            setExportar(null);
            v?.();
          }}
        />
      )}
    </div>
  );
}

export default GaleriaTab;
