import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MapeamentoFullscreenOverlay } from './MapeamentoFullscreenOverlay.jsx';
import { mapasApi } from '../../../services/api.js';

const toastSpies = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));

vi.mock('../../../contexts/useToast.js', () => ({ useToast: () => toastSpies }));

vi.mock('../../../services/api.js', () => ({
  mapasApi: {
    salvar: vi.fn(),
    limparPorFotoGaleria: vi.fn().mockResolvedValue(null),
  },
  planejamentosApi: { listarPorPaciente: vi.fn().mockResolvedValue([]) },
  catalogosApi: {
    buscarPorId: vi.fn().mockResolvedValue({}),
    list: vi.fn().mockResolvedValue([]),
  },
  pacientesGaleriaApi: { upload: vi.fn() },
}));

// O canvas real depende de zoom e ponteiro; aqui basta um botão que marca um ponto e um contador.
vi.mock('./FotoVistaCanvas.jsx', () => ({
  FotoVistaCanvasCore: ({ onAddPonto, pontosVista }) => {
    const total = (pontosVista || []).reduce((acc, g) => acc + (g?.pontos?.length || 0), 0);
    return (
      <div>
        <button type="button" onClick={() => onAddPonto('frontal', { posX: 40 + total, posY: 50 })}>
          marcar ponto
        </button>
        <output data-testid="pontos-na-tela">{total}</output>
      </div>
    );
  },
}));

if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
}
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const PACIENTE = '11111111-1111-4111-8111-111111111111';
const FOTO_1 = '22222222-2222-4222-8222-222222222222';
const FOTO_2 = '33333333-3333-4333-8333-333333333333';
const CATALOGO = '44444444-4444-4444-8444-444444444444';

const fotoBase = (id) => ({ id, fotoId: id, url: `blob:http://localhost/${id}`, cleanUrl: `blob:http://localhost/${id}` });

// Espelha o pai real: ao receber o "salvo", troca a foto da lista pela versão com os pontos gravados.
function Pai({ fotosIniciais = [fotoBase(FOTO_1)], onClose = () => {}, onSaved = () => {} }) {
  const [photos, setPhotos] = useState(fotosIniciais);
  const [idx, setIdx] = useState(0);
  return (
    <MapeamentoFullscreenOverlay
      open
      scope="procedure"
      photos={photos}
      editingIndex={idx}
      setEditingIndex={setIdx}
      pacienteId={PACIENTE}
      procedimentosIniciais={[{ id: CATALOGO, nome: 'Toxina', corHex: '#8b5cf6' }]}
      onClose={onClose}
      onAnnotatedCaptureSaved={(dados) => {
        onSaved(dados);
        setPhotos((prev) =>
          prev.map((ph, i) =>
            i === dados.index ? { ...ph, pontos: dados.pontos, mapaOverlay: dados.mapaOverlay, mapaId: dados.mapaId } : ph,
          ),
        );
      }}
    />
  );
}

function adiado() {
  let resolver;
  let rejeitar;
  const promessa = new Promise((res, rej) => {
    resolver = res;
    rejeitar = rej;
  });
  return { promessa, resolver, rejeitar };
}

const marcarPonto = () => fireEvent.click(screen.getByRole('button', { name: 'marcar ponto' }));
const pontosNaTela = () => Number(screen.getByTestId('pontos-na-tela').textContent);
const marcacoesDaChamada = (n) => mapasApi.salvar.mock.calls[n][0].marcacoes.length;
const ESPERA = { timeout: 4000 };

