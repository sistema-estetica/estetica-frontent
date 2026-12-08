import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, Check, ChevronDown, Columns2, Download, FolderKanban, Images, MapPin, X } from 'lucide-react';
import { formatarDataCalendario } from '../../../utils/datasClinica.js';
import { planejamentosApi } from '../../../services/api.js';
import { PlanoFotoLightbox } from '../../planos/PlanoFotoLightbox.jsx';
import { FotoGaleria } from './FotoGaleria.jsx';
import {
  FILTROS_GALERIA_INICIAIS,
  ORIGENS_GALERIA,
  PERIODOS_GALERIA,
  TIPOS_GALERIA,
  agruparPorDia,
  contarFiltros,
  ordenarParaComparar,
  paresSugeridos,
  passaNosFiltros,
  planosDasFotos,
  prepararFotos,
  procedimentosDasFotos,
  rotuloCurtoDaFoto,
} from './galeriaAba.js';
import { GaleriaComparar } from './GaleriaComparar.jsx';
import { GaleriaExportar } from './GaleriaExportar.jsx';

const PILULA =
  'inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors toque:min-h-[44px]';
const PILULA_OFF = 'border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f8fafc]';
const PILULA_ON = 'border-[#00a88e] bg-[#e6f7f5] text-[#0f766e]';

