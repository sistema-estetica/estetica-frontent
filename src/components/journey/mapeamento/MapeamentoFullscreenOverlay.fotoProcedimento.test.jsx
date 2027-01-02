import React from 'react';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { MapeamentoFullscreenOverlay } from './MapeamentoFullscreenOverlay.jsx';
import { garantirProcedimentosNoPlano } from '../../../utils/sincronizarProcedimentosPlanoAgenda.js';
import { mapasApi } from '../../../services/api.js';

const BOTOX = '11111111-1111-4111-8111-111111111111';
const BIO = '22222222-2222-4222-8222-222222222222';
const PAC = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOTO = '33333333-3333-4333-8333-333333333333';
const botox = { nomeProcedimentoCatalogoId: BOTOX, nomeProcedimento: 'Toxina Botulínica' };
const bio = { nomeProcedimentoCatalogoId: BIO, nomeProcedimento: 'Bioestimulador' };
const ponto = (cat, localId) => ({ localId, catalogoProcedimentoSaudeId: cat, posX: 10, posY: 10, quantidade: 1 });

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock('../../../contexts/useToast.js', () => {
  const toast = { info: vi.fn(), warning: vi.fn(), error: vi.fn() };
  return { useToast: () => toast };
});
vi.mock('../../../hooks/useMediaQuery.js', () => ({ useMediaQuery: () => true }));
vi.mock('../../../hooks/useCatalogoMapeamentoOptions.js', () => ({
  useCatalogoMapeamentoOptions: () => ({ options: [], loading: false }),
}));
vi.mock('./mapeamentoFullscreenSidebarStorage.js', () => ({
  persistSidebarCollapsed: vi.fn(),
  readStoredSidebarCollapsed: () => false,
}));
vi.mock('../../../utils/sincronizarProcedimentosPlanoAgenda.js', () => ({ garantirProcedimentosNoPlano: vi.fn() }));
vi.mock('../../../services/api.js', () => ({
  authHeadersForFetch: () => ({}),
  catalogosApi: { list: vi.fn().mockResolvedValue([]) },
  planejamentosApi: {
    listarPorPaciente: vi.fn().mockResolvedValue([
      {
        id: 'plano-1',
        statusCodigo: 'ativo',
        itens: [{ id: 'item-1', catalogoProcedimentoSaudeId: '22222222-2222-4222-8222-222222222222', catalogoNome: 'Bioestimulador' }],
      },
    ]),
  },
  mapasApi: {
    salvar: vi.fn().mockResolvedValue({ id: 'mapa-1' }),
    limparPorFotoGaleria: vi.fn().mockResolvedValue({}),
  },
  pacientesGaleriaApi: { fetchArquivoBlob: vi.fn() },
}));

const foto = (extra = {}) => ({ url: 'blob:foto', meta: { fotoId: FOTO }, ...extra });

function Editor(props) {
  const photos = props.photos || [foto()];
  return (
    <MapeamentoFullscreenOverlay
      open
      scope="procedure"
      hideProcedimentoPicker
      pacienteId={PAC}
      photos={photos}
      foto={photos[props.editingIndex || 0]}
      onClose={vi.fn()}
      {...props}
    />
  );
}
const abrir = async (props) => {
  const r = render(<Editor {...props} />);
  await act(async () => {});
  return r;
};

