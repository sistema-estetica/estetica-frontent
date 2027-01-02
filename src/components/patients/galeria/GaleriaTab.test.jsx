import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

vi.mock('./FotoGaleria.jsx', () => ({ FotoGaleria: ({ foto }) => <span data-testid="foto">{foto.id}</span> }));
vi.mock('../../../services/api.js', () => ({
  planejamentosApi: {
    listarPorPaciente: vi.fn(async () => [{ planejamentoId: 'p1', observacao: 'Rejuvenescimento', statusCodigo: 'ativo' }]),
  },
  pacientesGaleriaApi: {
    fetchArquivoBlob: vi.fn(() => new Promise(() => {})),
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
  it('sem botão "Filtros": origem, tipo e procedimentos ficam à vista, como menus, e filtram', () => {
    montar();
    expect(screen.queryByRole('button', { name: /^Filtros/ })).not.toBeInTheDocument();
    expect(document.getElementById('galeria-origem')).toHaveTextContent('Origem');
    fireEvent.click(document.getElementById('galeria-tipo'));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /^Antes/ }));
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

  it('origem é um menu (como Plano e Período): Avaliação mostra só o mapa de avaliação, com os pontos no selo', () => {
    montar();
    fireEvent.click(document.getElementById('galeria-origem'));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /^Avaliação/ }));
    expect(document.getElementById('galeria-origem')).toHaveTextContent('Avaliação');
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

  it('retorno: foto comum de um procedimento de retorno entra no filtro Retorno', () => {
    montar({ itens: [...itens, { id: 'r', serverId: 'r', categoria: 'depois', dataReferencia: '2026-12-01', nomeProcedimento: 'Toxina', procedimentoFeitoId: 'pf2', procedimentoFeitoOrigemId: 'pf1' }] });
    fireEvent.click(document.getElementById('galeria-origem'));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /^Retorno/ }));
    expect(screen.queryAllByTestId('foto').map((f) => f.textContent)).toContain('r');
    expect(naGrade()).toEqual([]);
  });

  it('dia com foto do plano e foto fora dele: o cabeçalho mostra só o plano e a foto de fora leva a marca', async () => {
    montar({ itens: [...itens, { id: 'x', serverId: 'x', categoria: 'depois', dataReferencia: '2026-11-20', nomeProcedimento: 'Toxina' }] });
    expect(screen.getByText('Fora do plano')).toBeInTheDocument();
    // o dia do mapa de avaliação não tem foto de plano: ali o cabeçalho continua dizendo "Sem plano"
    expect(screen.getAllByText('Sem plano')).toHaveLength(1);
  });

  it('as contas batem: toda foto cai em um tipo e em uma origem, e as opções somam o total', () => {
    const extras = [
      { id: 'pe', serverId: 'pe', categoria: 'produto_etiqueta', dataReferencia: '2026-11-20', nomeProcedimento: 'Toxina' },
      { id: 'mo', serverId: 'mo', categoria: 'modelo', dataReferencia: '2026-11-20', nomeProcedimento: 'Toxina' },
      { id: 'av', serverId: 'av', categoria: 'avaliacao', dataReferencia: '2026-10-01' },
      { id: 'so', serverId: 'so', categoria: 'outro', dataReferencia: '2026-09-01' },
    ];
    montar({ itens: [...itens, ...extras] });
    const soma = (id) => {
      fireEvent.click(document.getElementById(id));
      const ns = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => Number(o.textContent.match(/(\d+)\D*$/)?.[1]));
      fireEvent.keyDown(document, { key: 'Escape' });
      return { total: ns[0], partes: ns.slice(1).reduce((a, b) => a + b, 0) };
    };
    expect(soma('galeria-tipo')).toEqual({ total: 7, partes: 7 });
    expect(soma('galeria-origem')).toEqual({ total: 7, partes: 7 });
    fireEvent.click(document.getElementById('galeria-tipo'));
    expect(within(screen.getByRole('listbox')).getByRole('option', { name: /Produto \/ etiqueta/ })).toBeInTheDocument();
  });

  it('noPainel={true}: usa grade responsiva do painel (grid-cols-2 + painel-sm:grid-cols-3) e dropdown absoluto em MenuProcedimentos sem max-sm:fixed', () => {
    montar({ noPainel: true });
    const botaoFoto = screen.getByRole('button', { name: /^Antes ·/ });
    const grade = botaoFoto.parentElement;
    expect(grade.className).toContain('grid-cols-2');
    expect(grade.className).toContain('painel-sm:grid-cols-3');
    expect(grade.className).not.toContain('md:grid-cols-4');

    const cardComparacao = screen.getByRole('button', { name: /Toxina.*01\/11.*20\/11/i });
    expect(cardComparacao.parentElement.className).toContain('grid-cols-1');
    expect(cardComparacao.parentElement.className).toContain('painel-sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]');
    expect(cardComparacao.className).not.toContain('max-sm:flex-col');

    fireEvent.click(document.getElementById('galeria-procedimentos'));
    const listbox = screen.getByRole('listbox', { name: /Procedimentos/ });
    const painelMenu = listbox.parentElement;
    expect(painelMenu.className).toContain('absolute');
    expect(painelMenu.className).not.toContain('max-sm:fixed');
    expect(screen.queryByRole('button', { name: 'Pronto' })).not.toBeInTheDocument();
  });

  it('GaleriaComparar e GaleriaExportar renderizam via portal diretamente em document.body (fora do container do painel)', () => {
    const { container } = montar({ noPainel: true });

    fireEvent.click(screen.getByRole('button', { name: /Toxina.*01\/11.*20\/11/i }));
    const dialogComparar = screen.getByRole('dialog', { name: 'Comparar fotos' });
    expect(dialogComparar.parentElement).toBe(document.body);
    expect(container.contains(dialogComparar)).toBe(false);

    fireEvent.click(within(dialogComparar).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog', { name: 'Comparar fotos' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Mapa de avaliação ·/ }));
    const visor = screen.getByRole('dialog', { name: 'Visualizador de mapa' });
    fireEvent.click(within(visor).getByTitle("Baixar com marca d'água"));
    const dialogExportar = screen.getByRole('dialog', { name: "Baixar imagem com marca d'água" });
    expect(dialogExportar.parentElement).toBe(document.body);
    expect(container.contains(dialogExportar)).toBe(false);
  });

  it('trocar o Antes por uma foto mais nova reordena: a mais antiga fica no Antes', () => {
    montar({ itens: [...itens, { id: 'novissima', serverId: 'novissima', categoria: 'depois', dataReferencia: '2026-12-01', nomeProcedimento: 'Toxina' }] });
    fireEvent.click(screen.getByRole('button', { name: /Toxina.*01\/11.*20\/11/i }));
    const ids = () => ['quadro-antes', 'quadro-depois'].map((q) => within(screen.getByTestId(q)).getByTestId('foto').textContent);
    const [, depois] = ids();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar a foto do antes' }));
    const folha = screen.getByRole('dialog', { name: 'Trocar a foto do antes' });
    fireEvent.click(within(folha).getByRole('button', { name: /01\/12\/2026/ }));
    expect(ids()).toEqual([depois, 'novissima']);
  });
});
