import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const toastSuccess = vi.fn();
const toastError = vi.fn();
const listarCatalogoMock = vi.fn();
const listarProtocolosMock = vi.fn();
const salvarProtocoloMock = vi.fn();
const removerProtocoloMock = vi.fn();

vi.mock('../../services/api.js', () => ({
  clinicaProcedimentoApi: {
    listar: (...args) => listarCatalogoMock(...args),
  },
  protocolosOrientacaoApi: {
    listar: (...args) => listarProtocolosMock(...args),
    salvar: (...args) => salvarProtocoloMock(...args),
    remover: (...args) => removerProtocoloMock(...args),
  },
  getApiErrorToastMessage: (e, fallback) => e?.message || fallback,
}));

vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError }),
}));

vi.mock('../../hooks/usePapel.js', () => ({
  usePapel: () => ({ hasPerm: () => true, isDono: true, isAdmin: false }),
}));

import { ProtocolosOrientacaoPanel } from './ProtocolosOrientacaoPanel.jsx';

describe('ProtocolosOrientacaoPanel — F7 aviso ao trocar procedimento com alterações não salvas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listarCatalogoMock.mockResolvedValue([
      { catalogoProcedimentoSaudeId: 'cat-a', nomeProcedimento: 'Botox' },
      { catalogoProcedimentoSaudeId: 'cat-b', nomeProcedimento: 'Preenchimento' },
    ]);
    listarProtocolosMock.mockResolvedValue([
      { catalogoProcedimentoSaudeId: 'cat-a', itens: ['Evitar sol por 48h'] },
      { catalogoProcedimentoSaudeId: 'cat-b', itens: ['Aplicar gelo'] },
    ]);
  });

  async function renderCarregado() {
    render(<ProtocolosOrientacaoPanel />);
    await screen.findByRole('heading', { name: 'Botox' });
  }

  it('abre modal ao digitar sem adicionar e clicar em outro procedimento; Continuar editando mantém rascunho', async () => {
    await renderCarregado();

    const input = screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i);
    fireEvent.change(input, { target: { value: 'Não deitar por 4 horas' } });

    fireEvent.click(screen.getByRole('button', { name: /Preenchimento/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText(/Alterações não salvas/i)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar editando' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Botox' })).toBeInTheDocument();
    expect(input.value).toBe('Não deitar por 4 horas');
  });

  it('Descartar alterações troca para o outro procedimento e limpa o rascunho', async () => {
    await renderCarregado();

    const input = screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i);
    fireEvent.change(input, { target: { value: 'Rascunho descartável' } });
    fireEvent.click(screen.getByRole('button', { name: /Preenchimento/i }));

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Descartar alterações' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Preenchimento' })).toBeInTheDocument();
    expect(screen.getByText('Aplicar gelo')).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i).value,
    ).toBe('');
  });

  it('Salvar e trocar inclui novoTexto, bloqueia duplo clique e troca somente após sucesso', async () => {
    let resolverSalvar;
    salvarProtocoloMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolverSalvar = resolve;
        }),
    );

    await renderCarregado();

    const input = screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i);
    fireEvent.change(input, { target: { value: 'Evitar exercício intenso' } });
    fireEvent.click(screen.getByRole('button', { name: /Preenchimento/i }));

    const dialog = screen.getByRole('dialog');
    const btnSalvarTrocar = within(dialog).getByRole('button', { name: 'Salvar e trocar' });
    const btnDescartar = within(dialog).getByRole('button', { name: 'Descartar alterações' });
    const btnContinuar = within(dialog).getByRole('button', { name: 'Continuar editando' });

    fireEvent.click(btnSalvarTrocar);
    fireEvent.click(btnSalvarTrocar);

    expect(salvarProtocoloMock).toHaveBeenCalledTimes(1);
    expect(salvarProtocoloMock).toHaveBeenCalledWith('cat-a', [
      'Evitar sol por 48h',
      'Evitar exercício intenso',
    ]);
    expect(btnSalvarTrocar).toBeDisabled();
    expect(btnDescartar).toBeDisabled();
    expect(btnContinuar).toBeDisabled();

    resolverSalvar({
      itens: ['Evitar sol por 48h', 'Evitar exercício intenso'],
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Preenchimento' })).toBeInTheDocument();
    });
    expect(
      screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i).value,
    ).toBe('');
    expect(toastSuccess).toHaveBeenCalled();
  });

  it('Salvar e trocar mantém no procedimento atual e preserva o texto quando a API falha', async () => {
    salvarProtocoloMock.mockRejectedValueOnce(new Error('Falha ao salvar no servidor'));

    await renderCarregado();

    const input = screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i);
    fireEvent.change(input, { target: { value: 'Não massagear a área' } });
    fireEvent.click(screen.getByRole('button', { name: /Preenchimento/i }));

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar e trocar' }));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('Falha ao salvar no servidor');
    });

    expect(screen.getByRole('heading', { name: 'Botox' })).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i).value,
    ).toBe('Não massagear a área');
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salvar e trocar' })).not.toBeDisabled();
  });

  it('usa grid responsivo em xl, min-w-0 na coluna direita e wrap no campo de novo tópico', async () => {
    const { container } = render(<ProtocolosOrientacaoPanel />);
    await screen.findByRole('heading', { name: 'Botox' });

    const grid = container.querySelector('.grid');
    expect(grid).not.toBeNull();
    expect(grid.className).toContain('xl:grid-cols-[260px_1fr]');
    expect(grid.className).not.toContain('md:grid-cols-[260px_1fr]');

    const painelDireito = grid.children[1];
    expect(painelDireito.className).toContain('min-w-0');

    const input = screen.getByPlaceholderText(/Digite um cuidado pós-procedimento/i);
    expect(input.parentElement.className).toContain('flex-wrap');
    expect(input.parentElement.className).toContain('sm:flex-nowrap');
  });
});
