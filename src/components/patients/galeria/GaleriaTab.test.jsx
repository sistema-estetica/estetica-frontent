import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

vi.mock('./FotoGaleria.jsx', () => ({ FotoGaleria: ({ foto }) => <span data-testid="foto">{foto.id}</span> }));
vi.mock('../../../services/api.js', () => ({
  planejamentosApi: {
    listarPorPaciente: vi.fn(async () => [{ planejamentoId: 'p1', observacao: 'Rejuvenescimento', statusCodigo: 'ativo' }]),
  },
}));
vi.mock('../../planos/PlanoFotoLightbox.jsx', () => ({
  PlanoFotoLightbox: ({ foto, acoes, onClose }) => (
    <div role="dialog" aria-label="Visualizador de mapa">
      <span>{foto.id}</span>
      {acoes?.(foto)}
      <button type="button" onClick={onClose}>fechar</button>
    </div>
  ),
}));

const { GaleriaTab } = await import('./GaleriaTab.jsx');

const itens = [
  { id: 'a', serverId: 'a', categoria: 'antes', dataReferencia: '2026-11-01', nomeProcedimento: 'Toxina', planejamentoId: 'p1' },
  { id: 'd', serverId: 'd', categoria: 'depois', dataReferencia: '2026-11-20', nomeProcedimento: 'Toxina', planejamentoId: 'p1' },
  {
    id: 'm',
    serverId: 'm',
    categoria: 'mapa',
    dataReferencia: '2026-10-01',
    mapaOverlay: { tipoMapaCodigo: 'avaliacao', procedimentos: [{ catalogoNome: 'Preenchedor', corHex: '#f00' }], marcacoes: [{}, {}] },
  },
];

const montar = (props = {}) =>
  render(
    <GaleriaTab
      pacienteId="p"
      nomePaciente="Ana"
      itens={itens}
      fuso="America/Sao_Paulo"
      hojeIso="2026-12-08"
      clinica={{ nome: 'Clínica Teste' }}
      {...props}
    />,
  );

const naGrade = () => screen.queryAllByTestId('foto').map((f) => f.textContent).filter((t) => ['a', 'd', 'm'].includes(t));

describe('GaleriaTab', () => {
  it('sem botão "Filtros": origem, procedimentos e tipo ficam à vista e filtram', () => {
    montar();
    expect(screen.queryByRole('button', { name: /^Filtros/ })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Origem da foto' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('group', { name: 'Tipo da foto' })).getByRole('button', { name: /^Antes/ }));
    expect(screen.getAllByRole('button', { name: /^Antes ·/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Depois ·/ })).not.toBeInTheDocument();
  });

  it('procedimento aceita vários juntos, num menu só, com etiquetas para tirar um de cada vez', () => {
    montar();
    const abrir = () => fireEvent.click(document.getElementById('galeria-procedimentos'));
    const menu = () => screen.getByRole('listbox', { name: /Procedimentos|Toxina|procedimentos/ });
    abrir();
    fireEvent.click(within(menu()).getByRole('option', { name: /Toxina/ }));
    expect(screen.queryByRole('button', { name: /^Mapa de avaliação ·/ })).not.toBeInTheDocument();
    fireEvent.click(within(menu()).getByRole('option', { name: /Preenchedor/ }));
    expect(within(menu()).getAllByRole('option', { selected: true })).toHaveLength(2);
    expect(screen.getByRole('button', { name: /2 procedimentos/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Mapa de avaliação ·/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Depois ·/ })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    const etiquetas = screen.getByRole('group', { name: 'Procedimentos escolhidos' });
    fireEvent.click(within(etiquetas).getByRole('button', { name: 'Tirar Preenchedor' }));
    expect(screen.queryByRole('button', { name: /^Mapa de avaliação ·/ })).not.toBeInTheDocument();
    expect(document.getElementById('galeria-procedimentos')).toHaveTextContent(/^Toxina/);
  });

  it('busca aparece no menu só quando há mais de 6 procedimentos', () => {
    montar();
    fireEvent.click(document.getElementById('galeria-procedimentos'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: 'Buscar procedimento' })).not.toBeInTheDocument();
  });

  it('origem Avaliações mostra só o mapa de avaliação, com os pontos no selo', () => {
    montar();
    fireEvent.click(within(screen.getByRole('group', { name: 'Origem da foto' })).getByRole('button', { name: /^Avaliações/ }));
    expect(naGrade()).toEqual(['m']);
    expect(screen.getByText('2 pontos')).toBeInTheDocument();
  });

  it('plano aparece com o nome da aba Planos', async () => {
    montar();
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Rejuvenescimento/ }).length).toBeGreaterThan(0));
  });

  it('sem fotos mostra o vazio', () => {
    montar({ itens: [] });
    expect(screen.queryAllByTestId('foto')).toHaveLength(0);
    expect(screen.getByText(/nenhuma foto/i)).toBeInTheDocument();
  });

  it('tocar na foto abre o visualizador de mapa do sistema, com Comparar e Baixar', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: /^Mapa de avaliação ·/ }));
    const visor = screen.getByRole('dialog', { name: 'Visualizador de mapa' });
    expect(within(visor).getByTitle('Comparar com outra foto')).toBeInTheDocument();
    fireEvent.click(within(visor).getByTitle('Comparar com outra foto'));
    expect(screen.queryByRole('dialog', { name: 'Visualizador de mapa' })).not.toBeInTheDocument();
    expect(screen.getByText('Agora escolha a 2ª foto.')).toBeInTheDocument();
  });
});