describe('Editor da foto do procedimento (Antes/Depois/Produto)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sem procedimento: abre só para ver, com aviso e sem o item "Procedimento"', async () => {
    await abrir({ procedimentosIniciais: [] });
    expect(screen.getByTestId('foto-somente-ver-aviso')).toHaveTextContent('Selecione um procedimento para anotar');
    expect(screen.queryByText('Procedimentos no Mapa')).toBeNull();
    expect(screen.queryByText('Procedimento')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Salvar anotação' })).toBeNull();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.click(screen.getByText('Fechar'));
    expect(mapasApi.salvar).not.toHaveBeenCalled();
    expect(mapasApi.limparPorFotoGaleria).not.toHaveBeenCalled();
  });

  it('termo pendente: só para ver, com atalho; assinado, vira edição sem reabrir', async () => {
    const onIrParaTermosGate = vi.fn();
    const r = await abrir({ procedimentosIniciais: [], execucaoBloqueadaPorTermos: true, onIrParaTermosGate });
    expect(screen.getByTestId('foto-somente-ver-aviso')).toHaveTextContent('Assine o termo obrigatório');
    fireEvent.click(screen.getByRole('button', { name: 'Assinar termo' }));
    expect(onIrParaTermosGate).toHaveBeenCalledTimes(1);
    const lista = [botox];
    r.rerender(<Editor procedimentosIniciais={lista} />);
    expect(screen.queryByTestId('foto-somente-ver-aviso')).toBeNull();
    expect(screen.getByTitle('Toxina Botulínica')).toBeInTheDocument();
  });

  it('só os procedimentos da consulta: sem catálogo, sem os do plano e sem criar item no plano ao salvar', async () => {
    const photos = [foto({ pontos: [ponto(BOTOX, 'p1')] })];
    await abrir({ photos, procedimentosIniciais: [botox] });
    expect(screen.getByTitle('Toxina Botulínica')).toBeInTheDocument();
    expect(screen.queryByText('+ Adicionar ao Plano')).toBeNull();
    expect(screen.queryByText('Do Plano Ativo')).toBeNull();
    expect(screen.queryByText('Bioestimulador')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar anotação' }));
    });
    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalledTimes(1));
    expect(mapasApi.salvar.mock.calls[0][0].procedimentos.map((p) => p.catalogoProcedimentoSaudeId)).toEqual([BOTOX]);
    expect(garantirProcedimentosNoPlano).not.toHaveBeenCalled();
  });

  it('trocar para foto que só tem um dos procedimentos mantém os outros da consulta na lista', async () => {
    const mapa = { mapaId: 'm1', pontos: [ponto(BOTOX, 'p1')], procedimentos: [{ catalogoProcedimentoSaudeId: BOTOX, catalogoNome: 'Toxina Botulínica' }] };
    const photos = [foto(), { url: 'blob:2', meta: { fotoId: 'f2' }, mapaOverlay: mapa }];
    const lista = [botox, bio];
    const r = await abrir({ photos, procedimentosIniciais: lista, editingIndex: 0 });
    r.rerender(<Editor photos={photos} procedimentosIniciais={lista} editingIndex={1} />);
    expect(screen.getByTitle('Toxina Botulínica')).toBeInTheDocument();
    expect(screen.getByTitle('Bioestimulador')).toBeInTheDocument();
  });

  it('procedimento que saiu da consulta com ponto na foto fica marcado, pode ser apagado e não mistura pontos', async () => {
    const mapa = {
      mapaId: 'm1',
      pontos: [ponto(BOTOX, 'p1'), ponto(BIO, 'p2')],
      procedimentos: [
        { catalogoProcedimentoSaudeId: BIO, catalogoNome: 'Bioestimulador' },
        { catalogoProcedimentoSaudeId: BOTOX, catalogoNome: 'Toxina Botulínica' },
      ],
    };
    await abrir({ photos: [foto({ mapaOverlay: mapa })], procedimentosIniciais: [botox] });
    expect(screen.getByText('Fora da consulta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover Toxina Botulínica' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Bioestimulador' }));
    const dialogo = await screen.findByRole('dialog');
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: /Apagar/i }));
    });
    expect(screen.queryByText('Fora da consulta')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar anotação' }));
    });
    await waitFor(() => expect(mapasApi.salvar).toHaveBeenCalled());
    const { marcacoes, procedimentos } = mapasApi.salvar.mock.calls[0][0];
    expect(marcacoes.map((m) => m.catalogoProcedimentoSaudeId)).toEqual([BOTOX]);
    expect(procedimentos).toHaveLength(1);
  });

  it('Avaliação continua com "+ Adicionar ao Plano" e os itens do plano', async () => {
    await abrir({ scope: 'evaluation', hideProcedimentoPicker: false, procedimentosIniciais: [] });
    expect(screen.getByText('+ Adicionar ao Plano')).toBeInTheDocument();
    expect(await screen.findByText('Do Plano Ativo')).toBeInTheDocument();
    expect(screen.queryByTestId('foto-somente-ver-aviso')).toBeNull();
  });
});
