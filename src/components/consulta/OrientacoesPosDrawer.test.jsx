import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { OrientacoesPosDrawer } from './OrientacoesPosDrawer.jsx';

const PROTOCOLOS = {
  'cat-1': ['Não deitar por 4 horas', 'Evitar exercícios por 24h'],
  'cat-2': ['Aplicar compressa fria'],
};

const LOTE = [
  { itemId: 'it-1', nomeProcedimento: 'Toxina Botulínica', catalogoProcedimentoSaudeId: 'cat-1' },
  { itemId: 'it-2', nomeProcedimento: 'Preenchimento Labial', catalogoProcedimentoSaudeId: 'cat-2' },
];

describe('OrientacoesPosDrawer', () => {
  it('exibe lista direta numerada (ZERO checkboxes) com pré-visualização do protocolo sem disparar PATCH prematuro', () => {
    const setOrientacoesDoItem = vi.fn();
    render(
      <OrientacoesPosDrawer
        open
        onClose={vi.fn()}
        itensOrientacoes={[
          { itemId: 'it-1', nome: 'Toxina Botulínica', orient: null, legado: false },
          { itemId: 'it-2', nome: 'Preenchimento Labial', orient: null, legado: false },
        ]}
        procedimentosLote={LOTE}
        protocolosPorCatalogo={PROTOCOLOS}
        setOrientacoesDoItem={setOrientacoesDoItem}
        pacienteCpf="123.456.789-01"
        pacienteNome="Maria Silva"
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByText('Não deitar por 4 horas')).toBeInTheDocument();
    expect(screen.getByText('Aplicar compressa fria')).toBeInTheDocument();
    expect(setOrientacoesDoItem).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Concluir revisão/i })).toBeInTheDocument();
  });

  it('permite adicionar, remover e restaurar padrão disparando setOrientacoesDoItem', async () => {
    const user = userEvent.setup();
    const setOrientacoesDoItem = vi.fn();

    const { rerender } = render(
      <OrientacoesPosDrawer
        open
        onClose={vi.fn()}
        itensOrientacoes={[
          { itemId: 'it-1', nome: 'Toxina Botulínica', orient: null, legado: false },
        ]}
        procedimentosLote={[LOTE[0]]}
        protocolosPorCatalogo={PROTOCOLOS}
        setOrientacoesDoItem={setOrientacoesDoItem}
        pacienteCpf="12345678901"
      />,
    );

    // Adicionar item pontual
    const input = screen.getByPlaceholderText(/Adicionar cuidado pontual/i);
    await user.type(input, 'Evitar sauna por 48h');
    await user.click(screen.getByRole('button', { name: /Adicionar/i }));

    expect(setOrientacoesDoItem).toHaveBeenCalledWith(0, [
      { descricao: 'Não deitar por 4 horas', checado: true, ordem: 1 },
      { descricao: 'Evitar exercícios por 24h', checado: true, ordem: 2 },
      { descricao: 'Evitar sauna por 48h', checado: true, ordem: 3 },
    ]);

    // Rerender como customizado (orient != null) e testar Remover + Restaurar padrão
    rerender(
      <OrientacoesPosDrawer
        open
        onClose={vi.fn()}
        itensOrientacoes={[
          {
            itemId: 'it-1',
            nome: 'Toxina Botulínica',
            orient: [
              { descricao: 'Não deitar por 4 horas', checado: true, ordem: 1 },
              { descricao: 'Evitar sauna por 48h', checado: true, ordem: 2 },
            ],
            legado: false,
          },
        ]}
        procedimentosLote={[LOTE[0]]}
        protocolosPorCatalogo={PROTOCOLOS}
        setOrientacoesDoItem={setOrientacoesDoItem}
        pacienteCpf="12345678901"
      />,
    );

    await user.click(screen.getByRole('button', { name: /Remover orientação 2/i }));
    expect(setOrientacoesDoItem).toHaveBeenLastCalledWith(0, [
      { descricao: 'Não deitar por 4 horas', checado: true, ordem: 1 },
    ]);

    await user.click(screen.getByRole('button', { name: /Restaurar padrão/i }));
    expect(setOrientacoesDoItem).toHaveBeenLastCalledWith(0, [
      { descricao: 'Não deitar por 4 horas', checado: true, ordem: 1 },
      { descricao: 'Evitar exercícios por 24h', checado: true, ordem: 2 },
    ]);
  });

  it('mostra aviso não-bloqueante sem CPF e fecha com Esc ou Concluir revisão', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <OrientacoesPosDrawer
        open
        onClose={onClose}
        itensOrientacoes={[{ itemId: 'it-1', nome: 'Toxina Botulínica', orient: null, legado: false }]}
        procedimentosLote={[LOTE[0]]}
        protocolosPorCatalogo={PROTOCOLOS}
        setOrientacoesDoItem={vi.fn()}
        pacienteCpf=""
      />,
    );

    expect(screen.getByText(/Paciente sem CPF cadastrado/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Concluir revisão/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
