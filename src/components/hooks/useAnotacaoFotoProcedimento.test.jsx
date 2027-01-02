import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProcedureCamera } from './useProcedureCamera.js';
import { useAnotacaoFotoProcedimento } from './useAnotacaoFotoProcedimento.js';
import { MapeamentoFullscreenOverlay } from '../journey/mapeamento/MapeamentoFullscreenOverlay.jsx';

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => toast }));
vi.mock('../../hooks/useMediaQuery.js', () => ({ useMediaQuery: () => true }));
vi.mock('../../hooks/usePacienteGaleriaArquivoBlobUrl.js', () => ({
  usePacienteGaleriaArquivoBlobUrl: (url) => ({ src: url, loading: false }),
  buildGaleriaArquivoFallbackPath: () => null,
}));
vi.mock('../../services/api.js', async (original) => ({
  ...(await original()),
  mapasApi: { salvar: vi.fn(), limparPorFotoGaleria: vi.fn(), buscarPorFotoGaleria: vi.fn() },
}));
vi.mock('../journey/mapeamento/FotoVistaCanvas.jsx', async (original) => {
  const Canvas = ({ pontosVista, onAddPonto }) => {
    const pontos = (pontosVista || []).flatMap((g) => (Array.isArray(g?.pontos) ? g.pontos : [g]));
    return (
      <div>
        <span data-testid="pontos">{pontos.length}</span>
        <button type="button" onClick={() => onAddPonto('frontal', { posX: 10 + pontos.length, posY: 20 })}>marcar</button>
      </div>
    );
  };
  return { ...(await original()), FotoVistaCanvas: Canvas, FotoVistaCanvasCore: Canvas };
});

const { mapasApi } = await import('../../services/api.js');

const CAT = '11111111-1111-4111-8111-111111111111';
const PACIENTE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOTO = '33333333-3333-4333-8333-333333333333';
const PROCS = [{ id: CAT, catalogoProcedimentoSaudeId: CAT, nome: 'Botox', corHex: '#0d9488' }];
const journeyState = { setImageSrc: vi.fn(), setPaths: vi.fn() };
const mapaDoServidor = {
  id: 'mapa-1',
  procedimentos: [{ id: 'mp-1', catalogoProcedimentoSaudeId: CAT, catalogoNome: 'Botox', corHex: '#0d9488' }],
  fotoGaleriaIdPorVista: { frontal: FOTO },
  marcacoes: [1, 2].map((n) => ({
    id: `m-${n}`,
    anguloFotoCodigo: 'frontal',
    tipoGeometria: 'ponto',
    quantidade: 1,
    tamanho: 1,
    mapaProcedimentoId: 'mp-1',
    catalogoProcedimentoSaudeId: CAT,
    vertices: [{ ordem: 1, posX: n * 10, posY: 20 }],
  })),
};

let camera;
function Tela({ fotoAnotada }) {
  const cameraState = useProcedureCamera({ isProcedimentoMode: true });
  camera = cameraState;
  const { salvar, carregarMapas } = useAnotacaoFotoProcedimento({ cameraState, journeyState, fotoAnotada, toast });
  const [aberta, setAberta] = useState(false);
  const fotos = cameraState.procedureCapturedPhotos;
  return (
    <>
      <button type="button" onClick={async () => setAberta(await carregarMapas())}>abrir</button>
      {aberta && fotos[0] && (
        <MapeamentoFullscreenOverlay
          open
          scope="procedure"
          photos={fotos}
          foto={fotos[0]}
          editingIndex={0}
          onSalvarFotoAnotada={salvar}
          procedimentosIniciais={PROCS}
          pacienteId={PACIENTE}
          onClose={() => setAberta(false)}
        />
      )}
    </>
  );
}

const esperar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const tocar = async (nome) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
  await esperar(0);
};
const pontosNaTela = () => screen.getByTestId('pontos').textContent;
const ultimoEnvio = () => mapasApi.salvar.mock.calls.at(-1)[0].marcacoes;

async function abrirCom(foto, fotoAnotada = vi.fn().mockResolvedValue({ estado: 'salva', arquivoAtualizadoEm: 'v2' })) {
  render(<Tela fotoAnotada={fotoAnotada} />);
  act(() => camera.setProcedureCapturedPhotos([foto]));
  await tocar('abrir');
}
const fotoTirada = () => ({ url: 'blob:f', blob: new Blob(['f']), meta: { fotoId: FOTO, categoria: 'antes' } });
const fotoDoServidor = () => ({ url: '/foto', blob: null, meta: { fotoId: FOTO, categoria: 'antes' } });

describe('Anotar na foto do procedimento', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    URL.revokeObjectURL ??= () => {};
    mapasApi.salvar.mockResolvedValue({ id: 'mapa-1' });
    mapasApi.buscarPorFotoGaleria.mockResolvedValue(null);
  });
  afterEach(() => vi.useRealTimers());

  it('o ponto continua na tela depois do salvamento automático e o próximo vai junto com ele', async () => {
    await abrirCom(fotoTirada());
    await tocar('marcar');
    await esperar(3000);
    expect(mapasApi.salvar).toHaveBeenCalledTimes(1);
    expect(pontosNaTela()).toBe('1');

    await tocar('marcar');
    await esperar(3000);
    expect(ultimoEnvio()).toHaveLength(2);
    expect(pontosNaTela()).toBe('2');
  });

  it('fechar e abrir de novo mostra os pontos, e salvar sem mexer não apaga o mapa', async () => {
    await abrirCom(fotoTirada());
    await tocar('marcar');
    await tocar('Salvar anotação');
    await esperar(1000);
    expect(screen.queryByTestId('pontos')).toBeNull();

    await tocar('abrir');
    expect(pontosNaTela()).toBe('1');
    await tocar('Salvar anotação');
    await esperar(1000);
    expect(mapasApi.limparPorFotoGaleria).not.toHaveBeenCalled();
  });

  it('o ponto fica mesmo quando o reenvio do arquivo da foto falha', async () => {
    await abrirCom(fotoTirada(), vi.fn().mockRejectedValue(new Error('rede')));
    await tocar('marcar');
    await esperar(3000);
    expect(pontosNaTela()).toBe('1');
  });

  it('depois de recarregar a página, abre com os pontos do servidor e soma o novo', async () => {
    mapasApi.buscarPorFotoGaleria.mockResolvedValue(mapaDoServidor);
    await abrirCom(fotoDoServidor());
    expect(mapasApi.buscarPorFotoGaleria).toHaveBeenCalledWith(FOTO, 'procedimento');
    expect(pontosNaTela()).toBe('2');
    await tocar('marcar');
    await esperar(3000);
    expect(ultimoEnvio()).toHaveLength(3);
  });

  it('se não conseguir ler os pontos do servidor, avisa e não abre (salvar por cima apagaria)', async () => {
    mapasApi.buscarPorFotoGaleria.mockRejectedValue(new Error('rede'));
    await abrirCom(fotoDoServidor());
    expect(screen.queryByTestId('pontos')).toBeNull();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
