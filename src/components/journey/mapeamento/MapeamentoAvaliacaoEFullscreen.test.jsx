import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';
import { mergeFotosPorId } from '../../consulta/mergeFotosPorId.js';
import { useMapaAplicacaoState } from '../../hooks/useMapaAplicacaoState.js';
import { MapeamentoFullscreenOverlay } from './MapeamentoFullscreenOverlay.jsx';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

vi.mock('../../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('../../../hooks/useMediaQuery.js', () => ({
  useMediaQuery: () => true,
}));

vi.mock('../../../hooks/usePacienteGaleriaArquivoBlobUrl.js', () => ({
  usePacienteGaleriaArquivoBlobUrl: (url) => ({ src: url, loading: false }),
  buildGaleriaArquivoFallbackPath: () => null,
}));

describe('Backlog Mapas — Reidratação F5, Unidade Manual e Fullscreen Multi-Vista', () => {
  it('mergeFotosPorId hidrata mapaOverlay, pontos e anguloFotoCodigo no F5 sem duplicar fotos', () => {
    const servidor = [{ id: 'foto-1', tipoFotoCodigo: 'AVALIACAO' }];
    const overlay = {
      mapaId: 'mapa-1',
      anguloFotoCodigo: 'perfil_dir',
      pontos: [{ localId: 'p1', posX: 50, posY: 50, quantidade: 2 }],
      procedimentos: [{ id: 'cat-1', nome: 'Botox' }],
    };

    const res = mergeFotosPorId([], servidor, {
      urlDe: () => '/api/v1/pacientes/p1/galeria/foto-1/arquivo',
      overlayDe: (id) => (id === 'foto-1' ? overlay : null),
      pacienteId: 'p1',
    });

    expect(res).toHaveLength(1);
    expect(res[0].mapaId).toBe('mapa-1');
    expect(res[0].anguloFotoCodigo).toBe('perfil_dir');
    expect(res[0].pontos).toHaveLength(1);
    expect(res[0].isAnnotated).toBe(true);
    expect(res[0].meta.anguloFotoCodigo).toBe('perfil_dir');
  });

  it('useMapaAplicacaoState preserva unidadeMedidaPorCatalogo entre remounts e depois do resetMapa', () => {
    const { result } = renderHook(() => useMapaAplicacaoState());

    act(() => {
      result.current.setUnidadeMedidaCatalogo('cat-botox', 'UI');
    });
    expect(result.current.getUnidadeMedidaCatalogo('cat-botox')).toBe('UI');

    act(() => {
      result.current.resetMapa();
    });
    expect(result.current.getUnidadeMedidaCatalogo('cat-botox')).toBe('UI');
  });

  it('MapeamentoFullscreenOverlay em modo controlado exibe stats da vista separados do total da sessão e permite trocar de vista', () => {
    const onSelectVista = vi.fn();
    const procs = [{ id: 'cat-1', catalogoProcedimentoSaudeId: 'cat-1', nome: 'Botox', unidadeMedida: 'un', corHex: '#0d9488' }];
    const pontosFrontal = [
      {
        catalogoProcedimentoSaudeId: 'cat-1',
        pontos: [{ localId: 'p1', posX: 20, posY: 20, quantidade: 2, catalogoProcedimentoSaudeId: 'cat-1' }],
      },
    ];
    const gruposSessao = [
      {
        catalogoProcedimentoSaudeId: 'cat-1',
        pontosPorVista: {
          frontal: [{ localId: 'p1', quantidade: 2 }],
          perfil_dir: [{ localId: 'p2', quantidade: 10 }],
        },
      },
    ];

    render(
      <MapeamentoFullscreenOverlay
        open
        scope="procedure"
        vistaAtual="frontal"
        vistasPreenchidas={['frontal', 'perfil_dir']}
        onSelectVista={onSelectVista}
        foto={{ displayUrl: 'blob:frontal' }}
        procedimentosUsados={procs}
        procedimentoArmado={procs[0]}
        pontosVista={pontosFrontal}
        gruposSessao={gruposSessao}
        countPontosVista={1}
        unidadeMedida="UI"
        onAddPonto={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Sidebar mostra 1 pto · 2 UI (vista ativa) e Total sessão: 2 ptos · 12 UI
    expect(screen.getByText(/1 pto · 2 UI/i)).toBeInTheDocument();
    expect(screen.getByText(/Total sessão: 2 ptos · 12 UI/i)).toBeInTheDocument();

    // Troca de vista direto no fullscreen
    fireEvent.click(screen.getByRole('tab', { name: /Perfil direito/i }));
    expect(onSelectVista).toHaveBeenCalledWith('perfil_dir');
  });
});
