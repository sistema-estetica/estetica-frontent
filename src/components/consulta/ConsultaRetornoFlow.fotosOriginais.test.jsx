/**
 * Retorno de Plano: as fotos do procedimento original aparecem mesmo presas a outro procedimento da mesma consulta
 * (ou a nenhum), e a foto do mapa é buscada pelo id quando não vem na lista do procedimento.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../contexts/ToastContext.jsx';
import { useMapaAplicacaoState } from '../hooks/useMapaAplicacaoState.js';
import { ConsultaRetornoFlow } from './ConsultaRetornoFlow.jsx';
import { mapasApi, pacientesGaleriaApi, procedimentosApi } from '../../services/api.js';

vi.mock('../../services/api.js', async (importOriginal) => {
  const { apiVazia } = await import('../../test/snapshotConsulta.jsx');
  return apiVazia(await importOriginal());
});

const PAC = '11111111-1111-4111-8111-111111111111';
const PF = '22222222-2222-4222-8222-222222222222';
const OUTRO_PF = '33333333-3333-4333-8333-333333333333';
const foto = (id, extra) => ({
  id,
  url: `/api/v1/pacientes/${PAC}/galeria/${id}/arquivo`,
  legenda: '[antes] Foto',
  tipoFotoCodigo: 'ANTES',
  procedimentoFeitoId: OUTRO_PF,
  atendimentoId: 'at-1',
  ...extra,
});

function Tela() {
  const mapa = useMapaAplicacaoState();
  return (
    <ToastProvider>
      <ConsultaRetornoFlow pacienteId={PAC} procedimentoFeitoOrigemId={PF} mapaRetornoState={mapa} setHouveRetoque={() => {}} />
    </ToastProvider>
  );
}

// O jsdom não tem ResizeObserver, que o quadro da foto usa.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

describe('ConsultaRetornoFlow: fotos do procedimento original', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:foto', revokeObjectURL: () => {} }));
    procedimentosApi.byPaciente = vi.fn().mockResolvedValue([{ id: PF, atendimentoId: 'at-1', procedimentoNome: 'Toxina' }]);
    pacientesGaleriaApi.fetchArquivoBlob = vi.fn().mockResolvedValue(new Blob(['x']));
    mapasApi.buscarPorProcedimento = vi.fn().mockResolvedValue(null);
  });

  it('procedimento sem foto própria: usa as da mesma consulta e ignora as de outra', async () => {
    const todas = [foto('f-1'), foto('f-2', { atendimentoId: 'at-2' })];
    pacientesGaleriaApi.list = vi.fn((_, filtros) => Promise.resolve(filtros ? [] : todas));
    render(<Tela />);
    await waitFor(() => expect(screen.getAllByTitle('Clique para ampliar: Antes')).toHaveLength(1));
  });

  it('procedimento com foto própria: mostra só a dele, sem pedir a galeria inteira', async () => {
    pacientesGaleriaApi.list = vi.fn().mockResolvedValue([foto('f-3', { procedimentoFeitoId: PF })]);
    render(<Tela />);
    await waitFor(() => expect(screen.getAllByTitle('Clique para ampliar: Antes')).toHaveLength(1));
    expect(pacientesGaleriaApi.list).toHaveBeenCalledTimes(1);
  });

  it('foto do mapa presa a outro procedimento: é buscada pelo id', async () => {
    pacientesGaleriaApi.list = vi.fn().mockResolvedValue([foto('f-3', { procedimentoFeitoId: PF })]);
    mapasApi.buscarPorProcedimento.mockResolvedValue({
      fotoGaleriaIdPorVista: { frontal: 'f-mapa' },
      marcacoes: [{ id: 'm1', anguloFotoCodigo: 'frontal', quantidade: 4, vertices: [{ posX: 0.5, posY: 0.5 }] }],
    });
    render(<Tela />);
    const arquivo = `/api/v1/pacientes/${PAC}/galeria/f-mapa/arquivo`;
    await waitFor(() => expect(pacientesGaleriaApi.fetchArquivoBlob).toHaveBeenCalledWith(arquivo, { reserva: arquivo }));
    await waitFor(() => expect(screen.queryByText('Sem foto nesta vista')).toBeNull());
  });
});
