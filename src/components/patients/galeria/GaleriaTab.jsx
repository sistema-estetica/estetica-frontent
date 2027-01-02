import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, Check, ChevronDown, Columns2, Download, FolderKanban, Images, Layers, MapPin, Tag, Search, Syringe, X } from 'lucide-react';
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
import { textoDaContagem } from '../../../utils/contagemDoMapa.js';

const PILULA =
  'inline-flex min-h-[40px] items-center rounded-full border font-semibold transition-colors toque:min-h-[44px]';
const PILULA_OFF = 'border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f8fafc]';
const PILULA_ON = 'border-[#00a88e] bg-[#e6f7f5] text-[#0f766e]';

/** Fecha um menu ao tocar fora dele ou com Esc. */
function useFecharFora(aberto, ref, fechar) {
  const fecharRef = useRef(fechar);
  useEffect(() => {
    fecharRef.current = fechar;
  });
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => {
      if (!ref.current?.contains(e.target)) fecharRef.current();
    };
    const esc = (e) => {
      if (e.key === 'Escape') fecharRef.current();
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto, ref]);
}

/**
 * Encaixa a lista do menu dentro da aba: se abrir para a direita estouraria a borda (e seria cortada), ela é
 * puxada para a esquerda o quanto precisar; nunca passa da borda esquerda. Vale para qualquer largura de tela.
 */
