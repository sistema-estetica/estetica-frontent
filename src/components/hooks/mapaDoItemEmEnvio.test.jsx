/**
 * Mapa x remoção do procedimento, com os dois hooks reais (fila da consulta e autosave do mapa) e um servidor falso que
 * segue o de verdade: item sem procedimento recusa o mapa sem marcação de procedimento (422) e, com marcação, volta a
 * ter o procedimento dela (MapaRascunhoService.salvar); DELETE do único item só o esvazia (AtendimentoService.removerItem).
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { esquecerMarcaDeRemocao, marcarItemRemovidoPelaPessoa } from '../consulta/consultaServidor.js';
import { useAtendimentoServidor } from './useAtendimentoServidor.js';
import { useMapaAplicacaoState } from './useMapaAplicacaoState.js';
import { useMapaRascunhoAutosave } from './useMapaRascunhoAutosave.js';

vi.mock('../../services/api', () => ({
  atendimentosApi: {
    abrir: vi.fn(), minhas: vi.fn(), detalhe: vi.fn(), trocarModulo: vi.fn(), novoItem: vi.fn(), alterarItem: vi.fn(),
    removerItem: vi.fn(), substituirPeloPlano: vi.fn(), encerrar: vi.fn(), salvarMapa: vi.fn(), buscarMapa: vi.fn(),
  },
  pacientesGaleriaApi: { upload: vi.fn(), list: vi.fn(), fetchArquivoBlob: vi.fn() },
}));

const { atendimentosApi } = await import('../../services/api');

const catA = '11111111-1111-4111-8111-111111111111';
const catB = '22222222-2222-4222-8222-222222222222';
const DEBOUNCE_MAPA = 300;

const itemSrv = (id, ordem, cat, agendaId = null) => ({
  id, ordem, agendaId, catalogoProcedimentoSaudeId: cat, nomeLivre: null, observacaoExecucao: '', orientacoes: null,
});
const linha = (id, cat, extras = {}) => ({
  itemId: id, _uid: `uid-${id}`, catalogoProcedimentoSaudeId: cat, nomeProcedimento: cat ? `P ${id}` : '', ...extras,
});
const ponto = (cat, posX = 0.4) => ({ posX, posY: 0.5, quantidade: 2, catalogoProcedimentoSaudeId: cat });
const erro = (status, detail) => Object.assign(new Error(detail || `HTTP ${status}`), { status, body: { detail } });
const esperar = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

let servidor;
function criarServidor(itens) {
  servidor = { itens: itens.map((i) => ({ ...i })), mapas: {}, log: [], segurarPut: null, falharPut: 0 };
  const achar = (id) => servidor.itens.find((i) => i.id === id);
  vi.mocked(atendimentosApi.minhas).mockResolvedValue([]);
  vi.mocked(atendimentosApi.buscarMapa).mockResolvedValue(null);
  vi.mocked(atendimentosApi.salvarMapa).mockImplementation(async (_c, id, corpo) => {
    servidor.log.push(`PUT ${id} ${corpo.marcacoes.length}`);
    if (servidor.segurarPut) await servidor.segurarPut;
    if (servidor.falharPut > 0) {
      servidor.falharPut -= 1;
      throw erro(503);
    }
    const item = achar(id);
    if (!item) throw erro(404);
    const cat = item.catalogoProcedimentoSaudeId
      ?? corpo.marcacoes.map((m) => m.catalogoProcedimentoSaudeId).find(Boolean) ?? null;
    if (!cat) {
      servidor.log.push('422');
      throw erro(422, 'Escolha o procedimento deste item antes de marcar o mapa.');
    }
    item.catalogoProcedimentoSaudeId = cat;
    servidor.mapas[id] = corpo.marcacoes.length;
    return {};
  });
  vi.mocked(atendimentosApi.removerItem).mockImplementation(async (_c, id) => {
    servidor.log.push(`DELETE ${id}`);
    if (servidor.itens.length <= 1) achar(id).catalogoProcedimentoSaudeId = null;
    else servidor.itens = servidor.itens.filter((i) => i.id !== id);
    delete servidor.mapas[id];
    return null;
  });
  vi.mocked(atendimentosApi.alterarItem).mockImplementation(async (_c, id, campos) => {
    servidor.log.push(`PATCH ${id} ${campos.catalogoProcedimentoSaudeId ? 'com' : 'sem'} procedimento`);
    Object.assign(achar(id), campos);
    return { ...achar(id) };
  });
}

async function montar(sessaoInicial, debounceMs = DEBOUNCE_MAPA) {
  const consulta = { id: 'c-1', pacienteId: 'pac-1', status: 'aberto', modulo: 'procedimento', itens: servidor.itens };
  vi.mocked(atendimentosApi.detalhe).mockImplementation(async () => ({ ...consulta, itens: servidor.itens }));
  const avisarErro = vi.fn();
  const aparelho = { setProcedimentosSessao: vi.fn() };
  const { result, rerender } = renderHook(({ sessao }) => {
    const mapa = useMapaAplicacaoState();
    const at = useAtendimentoServidor({
      habilitado: true, orgId: 'org-1', userId: 'u-1', emConsulta: true, pacienteId: 'pac-1',
      procedimentosSessao: sessao, aparelho,
    });
    useMapaRascunhoAutosave({
      consulta: at.atual, itemId: sessao[0]?.itemId ?? null, mapaState: mapa, roleUserId: 'ru-1', avisarErro,
      debounceMs, esperasMs: [200, 200],
    });
    return { mapa, at };
  }, { initialProps: { sessao: sessaoInicial }, wrapper: criarAvisosFalsos().Wrapper });
  await act(async () => { result.current.at.adotar(consulta); });
  await esperar(50);
  /** O mesmo que `executarRemocaoProcedimentoConfirmada`: pontos, marca e lista no mesmo passo. */
  const remover = (cat, itemId, novaSessao) => act(() => {
    result.current.mapa.removerPontosPorProcedimento(cat);
    marcarItemRemovidoPelaPessoa(itemId);
    rerender({ sessao: novaSessao });
  });
  const desfazer = (vista = 'FRONTAL') => act(() => {
    const lista = result.current.mapa.pontosPorVista[vista];
    result.current.mapa.removerPonto(vista, lista[lista.length - 1].localId);
  });
  const marcar = (cat, posX) => act(() => { result.current.mapa.adicionarPonto('FRONTAL', ponto(cat, posX)); });
  return { result, avisarErro, remover, desfazer, marcar };
}

