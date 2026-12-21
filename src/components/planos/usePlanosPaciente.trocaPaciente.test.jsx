import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { usePlanosPaciente } from './usePlanosPaciente.js';

vi.mock('../../services/api', () => ({
  planejamentosApi: { listarPorPaciente: vi.fn(), criar: vi.fn() },
  getApiErrorDetail: () => '',
}));

const { planejamentosApi } = await import('../../services/api');
const listar = planejamentosApi.listarPorPaciente;

const plano = (id, titulo) => ({ id, titulo, statusCodigo: 'ATIVO', itens: [] });
const A = [plano('plano-a', 'Plano A')];
const B = [plano('plano-b', 'Plano B')];

function adiado() {
  let resolver;
  let rejeitar;
  const promessa = new Promise((res, rej) => {
    resolver = res;
    rejeitar = rej;
  });
  return { promessa, resolver, rejeitar };
}

async function esperar(ms = 20) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

/** Monta o hook guardando o que CADA render devolveu (inclusive o render antes do efeito da troca). */
function montar(pacienteId = 'p-1') {
  const avisos = criarAvisosFalsos();
  const renders = [];
  const r = renderHook(
    (p) => {
      const h = usePlanosPaciente(p);
      renders.push({
        pacienteId: p.pacienteId,
        ids: h.planos.map((x) => x.id),
        hasLoaded: h.hasLoaded,
        loading: h.loading,
        error: h.error,
      });
      return h;
    },
    { initialProps: { pacienteId }, wrapper: avisos.Wrapper },
  );
  return { renders, ...r };
}

const rendersDe = (renders, pacienteId) => renders.filter((x) => x.pacienteId === pacienteId);

describe('usePlanosPaciente — troca de paciente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listar.mockReset();
    planejamentosApi.criar.mockReset();
  });

  it('nenhum render do paciente novo mostra a lista do anterior; fica carregando até a resposta', async () => {
    const novo = adiado();
    listar.mockResolvedValueOnce(A).mockReturnValueOnce(novo.promessa);
    const { renders, result, rerender } = montar();
    await esperar();
    expect(result.current.planos.map((p) => p.id)).toEqual(['plano-a']);
    expect(result.current.hasLoaded).toBe(true);

    rerender({ pacienteId: 'p-2' });
    await esperar();
    const doNovo = rendersDe(renders, 'p-2');
    expect(doNovo.length).toBeGreaterThan(0);
    for (const r of doNovo) {
      expect(r.ids).toEqual([]);
      expect(r.hasLoaded).toBe(false);
      expect(r.loading).toBe(true);
    }

    await act(async () => novo.resolver(B));
    expect(result.current.planos.map((p) => p.id)).toEqual(['plano-b']);
    expect(result.current.hasLoaded).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(rendersDe(renders, 'p-2').some((r) => r.ids.includes('plano-a'))).toBe(false);
  });

  it('voltar para o paciente anterior também mostra carregando, não a lista guardada', async () => {
    const volta = adiado();
    listar.mockResolvedValueOnce(A).mockResolvedValueOnce(B).mockReturnValueOnce(volta.promessa);
    const { renders, result, rerender } = montar();
    await esperar();
    rerender({ pacienteId: 'p-2' });
    await esperar();
    expect(result.current.planos.map((p) => p.id)).toEqual(['plano-b']);

    const antes = renders.length;
    rerender({ pacienteId: 'p-1' });
    await esperar();
    for (const r of renders.slice(antes)) {
      expect(r.ids).toEqual([]);
      expect(r.hasLoaded).toBe(false);
      expect(r.loading).toBe(true);
    }

    await act(async () => volta.resolver(A));
    expect(result.current.planos.map((p) => p.id)).toEqual(['plano-a']);
    expect(result.current.hasLoaded).toBe(true);
  });

  it('o erro de carga do paciente anterior não aparece no novo', async () => {
    const novo = adiado();
    listar.mockRejectedValueOnce(new Error('falhou no p-1')).mockReturnValueOnce(novo.promessa);
    const { renders, result, rerender } = montar();
    await esperar();
    expect(result.current.error).toBe('falhou no p-1');

    rerender({ pacienteId: 'p-2' });
    await esperar();
    for (const r of rendersDe(renders, 'p-2')) expect(r.error).toBe('');

    await act(async () => novo.resolver(B));
    expect(result.current.error).toBe('');
    expect(result.current.planos.map((p) => p.id)).toEqual(['plano-b']);
  });

  it('gravação do paciente anterior que termina depois da troca não relê nem derruba a carga do novo', async () => {
    const gravacao = adiado();
    const novo = adiado();
    listar.mockResolvedValueOnce(A).mockReturnValueOnce(novo.promessa);
    planejamentosApi.criar.mockReturnValueOnce(gravacao.promessa);
    const { renders, result, rerender } = montar();
    await esperar();

    let criando;
    act(() => {
      criando = result.current.criarPlano('obs');
    });
    rerender({ pacienteId: 'p-2' });
    await esperar();
    expect(listar).toHaveBeenCalledTimes(2);

    await act(async () => {
      gravacao.resolver({ id: 'plano-novo' });
      await criando;
    });
    expect(listar).toHaveBeenCalledTimes(2);
    expect(listar).toHaveBeenLastCalledWith('p-2');

    await act(async () => novo.resolver(B));
    expect(result.current.planos.map((p) => p.id)).toEqual(['plano-b']);
    expect(result.current.loading).toBe(false);
    expect(result.current.hasLoaded).toBe(true);
    expect(rendersDe(renders, 'p-2').some((r) => r.ids.includes('plano-a'))).toBe(false);
  });

  it('sem paciente: lista vazia e nada carregando', async () => {
    listar.mockResolvedValueOnce(A);
    const { result, rerender } = montar();
    await esperar();
    rerender({ pacienteId: null });
    await esperar();
    expect(result.current.planos).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(listar).toHaveBeenCalledTimes(1);
  });
});