describe('MapeamentoFullscreenOverlay: falha ao salvar e ponto marcado durante o envio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mapasApi.salvar.mockReset();
    mapasApi.salvar.mockResolvedValue({ id: 'mapa-1' });
  });

  it('falha ao salvar: avisa, mostra "Não salvo", não fecha e não diz ao pai que salvou', async () => {
    mapasApi.salvar.mockRejectedValue(new Error('rede caiu'));
    const onClose = vi.fn();
    const onSaved = vi.fn();
    render(<Pai onClose={onClose} onSaved={onSaved} />);

    marcarPonto();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar anotação' }));

    await waitFor(() => expect(toastSpies.error).toHaveBeenCalled(), ESPERA);
    expect(toastSpies.error.mock.calls[0][0]).toMatch(/Não foi possível salvar o mapa/);
    expect(await screen.findByText('Não salvo')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(pontosNaTela()).toBe(1);
  });

  it('depois da falha, Fechar pergunta; "Sair sem salvar" fecha e "Tentar salvar de novo" grava e fecha', async () => {
    mapasApi.salvar.mockRejectedValue(new Error('rede caiu'));
    const onClose = vi.fn();
    render(<Pai onClose={onClose} />);

    marcarPonto();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar anotação' }));
    await screen.findByText('Não salvo', {}, ESPERA);

    fireEvent.click(screen.getByTitle('Fechar tela cheia (Esc)', { selector: 'button:not(.w-full)' }));
    expect(await screen.findByText('O mapa não foi salvo')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    mapasApi.salvar.mockResolvedValue({ id: 'mapa-1' });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar salvar de novo' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), ESPERA);
    expect(marcacoesDaChamada(mapasApi.salvar.mock.calls.length - 1)).toBe(1);
  });

  it('"Sair sem salvar" fecha sem nova tentativa de gravação', async () => {
    mapasApi.salvar.mockRejectedValue(new Error('rede caiu'));
    const onClose = vi.fn();
    render(<Pai onClose={onClose} />);

    marcarPonto();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar anotação' }));
    await screen.findByText('Não salvo', {}, ESPERA);
    const tentativas = mapasApi.salvar.mock.calls.length;

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(await screen.findByRole('button', { name: 'Sair sem salvar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mapasApi.salvar.mock.calls.length).toBe(tentativas);
  });

  it('salvamento automático que falha avisa uma vez só e some quando volta a gravar', async () => {
    mapasApi.salvar.mockRejectedValue(new Error('rede caiu'));
    render(<Pai />);

    marcarPonto();
    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalledTimes(1), ESPERA);
    await screen.findByText('Não salvo', {}, ESPERA);
    marcarPonto();
    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalledTimes(2), ESPERA);
    await screen.findByText('Não salvo', {}, ESPERA);
    expect(toastSpies.error).toHaveBeenCalledTimes(1);

    mapasApi.salvar.mockResolvedValue({ id: 'mapa-1' });
    marcarPonto();
    await waitFor(() => expect(screen.queryByText('Não salvo')).toBeNull(), ESPERA);
    expect(marcacoesDaChamada(mapasApi.salvar.mock.calls.length - 1)).toBe(3);
    expect(toastSpies.success).toHaveBeenCalledWith('Mapa salvo.');
    expect(pontosNaTela()).toBe(3);
  });

  it('depois da falha tenta de novo sozinho e grava quando a rede volta', async () => {
    mapasApi.salvar.mockRejectedValueOnce(new Error('rede caiu'));
    render(<Pai />);

    marcarPonto();
    await screen.findByText('Não salvo', {}, ESPERA);
    expect(mapasApi.salvar).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(screen.queryByText('Não salvo')).toBeNull(), { timeout: 8000 });
    expect(mapasApi.salvar).toHaveBeenCalledTimes(2);
    expect(marcacoesDaChamada(1)).toBe(1);
    expect(pontosNaTela()).toBe(1);
  }, 12000);

  it('ponto marcado enquanto o envio anterior ainda vai não some da tela e é gravado', async () => {
    const primeiro = adiado();
    mapasApi.salvar.mockReturnValueOnce(primeiro.promessa);
    render(<Pai />);

    marcarPonto();
    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalledTimes(1), ESPERA);
    expect(marcacoesDaChamada(0)).toBe(1);

    marcarPonto(); // durante o envio do primeiro
    expect(pontosNaTela()).toBe(2);
    await act(async () => {
      primeiro.resolver({ id: 'mapa-1' });
    });

    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalledTimes(2), ESPERA);
    expect(marcacoesDaChamada(1)).toBe(2);
    expect(pontosNaTela()).toBe(2);
  });

  it('"Fechar tela cheia" do menu lateral grava a alteração pendente antes de sair', async () => {
    const onClose = vi.fn();
    render(<Pai onClose={onClose} />);

    marcarPonto();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu de ferramentas' }));
    fireEvent.click(await screen.findByText('Fechar tela cheia'));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), ESPERA);
    expect(mapasApi.salvar).toHaveBeenCalled();
    expect(marcacoesDaChamada(0)).toBe(1);
  });

  it('ponto marcado durante o "Salvar Foto" é gravado antes de a tela fechar', async () => {
    const primeiro = adiado();
    mapasApi.salvar.mockReturnValueOnce(primeiro.promessa);
    const onClose = vi.fn();
    render(<Pai onClose={onClose} />);

    marcarPonto();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar anotação' }));
    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalledTimes(1), ESPERA);

    marcarPonto();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      primeiro.resolver({ id: 'mapa-1' });
    });

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), ESPERA);
    expect(marcacoesDaChamada(mapasApi.salvar.mock.calls.length - 1)).toBe(2);
  });

  it('trocar de foto com gravação falhando mantém a foto e as marcações', async () => {
    mapasApi.salvar.mockRejectedValue(new Error('rede caiu'));
    render(<Pai fotosIniciais={[fotoBase(FOTO_1), fotoBase(FOTO_2)]} />);

    marcarPonto();
    fireEvent.click(screen.getByTitle('Foto 2'));

    await waitFor(() => expect(toastSpies.error).toHaveBeenCalled(), ESPERA);
    expect(pontosNaTela()).toBe(1);
    expect(screen.getByTitle('Foto 1').className).toMatch(/border-teal-500/);

    mapasApi.salvar.mockResolvedValue({ id: 'mapa-1' });
    fireEvent.click(screen.getByTitle('Foto 2'));
    await waitFor(() => expect(screen.getByTitle('Foto 2').className).toMatch(/border-teal-500/), ESPERA);
    await waitFor(() => expect(pontosNaTela()).toBe(0), ESPERA);
  });
});