/** Menu curto em pílula (Plano, Período): mostra a escolha atual; fecha ao tocar fora ou com Esc. */
function MenuPilula({ id, icone, rotulo, ativo, opcoes, valor, onEscolher }) {
  const Icone = icone;
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => {
      if (!ref.current?.contains(e.target)) setAberto(false);
    };
    const esc = (e) => {
      if (e.key === 'Escape') setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className={`${PILULA} max-w-[260px] ${ativo ? PILULA_ON : PILULA_OFF}`}
      >
        <Icone className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
        <span className="truncate">{rotulo}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {aberto && (
        <div role="listbox" aria-labelledby={id} className="absolute left-0 z-30 mt-1.5 max-h-[60vh] min-w-[240px] max-w-[min(340px,90vw)] overflow-y-auto rounded-2xl border border-[#e2e8f0] bg-white p-1.5 shadow-xl">
          {opcoes.map((o) => (
            <button
              key={o.id}
              type="button"
              role="option"
              aria-selected={valor === o.id}
              onClick={() => {
                onEscolher(o.id);
                setAberto(false);
              }}
              className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-[14px] ${valor === o.id ? 'bg-[#e6f7f5] font-semibold text-[#0f766e]' : 'text-[#0f172a] hover:bg-[#f8fafc]'}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.rotulo}</span>
                {o.sub && <span className="block truncate text-[12px] font-normal text-[#64748b]">{o.sub}</span>}
              </span>
              {o.n != null && <span className="text-[12px] text-[#94a3b8]">{o.n}</span>}
              {valor === o.id && <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Pontos = ({ cores }) => (
  <span className="inline-flex -space-x-0.5" aria-hidden>
    {cores.map((c, i) => <span key={i} className="h-2.5 w-2.5 rounded-full ring-1 ring-white" style={{ backgroundColor: c || '#00a88e' }} />)}
  </span>
);

/**
 * Aba Galeria do perfil do paciente: todas as fotos, por dia, com filtros sempre à vista, o visualizador de mapa
 * que o sistema já usa (PlanoFotoLightbox), comparação e download com a marca d'água fixa (clínica + Esteli).
 * @param {{ pacienteId: string, nomePaciente: string, itens: object[], fuso: string, hojeIso: string,
 *   carregando?: boolean, clinica: { nome: string, logoUrl?: string }, planos?: object[] }} props
 */
export function GaleriaTab({ pacienteId, nomePaciente, itens, fuso, hojeIso, carregando = false, clinica, planos: planosProp }) {
  const [filtros, setFiltros] = useState(FILTROS_GALERIA_INICIAIS);
  const [selecionando, setSelecionando] = useState(false);
  const [selecao, setSelecao] = useState([]);
  const [visor, setVisor] = useState(null); // foto aberta no visualizador de mapa
  const [comparar, setComparar] = useState(null); // [fotoA, fotoB]
  const [exportar, setExportar] = useState(null); // { fotos, ajustes, voltar }
  const [planosApi, setPlanosApi] = useState([]);

  useEffect(() => {
    if (planosProp || !pacienteId) return undefined;
    let vivo = true;
    Promise.resolve()
      .then(() => planejamentosApi.listarPorPaciente(pacienteId))
      .then((r) => {
        if (vivo && Array.isArray(r)) setPlanosApi(r);
      })
      .catch(() => {
        /* sem a lista, o plano aparece pela data da primeira foto */
      });
    return () => {
      vivo = false;
    };
  }, [pacienteId, planosProp]);

  const fotos = useMemo(() => prepararFotos(itens, fuso), [itens, fuso]);
  const planos = useMemo(() => planosDasFotos(fotos, planosProp || planosApi, fuso), [fotos, planosProp, planosApi, fuso]);
  const lista = useMemo(() => fotos.filter((f) => passaNosFiltros(f, filtros, hojeIso)), [fotos, filtros, hojeIso]);
  const grupos = useMemo(() => agruparPorDia(lista), [lista]);
  const pares = useMemo(
    () => (selecionando ? [] : paresSugeridos(fotos.filter((f) => passaNosFiltros(f, filtros, hojeIso, 'tipo')))),
    [fotos, filtros, hojeIso, selecionando],
  );

  const contar = (ignorar, cond) => fotos.filter((f) => passaNosFiltros(f, filtros, hojeIso, ignorar) && cond(f)).length;
  const mudar = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor }));
  const alternarProcedimento = (nome) =>
    setFiltros((f) => ({
      ...f,
      procedimentos: f.procedimentos.includes(nome) ? f.procedimentos.filter((n) => n !== nome) : [...f.procedimentos, nome],
    }));
  const limpar = () => setFiltros(FILTROS_GALERIA_INICIAIS);
  const nFiltros = contarFiltros(filtros);
  const planoPorId = (id) => planos.find((p) => p.id === id);
  const rotuloPlano = (id) => (id === 'sem' ? 'Sem plano' : planoPorId(id)?.rotulo || 'Plano');

  const abrirComparacao = (a, b) => {
    setSelecionando(false);
    setSelecao([]);
    setVisor(null);
    setComparar(ordenarParaComparar(a, b));
  };

  const tocarFoto = (f) => {
    if (!selecionando) {
      setVisor(f);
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

  const origens = ORIGENS_GALERIA.map((o) => ({ ...o, n: contar('origem', (f) => o.id === 'tudo' || f.origem === o.id) }))
    .filter((o) => o.id === 'tudo' || o.n > 0 || filtros.origem === o.id);
  const procs = procedimentosDasFotos(fotos.filter((f) => passaNosFiltros(f, filtros, hojeIso, 'procedimentos')));
  filtros.procedimentos.forEach((n) => {
    if (!procs.some((p) => p.nome === n)) procs.push({ nome: n, cor: '#94a3b8' });
  });
  const tipos = TIPOS_GALERIA.map((t) => ({ ...t, n: contar('tipo', (f) => f.momento === t.id) })).filter((t) => t.n > 0 || filtros.tipo === t.id);
  const temSemPlano = fotos.some((f) => !f.planejamentoId);
  const opcoesPlano = [
    { id: 'todos', rotulo: 'Todos os planos' },
    ...planos.map((p) => ({ id: p.id, rotulo: p.rotulo, sub: p.situacao, n: contar('plano', (f) => f.planejamentoId === p.id) })),
    ...(temSemPlano ? [{ id: 'sem', rotulo: 'Sem plano', sub: 'avaliação ou procedimento fora de plano', n: contar('plano', (f) => !f.planejamentoId) }] : []),
  ];
  const fotosParaTrocar = lista.length >= 2 ? lista : fotos;

  const acoesDoVisor = (f) => (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => {
          setVisor(null);
          setSelecionando(true);
          setSelecao([f.id]);
        }}
        className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs hover:bg-slate-100"
        title="Comparar com outra foto"
      >
        <Columns2 className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden sm:inline">Comparar</span>
      </button>
      <button
        type="button"
        onClick={() => {
          const atual = fotos.find((x) => x.id === String(f.id)) || f;
          setVisor(null);
          setExportar({ fotos: [atual], ajustes: [{ z: 1, x: 0, y: 0 }], voltar: () => setVisor(atual) });
        }}
        className="flex items-center gap-1.5 rounded-lg border border-[#00a88e] bg-[#00a88e] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-[#00957e]"
        title="Baixar com marca d'água"
      >
        <Download className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden sm:inline">Baixar</span>
      </button>
    </span>
  );

  return (
    <div className="space-y-4" data-testid="galeria-aba">
      <div className="space-y-2.5 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex max-w-full overflow-x-auto rounded-full bg-white p-1 shadow-2xs ring-1 ring-[#e2e8f0]" role="group" aria-label="Origem da foto">
            {origens.map((o) => {
              const ativo = filtros.origem === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => mudar('origem', o.id)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors toque:min-h-[44px] ${ativo ? 'bg-[#00a88e] text-white' : 'text-[#475569] hover:text-[#0f172a]'}`}
                >
                  {o.rotulo}
                  <span className={`text-[11px] ${ativo ? 'text-white/80' : 'text-[#94a3b8]'}`}>{o.n}</span>
                </button>
              );
            })}
          </div>
          <MenuPilula
            id="galeria-plano"
            icone={FolderKanban}
            rotulo={filtros.plano === 'todos' ? 'Todos os planos' : rotuloPlano(filtros.plano)}
            ativo={filtros.plano !== 'todos'}
            opcoes={opcoesPlano}
            valor={filtros.plano}
            onEscolher={(v) => mudar('plano', v)}
          />
          <MenuPilula
            id="galeria-periodo"
            icone={CalendarRange}
            rotulo={PERIODOS_GALERIA.find((p) => p.id === filtros.periodo)?.rotulo}
            ativo={filtros.periodo !== 'tudo'}
            opcoes={PERIODOS_GALERIA}
            valor={filtros.periodo}
            onEscolher={(v) => mudar('periodo', v)}
          />
          <span className="hidden flex-1 sm:block" />
          <button
            type="button"
            onClick={() => {
              setSelecionando((v) => !v);
              setSelecao([]);
            }}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold toque:min-h-[44px] ${selecionando
              ? 'border border-[#e2e8f0] bg-white text-[#334155]'
              : 'bg-[#00a88e] text-white shadow-sm hover:bg-[#00957e]'}`}
          >
            {selecionando ? <X className="h-4 w-4" strokeWidth={2.5} aria-hidden /> : <Columns2 className="h-4 w-4" strokeWidth={2.25} aria-hidden />}
            {selecionando ? 'Cancelar' : 'Comparar'}
          </button>
        </div>

        {procs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Procedimentos">
            {procs.map((p) => {
              const ativo = filtros.procedimentos.includes(p.nome);
              return (
                <button
                  key={p.nome}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarProcedimento(p.nome)}
                  className={`${PILULA} ${ativo ? 'border-transparent text-white' : PILULA_OFF}`}
                  style={ativo ? { backgroundColor: p.cor } : undefined}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${ativo ? 'ring-2 ring-white/70' : ''}`} style={{ backgroundColor: ativo ? '#fff' : p.cor }} aria-hidden />
                  {p.nome}
                  <span className={`text-[11px] ${ativo ? 'text-white/85' : 'text-[#94a3b8]'}`}>
                    {contar('procedimentos', (f) => f.nomesProcs.includes(p.nome))}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo da foto">
            {tipos.map((t) => {
              const ativo = filtros.tipo === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => mudar('tipo', ativo ? null : t.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-[12px] font-bold toque:min-h-[44px] ${ativo ? 'bg-[#0f172a] text-white' : 'text-[#64748b] hover:bg-white hover:text-[#0f172a]'}`}
                >
                  {t.rotulo}
                  <span className={`text-[11px] ${ativo ? 'text-white/70' : 'text-[#94a3b8]'}`}>{t.n}</span>
                </button>
              );
            })}
          </div>
          <span className="flex-1" />
          <span className="text-[12px] font-medium text-[#64748b]" aria-live="polite">
            {lista.length} {lista.length === 1 ? 'foto' : 'fotos'}
          </span>
          {nFiltros > 0 && (
            <button type="button" onClick={limpar} className="min-h-[34px] px-2 text-[12px] font-semibold text-[#0f766e] hover:underline toque:min-h-[44px]">
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {selecionando && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-[#00a88e]/30 bg-[#e6f7f5] px-3 py-2.5 text-[13px] font-medium text-[#0f766e]">
          <Columns2 className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
          {selecao.length ? 'Agora escolha a 2ª foto.' : 'Toque em 2 fotos para comparar.'}
        </div>
      )}

      {pares.length > 0 && (
        <div>
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Antes e depois prontos</div>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {pares.map(({ antes, depois, procedimento }) => (
              <button
                key={`${antes.id}-${depois.id}`}
                type="button"
                onClick={() => abrirComparacao(antes, depois)}
                className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl border border-[#e2e8f0] bg-white p-1.5 pr-3 text-left transition-colors hover:border-[#00a88e]/50 hover:bg-[#f8fafc]"
              >
                <span className="flex overflow-hidden rounded-lg">
                  <span className="block h-12 w-10"><FotoGaleria foto={antes} pacienteId={pacienteId} marcacoes={false} /></span>
                  <span className="block h-12 w-10 border-l-2 border-white"><FotoGaleria foto={depois} pacienteId={pacienteId} marcacoes={false} /></span>
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-[#0f172a]">{procedimento}</span>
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
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <h4 className="text-[14px] font-bold text-[#0f172a]">{formatarDataCalendario(g.dia)}</h4>
              {g.origens.length > 0 && <span className="text-[13px] font-medium text-[#64748b]">{g.origens.join(' · ')}</span>}
              <span className="flex basis-full flex-wrap items-center gap-1.5 sm:basis-auto">
                {g.procedimentos.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => alternarProcedimento(n)}
                    aria-pressed={filtros.procedimentos.includes(n)}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-[#f1f5f9] px-2.5 text-[12px] font-semibold text-[#334155] hover:bg-[#e2e8f0] toque:min-h-[44px]"
                  >
                    <Pontos cores={[procs.find((p) => p.nome === n)?.cor]} />
                    {n}
                  </button>
                ))}
                {g.planos.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => mudar('plano', id)}
                    className="inline-flex min-h-[28px] max-w-[220px] items-center gap-1 rounded-full border border-[#00a88e]/30 bg-[#e6f7f5] px-2.5 text-[12px] font-semibold text-[#0f766e] toque:min-h-[44px]"
                    title={rotuloPlano(id)}
                  >
                    <FolderKanban className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{rotuloPlano(id)}</span>
                  </button>
                ))}
                {g.temSemPlano && <span className="text-[12px] font-semibold text-[#94a3b8]">Sem plano</span>}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-5">
              {g.fotos.map((f) => {
                const ordem = selecionando ? selecao.indexOf(f.id) : -1;
                const nPontos = f.mapaOverlay?.marcacoes?.length || 0;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => tocarFoto(f)}
                    aria-label={`${rotuloCurtoDaFoto(f)} · ${f.nomesProcs.join(', ') || 'Foto'} · ${formatarDataCalendario(f.dia)}`}
                    className={`group relative aspect-square w-full overflow-hidden rounded-xl border bg-[#e6f7f5] text-left transition-transform hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-[#00a88e] ${ordem >= 0 ? 'border-[#00a88e] ring-2 ring-[#00a88e]' : 'border-[#00a88e]/15'}`}
                  >
                    <FotoGaleria foto={f} pacienteId={pacienteId} marcacoes={false} />
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      {rotuloCurtoDaFoto(f)}
                    </span>
                    {f.momento === 'mapa' && (
                      <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#0f172a] shadow">
                        <MapPin className="h-3 w-3 text-[#0f766e]" aria-hidden />
                        <Pontos cores={f.procs.map((p) => p.cor || procs.find((x) => x.nome === p.nome)?.cor)} />
                        {nPontos > 0 && <span>{nPontos} {nPontos === 1 ? 'ponto' : 'pontos'}</span>}
                      </span>
                    )}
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

      {visor && (
        <PlanoFotoLightbox
          foto={visor}
          fotos={lista}
          pacienteId={pacienteId}
          onClose={() => setVisor(null)}
          acoes={acoesDoVisor}
        />
      )}
      {comparar && !exportar && (
        <GaleriaComparar
          fotos={comparar}
          opcoes={fotosParaTrocar}
          rotuloPlano={rotuloPlano}
          pacienteId={pacienteId}
          onFechar={() => setComparar(null)}
          onTrocar={(i, f) => setComparar((c) => {
            const nova = [...c];
            nova[i] = f;
            return nova;
          })}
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