function useEncaixeNaAba(aberto, ancoraRef, menuRef, ligado = true) {
  const [estilo, setEstilo] = useState(undefined);
  useLayoutEffect(() => {
    if (!aberto || !ligado) {
      setEstilo(undefined);
      return undefined;
    }
    const medir = () => {
      const ancora = ancoraRef.current;
      const menu = menuRef.current;
      if (!ancora || !menu) return;
      const aba = (ancora.closest('[data-testid="galeria-aba"]') || document.documentElement).getBoundingClientRect();
      const a = ancora.getBoundingClientRect();
      const largura = Math.min(menu.offsetWidth, aba.width);
      let dx = 0;
      if (a.left + largura > aba.right) dx = aba.right - (a.left + largura);
      if (a.left + dx < aba.left) dx = aba.left - a.left;
      setEstilo({ left: Math.round(dx), right: 'auto', maxWidth: Math.floor(aba.width) });
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [aberto, ligado, ancoraRef, menuRef]);
  return estilo;
}

/**
 * Menu curto em pílula (Origem, Tipo, Plano, Período): mostra a escolha atual; fecha ao tocar fora ou com Esc.
 * No celular os menus ficam em duas colunas iguais; a lista se encaixa na aba (useEncaixeNaAba).
 */
function MenuPilula({ id, icone, rotulo, rotuloCurto, ativo, opcoes, valor, onEscolher, className = '', noPainel = false }) {
  const Icone = icone;
  const q = (janela, painel) => (noPainel ? painel : janela);
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  const menuRef = useRef(null);
  const encaixe = useEncaixeNaAba(aberto, ref, menuRef);
  useFecharFora(aberto, ref, () => setAberto(false));
  return (
    <div className={`relative min-w-0 ${className}`} ref={ref}>
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className={`${PILULA} ${q(
          'gap-1.5 px-3.5 text-[13px] max-w-[260px] max-sm:w-full max-sm:max-w-full max-sm:justify-between max-sm:gap-1 max-sm:px-3 max-sm:text-[12.5px]',
          'w-full max-w-full justify-between gap-1 px-2.5 text-[12px] painel-sm:w-auto painel-sm:max-w-[260px] painel-sm:justify-start painel-sm:gap-1.5 painel-sm:px-3.5 painel-sm:text-[13px]',
        )} ${ativo ? PILULA_ON : PILULA_OFF}`}
      >
        <Icone className={`h-4 w-4 shrink-0 ${q('max-sm:hidden', 'hidden painel-sm:block')}`} strokeWidth={2.25} aria-hidden />
        <span className={`truncate ${rotuloCurto ? q('max-sm:hidden', 'hidden painel-sm:inline') : ''}`}>{rotulo}</span>
        {rotuloCurto && <span className={`truncate ${q('sm:hidden', 'painel-sm:hidden')}`}>{rotuloCurto}</span>}
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {aberto && (
        <div ref={menuRef} style={encaixe} role="listbox" aria-labelledby={id} className={`absolute left-0 z-30 mt-1.5 max-h-[60vh] w-max ${q('min-w-[220px]', 'min-w-[180px]')} max-w-[min(340px,90vw)] overflow-y-auto rounded-2xl border border-[#e2e8f0] bg-white p-1.5 shadow-xl`}>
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

/**
 * Procedimentos num menu só, com marcação de vários: a barra fica do mesmo tamanho com 2 ou com 20 procedimentos.
 * Lista com cor e contagem (mais fotos primeiro); busca a partir de 7; no celular abre como folha de baixo.
 */
function MenuProcedimentos({ procs, escolhidos, onAlternar, onLimpar, noPainel = false }) {
  const q = (janela, painel) => (noPainel ? painel : janela);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const ref = useRef(null);
  const menuRef = useRef(null);
  // no celular a lista é uma folha presa embaixo; no painel lateral ou do tablet para cima é um menu que se encaixa na aba
  const menuFlutuante = typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 640px)')?.matches;
  const encaixe = useEncaixeNaAba(aberto, ref, menuRef, noPainel || menuFlutuante);
  const fechar = () => {
    setAberto(false);
    setBusca('');
  };
  useFecharFora(aberto, ref, fechar);
  const n = escolhidos.length;
  const rotulo = n === 0 ? 'Procedimentos' : n === 1 ? escolhidos[0] : `${n} procedimentos`;
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const visiveis = termo ? procs.filter((p) => p.nome.toLocaleLowerCase('pt-BR').includes(termo)) : procs;
  return (
    <div className={`relative min-w-0 ${q('max-sm:col-span-2', 'col-span-2 painel-sm:col-span-1')}`} ref={ref}>
      <button
        type="button"
        id="galeria-procedimentos"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        onClick={() => (aberto ? fechar() : setAberto(true))}
        className={`${PILULA} ${q(
          'gap-1.5 px-3.5 text-[13px] max-w-[280px] max-sm:w-full max-sm:max-w-full max-sm:justify-between max-sm:gap-1 max-sm:px-3 max-sm:text-[12.5px]',
          'w-full max-w-full justify-between gap-1 px-2.5 text-[12px] painel-sm:w-auto painel-sm:max-w-[280px] painel-sm:justify-start painel-sm:gap-1.5 painel-sm:px-3.5 painel-sm:text-[13px]',
        )} ${n ? PILULA_ON : PILULA_OFF}`}
      >
        <Syringe className={`h-4 w-4 shrink-0 ${q('max-sm:hidden', 'hidden painel-sm:block')}`} strokeWidth={2.25} aria-hidden />
        <span className="truncate">{rotulo}</span>
        {n > 1 && <span className="rounded-full bg-[#00a88e] px-1.5 text-[11px] font-bold leading-[18px] text-white">{n}</span>}
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {aberto && (
        <>
          {!noPainel && (
            <div className="fixed inset-0 z-30 bg-[#0f172a]/40 motion-safe:animate-[galeria-surge_160ms_ease-out] sm:hidden" aria-hidden onClick={fechar} />
          )}
          <div
            ref={menuRef}
            style={encaixe}
            className={`z-40 bg-white p-2 shadow-xl ${q(
              'max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-t-[20px] max-sm:px-3 max-sm:pb-[max(20px,env(safe-area-inset-bottom))] max-sm:pt-3 max-sm:motion-safe:animate-[galeria-sobe_220ms_ease-out] sm:absolute sm:left-0 sm:mt-1.5 sm:w-[320px] sm:rounded-2xl sm:border sm:border-[#e2e8f0]',
              'absolute left-0 mt-1.5 w-full rounded-2xl border border-[#e2e8f0] painel-sm:w-[320px]',
            )}`}
          >
            {!noPainel && <p className="mb-2 px-1 text-[16px] font-bold text-[#0f172a] sm:hidden">Procedimentos</p>}
            {procs.length > 6 && (
              <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e2e8f0] px-3 focus-within:border-[#00a88e]">
                <Search className="h-4 w-4 shrink-0 text-[#94a3b8]" aria-hidden />
                <input
                  type="search"
                  autoFocus
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar procedimento"
                  aria-label="Buscar procedimento"
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-[#0f172a] outline-none placeholder:text-[#94a3b8]"
                />
              </label>
            )}
            <div role="listbox" aria-multiselectable="true" aria-labelledby="galeria-procedimentos" className="mt-1 max-h-[min(300px,55vh)] overflow-y-auto">
              {visiveis.map((p) => {
                const marcado = escolhidos.includes(p.nome);
                return (
                  <button
                    key={p.nome}
                    type="button"
                    role="option"
                    aria-selected={marcado}
                    onClick={() => onAlternar(p.nome)}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[14px] text-[#0f172a] hover:bg-[#f8fafc]"
                  >
                    <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] ${marcado ? 'border-[#00a88e] bg-[#00a88e] text-white' : 'border-[#cbd5e1]'}`} aria-hidden>
                      {marcado && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.cor }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                    <span className="text-[12px] text-[#94a3b8]">{p.n}</span>
                  </button>
                );
              })}
              {!visiveis.length && <p className="px-2.5 py-3 text-[13px] text-[#64748b]">Nenhum procedimento com esse nome.</p>}
            </div>
            <div className="mt-1 flex min-h-[40px] items-center justify-between border-t border-[#f1f5f9] px-1 pt-1.5 text-[12px] text-[#64748b]">
              <span>{n ? `${n} ${n === 1 ? 'escolhido' : 'escolhidos'}` : 'Escolha um ou mais'}</span>
              <span className="flex items-center gap-1">
                {n > 0 && (
                  <button type="button" onClick={onLimpar} className="min-h-[36px] px-2 font-semibold text-[#0f766e] hover:underline toque:min-h-[44px]">
                    Limpar
                  </button>
                )}
                {!noPainel && (
                  <button type="button" onClick={fechar} className="min-h-[44px] rounded-full bg-[#00a88e] px-5 text-[14px] font-bold text-white sm:hidden">
                    Pronto
                  </button>
                )}
              </span>
            </div>
          </div>
        </>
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
 *   carregando?: boolean, clinica: { nome: string, logoUrl?: string }, planos?: object[], noPainel?: boolean }} props
 */
export function GaleriaTab({ pacienteId, nomePaciente, itens, fuso, hojeIso, carregando = false, clinica, planos: planosProp, onPlanosLoaded, noPainel = false }) {
  const q = (janela, painel) => (noPainel ? painel : janela);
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
        if (vivo && Array.isArray(r)) {
          setPlanosApi(r);
          onPlanosLoaded?.(r);
        }
      })
      .catch(() => {
        /* sem a lista, o plano aparece pela data da primeira foto */
      });
    return () => {
      vivo = false;
    };
  }, [pacienteId, planosProp, onPlanosLoaded]);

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
        <div className={`grid grid-cols-2 gap-2 ${q('sm:grid-cols-4', 'painel-sm:grid-cols-4')}`}>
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
  procs.forEach((p) => {
    p.n = contar('procedimentos', (f) => f.nomesProcs.includes(p.nome));
  });
  procs.sort((a, b) => b.n - a.n);
  const procsEscolhidos = filtros.procedimentos.map((n) => procs.find((p) => p.nome === n)).filter(Boolean);
  // tipos montados a partir das fotos: só aparece o tipo que tem foto, e a soma dos tipos dá o total
  const tipos = [
    { id: 'todos', rotulo: 'Todos os tipos', n: contar('tipo', () => true) },
    ...TIPOS_GALERIA.map((t) => ({ ...t, n: contar('tipo', (f) => f.momento === t.id) })).filter((t) => t.n > 0 || filtros.tipo === t.id),
  ];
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
          setExportar({ fotos: [atual], ajustes: [{ z: 1, x: 0, y: 0 }], comPontos: true, voltar: () => setVisor(atual) });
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
      <div
        className={`space-y-2.5 ${q(
          'rounded-2xl border border-[#e2e8f0] bg-[#f8fafc] p-2.5 max-sm:border-0 max-sm:bg-transparent max-sm:p-0',
          'painel-sm:rounded-2xl painel-sm:border painel-sm:border-[#e2e8f0] painel-sm:bg-[#f8fafc] painel-sm:p-2.5',
        )}`}
      >
        <div
          className={q(
            'flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2',
            'grid grid-cols-2 items-center gap-2 painel-sm:flex painel-sm:flex-wrap',
          )}
        >
          <MenuPilula
            id="galeria-origem"
            icone={Layers}
            rotulo={filtros.origem === 'tudo' ? 'Origem' : ORIGENS_GALERIA.find((o) => o.id === filtros.origem)?.rotulo}
            ativo={filtros.origem !== 'tudo'}
            opcoes={origens}
            valor={filtros.origem}
            onEscolher={(v) => mudar('origem', v)}
            noPainel={noPainel}
          />
          <MenuPilula
            id="galeria-tipo"
            icone={Tag}
            rotulo={filtros.tipo ? TIPOS_GALERIA.find((t) => t.id === filtros.tipo)?.rotulo : 'Tipo'}
            ativo={Boolean(filtros.tipo)}
            opcoes={tipos}
            valor={filtros.tipo || 'todos'}
            onEscolher={(v) => mudar('tipo', v === 'todos' ? null : v)}
            noPainel={noPainel}
          />
          {procs.length > 0 && (
            <MenuProcedimentos
              procs={procs}
              escolhidos={filtros.procedimentos}
              onAlternar={alternarProcedimento}
              onLimpar={() => mudar('procedimentos', [])}
              noPainel={noPainel}
            />
          )}
          <MenuPilula
            id="galeria-plano"
            icone={FolderKanban}
            rotulo={filtros.plano === 'todos' ? 'Todos os planos' : rotuloPlano(filtros.plano)}
            rotuloCurto={filtros.plano === 'todos' ? 'Planos' : null}
            ativo={filtros.plano !== 'todos'}
            opcoes={opcoesPlano}
            valor={filtros.plano}
            onEscolher={(v) => mudar('plano', v)}
            noPainel={noPainel}
          />
          <MenuPilula
            id="galeria-periodo"
            icone={CalendarRange}
            rotulo={PERIODOS_GALERIA.find((p) => p.id === filtros.periodo)?.rotulo}
            rotuloCurto={filtros.periodo === 'tudo' ? 'Período' : null}
            ativo={filtros.periodo !== 'tudo'}
            opcoes={PERIODOS_GALERIA}
            valor={filtros.periodo}
            onEscolher={(v) => mudar('periodo', v)}
            noPainel={noPainel}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2.5">
          <div className={`ml-auto flex items-center gap-1.5 ${q('max-sm:w-full max-sm:pl-1', 'w-full pl-1 painel-sm:w-auto painel-sm:pl-0')}`}>
            <span className={`font-medium text-[#64748b] ${q('text-[12px] max-sm:text-[13px]', 'text-[13px] painel-sm:text-[12px]')}`} aria-live="polite">
              {lista.length} {lista.length === 1 ? 'foto' : 'fotos'}
            </span>
            {nFiltros > 0 && (
              <button type="button" onClick={limpar} className="min-h-[34px] px-2 text-[12px] font-semibold text-[#0f766e] hover:underline toque:min-h-[44px]">
                Limpar filtros
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelecionando((v) => !v);
                setSelecao([]);
              }}
              className={`ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold toque:min-h-[44px] ${selecionando
                ? 'border border-[#e2e8f0] bg-white text-[#334155]'
                : 'bg-[#00a88e] text-white shadow-sm hover:bg-[#00957e]'}`}
            >
              {selecionando ? <X className="h-4 w-4" strokeWidth={2.5} aria-hidden /> : <Columns2 className="h-4 w-4" strokeWidth={2.25} aria-hidden />}
              {selecionando ? 'Cancelar' : 'Comparar'}
            </button>
          </div>
        </div>

        {procsEscolhidos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Procedimentos escolhidos">
            {procsEscolhidos.map((p) => (
              <span key={p.nome} className="inline-flex min-h-[30px] max-w-full items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white pl-2.5 pr-1 text-[12px] font-semibold text-[#334155]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.cor }} aria-hidden />
                <span className="truncate">{p.nome}</span>
                <button
                  type="button"
                  onClick={() => alternarProcedimento(p.nome)}
                  aria-label={`Tirar ${p.nome}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#64748b] hover:bg-[#f1f5f9] toque:h-9 toque:w-9"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {selecionando && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-[#00a88e]/30 bg-[#e6f7f5] px-3 py-2.5 text-[13px] font-medium text-[#0f766e]">
          <Columns2 className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
          {selecao.length ? 'Agora escolha a 2ª foto.' : 'Toque em 2 fotos para comparar.'}
        </div>
      )}

      {pares.length > 0 && (
        <div>
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Comparações sugeridas</span>
            <span className="text-[12px] text-[#94a3b8]">o antes e depois mais recente de cada procedimento</span>
          </div>
          <div
            className={q(
              'grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]',
              'grid grid-cols-1 gap-2 painel-sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]',
            )}
          >
            {pares.map(({ antes, depois, procedimento }) => (
              <button
                key={`${antes.id}-${depois.id}`}
                type="button"
                onClick={() => abrirComparacao(antes, depois)}
                className={`flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl border border-[#e2e8f0] bg-white p-1.5 pr-3 text-left transition-colors hover:border-[#00a88e]/50 hover:bg-[#f8fafc] ${q('max-sm:flex-col max-sm:items-stretch max-sm:gap-1.5 max-sm:pr-1.5', '')}`}
              >
                <span className={`flex shrink-0 overflow-hidden rounded-lg ${q('max-sm:[&>span]:h-24 max-sm:[&>span]:flex-1', '')}`}>
                  <span className="block h-12 w-10"><FotoGaleria foto={antes} pacienteId={pacienteId} marcacoes={false} /></span>
                  <span className="block h-12 w-10 border-l-2 border-white"><FotoGaleria foto={depois} pacienteId={pacienteId} marcacoes={false} /></span>
                </span>
                <span className={`min-w-0 ${q('max-sm:px-1 max-sm:pb-0.5', '')}`}>
                  <span className="block truncate text-[13px] font-semibold text-[#0f172a]">{procedimento}</span>
                  <span className="block whitespace-nowrap text-[12px] text-[#64748b]">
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
              <span className={`flex basis-full flex-wrap items-center gap-1.5 ${q('sm:basis-auto', 'painel-sm:basis-auto')}`}>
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
            <div
              className={q(
                'grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6',
                'grid grid-cols-2 gap-2 painel-sm:grid-cols-3',
              )}
            >
              {g.fotos.map((f) => {
                const ordem = selecionando ? selecao.indexOf(f.id) : -1;
                const contagem = textoDaContagem(f.mapaOverlay?.marcacoes);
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
                        {contagem && <span>{contagem}</span>}
                      </span>
                    )}
                    {g.misto && !f.planejamentoId && (
                      <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white/90" title="Esta foto não é de um procedimento do plano">
                        Fora do plano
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
          comMiniaturas={false}
        />
      )}
      {comparar && !exportar && (
        <GaleriaComparar
          fotos={comparar}
          opcoes={fotosParaTrocar}
          rotuloPlano={rotuloPlano}
          pacienteId={pacienteId}
          onFechar={() => setComparar(null)}
          onTrocar={(i, f) => setComparar((c) => (i === 0 ? ordenarParaComparar(f, c[1]) : ordenarParaComparar(c[0], f)))}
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
          comPontos={!!exportar.comPontos}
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
