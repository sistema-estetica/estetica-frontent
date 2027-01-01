import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { MapaAplicacaoPanel } from './MapaAplicacaoPanel.jsx';
import { useMapaAplicacaoState } from '../../hooks/useMapaAplicacaoState.js';

const toast = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn() }));
const buscarPorPlanejamentoItem = vi.hoisted(() => vi.fn());

vi.mock('../../../contexts/useToast.js', () => ({ useToast: () => toast }));
vi.mock('../../../services/api.js', async (original) => {
  const real = await original();
  return {
    ...real,
    mapasApi: { ...real.mapasApi, buscarPorPlanejamentoItem },
    catalogosApi: { ...real.catalogosApi, get: vi.fn().mockResolvedValue({}) },
  };
});

const TOXINA = 'cat-toxina';
const PREENCHIMENTO = 'cat-preenchimento';

const marcacao = (catalogo, posX, vista = 'frontal') => ({
  id: `m-${catalogo}-${posX}`,
  anguloFotoCodigo: vista,
  tipoGeometria: 'ponto',
  quantidade: 2,
  tamanho: 1,
  corHex: '#111111',
  catalogoProcedimentoSaudeId: catalogo,
  vertices: [{ id: 'v', ordem: 1, posX, posY: 50 }],
});
const avaliacao = (...marcacoes) => ({ tipoMapa: 'avaliacao', marcacoes, fotoGaleriaIdPorVista: {} });

let mapa;
function Tela({ procedimentos, planejamentoItemId = 'item-toxina' }) {
  const estado = useMapaAplicacaoState();
  React.useLayoutEffect(() => {
    mapa = estado;
  });
  return (
    <MapaAplicacaoPanel
      mapaState={estado}
      pacienteId="pac-1"
      catalogoId={TOXINA}
      nomeProcedimento="Toxina"
      planejamentoItemId={planejamentoItemId}
      procedimentosSessao={procedimentos}
    />
  );
}

const toxina = { catalogoProcedimentoSaudeId: TOXINA, nome: 'Toxina', corHex: '#00a88e' };
const preenchimento = { catalogoProcedimentoSaudeId: PREENCHIMENTO, nome: 'Preenchimento', corHex: '#ef4444' };

const importar = () => fireEvent.click(screen.getByRole('button', { name: /importar pontos do plano/i }));
const xs = () => (mapa.pontosPorVista.frontal || []).map((p) => p.posX);

beforeEach(() => {
  Object.values(toast).forEach((f) => f.mockClear());
  buscarPorPlanejamentoItem.mockReset();
});

describe('Importar pontos do plano (card 316)', () => {
  it('traz os pontos que a avaliação gravou para o item do plano, com dose e a cor da consulta', async () => {
    buscarPorPlanejamentoItem.mockResolvedValue(avaliacao(marcacao(TOXINA, 10), marcacao(TOXINA, 30)));
    render(<Tela procedimentos={[toxina]} />);
    importar();

    await waitFor(() => expect(xs()).toEqual([10, 30]));
    expect(buscarPorPlanejamentoItem).toHaveBeenCalledWith('item-toxina');
    expect(mapa.pontosPorVista.frontal[0]).toMatchObject({
      posY: 50, quantidade: 2, catalogoProcedimentoSaudeId: TOXINA, cor: '#00a88e',
    });
    expect(toast.success).toHaveBeenCalled();
  });

  it('traz os de todos os procedimentos do plano que estão na consulta, cada um pelo seu item', async () => {
    buscarPorPlanejamentoItem.mockImplementation(async (item) =>
      item === 'item-a' ? avaliacao(marcacao(TOXINA, 10)) : avaliacao(marcacao(PREENCHIMENTO, 70)));
    render(
      <Tela
        procedimentos={[
          { ...toxina, planejamentoItemId: 'item-a' },
          { ...preenchimento, planejamentoItemId: 'item-b' },
        ]}
      />,
    );
    importar();

    await waitFor(() => expect(xs()).toEqual([10, 70]));
    expect(buscarPorPlanejamentoItem.mock.calls.flat()).toEqual(['item-a', 'item-b']);
    expect(mapa.pontosPorVista.frontal[1].cor).toBe('#ef4444');
  });

  it('não apaga o que já foi marcado, e importar de novo não duplica', async () => {
    buscarPorPlanejamentoItem.mockResolvedValue(avaliacao(marcacao(TOXINA, 10)));
    render(<Tela procedimentos={[toxina]} />);
    React.act(() => {
      mapa.adicionarPonto('frontal', { posX: 80, posY: 20, quantidade: 1, catalogoProcedimentoSaudeId: TOXINA });
    });
    importar();
    await waitFor(() => expect(xs()).toEqual([80, 10]));

    importar();
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Os pontos do plano já estão neste mapa.'));
    expect(xs()).toEqual([80, 10]);
  });

  it('avisa em que vista estão os pontos quando não há nesta', async () => {
    buscarPorPlanejamentoItem.mockResolvedValue(avaliacao(marcacao(TOXINA, 10, 'perfil_dir')));
    render(<Tela procedimentos={[toxina]} />);
    importar();
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(/Há pontos em: .*direit/i)));
    expect(xs()).toEqual([]);
  });

  it('sem avaliação (204) diz que não há pontos; falha do servidor não vira "não há pontos"', async () => {
    buscarPorPlanejamentoItem.mockResolvedValueOnce(null);
    render(<Tela procedimentos={[toxina]} />);
    importar();
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(/nenhum ponto foi marcado/i)));

    toast.info.mockClear();
    buscarPorPlanejamentoItem.mockRejectedValueOnce(new Error('Erro no servidor'));
    importar();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro no servidor'));
    expect(toast.info).not.toHaveBeenCalled();
  });
});