describe('remover o procedimento com o mapa ainda por salvar', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
  });
  afterEach(() => esquecerMarcaDeRemocao());

  it('único procedimento, ponto desfeito e removido logo em seguida: só o DELETE sai', async () => {
    criarServidor([itemSrv('a', 0, catA)]);
    const t = await montar([linha('a', catA)]);
    t.marcar(catA);
    await esperar(DEBOUNCE_MAPA + 100);
    t.desfazer();
    t.remover(catA, 'a', [linha(null, null, { nomeSoDeTela: true })]);
    await esperar(1000);
    expect(servidor.log).toEqual(['PUT a 1', 'DELETE a']);
    expect(t.avisarErro).not.toHaveBeenCalled();
    expect(servidor.itens[0].catalogoProcedimentoSaudeId).toBeNull();
  });

  it('PUT já na rede: o DELETE espera por ele e o procedimento não volta', async () => {
    criarServidor([itemSrv('a', 0, catA)]);
    const t = await montar([linha('a', catA)]);
    let soltar;
    servidor.segurarPut = new Promise((r) => { soltar = r; });
    t.marcar(catA);
    await esperar(DEBOUNCE_MAPA + 100);
    expect(servidor.log).toEqual(['PUT a 1']);
    t.remover(catA, 'a', [linha(null, null, { nomeSoDeTela: true })]);
    await esperar(300);
    expect(servidor.log).toEqual(['PUT a 1']);
    await act(async () => soltar());
    await esperar(300);
    expect(servidor.log).toEqual(['PUT a 1', 'DELETE a']);
    expect(servidor.itens[0].catalogoProcedimentoSaudeId).toBeNull();
    expect(t.avisarErro).not.toHaveBeenCalled();
  });

  it('PUT que falhou e ia tentar de novo: a nova tentativa não sai depois da remoção', async () => {
    criarServidor([itemSrv('a', 0, catA)]);
    const t = await montar([linha('a', catA)]);
    servidor.falharPut = 1;
    t.marcar(catA);
    await esperar(DEBOUNCE_MAPA + 60);
    t.remover(catA, 'a', [linha(null, null, { nomeSoDeTela: true })]);
    await esperar(800);
    expect(servidor.log).toEqual(['PUT a 1', 'DELETE a']);
    expect(servidor.itens[0].catalogoProcedimentoSaudeId).toBeNull();
    expect(t.avisarErro).not.toHaveBeenCalled();
  });

  it('dois procedimentos no mesmo mapa: os pontos do que fica são gravados no item dele', async () => {
    criarServidor([itemSrv('a', 0, catA), itemSrv('b', 1, catB)]);
    const t = await montar([linha('a', catA), linha('b', catB)]);
    t.marcar(catA, 0.1);
    t.marcar(catB, 0.2);
    t.remover(catA, 'a', [linha('b', catB)]);
    await esperar(1000);
    expect(servidor.log).toEqual(['DELETE a', 'PUT b 1']);
    expect(servidor.mapas).toEqual({ b: 1 });
    expect(t.avisarErro).not.toHaveBeenCalled();
  });

  it('remove o que não está ativo: o mapa pendente do ativo continua saindo', async () => {
    criarServidor([itemSrv('a', 0, catA), itemSrv('b', 1, catB)]);
    const t = await montar([linha('a', catA), linha('b', catB)]);
    t.marcar(catA);
    t.remover(catB, 'b', [linha('a', catA)]);
    await esperar(1000);
    expect([...servidor.log].sort()).toEqual(['DELETE b', 'PUT a 1']);
    expect(servidor.mapas).toEqual({ a: 1 });
  });

  it('item preso ao horário da agenda: grava o mapa limpo antes de tirar o procedimento', async () => {
    criarServidor([itemSrv('a', 0, catA, 'ag-1')]);
    // Espera do mapa maior que a do PATCH (700 ms): na tela as duas vencem juntas e a ordem era sorte.
    const t = await montar([linha('a', catA, { agendaId: 'ag-1' })], 900);
    t.marcar(catA);
    await esperar(1000);
    t.remover(catA, 'a', [linha('a', null, { agendaId: 'ag-1', nomeSoDeTela: true })]);
    await esperar(1300);
    expect(servidor.log).toEqual(['PUT a 1', 'PUT a 0', 'PATCH a sem procedimento']);
    expect(servidor.mapas).toEqual({ a: 0 });
    expect(t.avisarErro).not.toHaveBeenCalled();
  });

  it('o item esvaziado volta a aceitar mapa quando ganha outro procedimento', async () => {
    criarServidor([itemSrv('a', 0, catA)]);
    const t = await montar([linha('a', catA)]);
    t.marcar(catA);
    t.remover(catA, 'a', [linha(null, null, { nomeSoDeTela: true })]);
    await esperar(600);
    await atendimentosApi.alterarItem('c-1', 'a', { catalogoProcedimentoSaudeId: catB });
    t.remover('nenhum', null, [linha('a', catB)]);
    t.marcar(catB);
    await esperar(600);
    expect(servidor.mapas).toEqual({ a: 1 });
    expect(t.avisarErro).not.toHaveBeenCalled();
  });
});
