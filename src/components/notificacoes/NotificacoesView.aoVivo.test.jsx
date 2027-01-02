// Tela de notificações: atualiza sozinha com o aviso e carrega as antigas aos poucos.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { AVISO } from '../../services/avisos/tiposAviso.js';
import NotificacoesView from './NotificacoesView.jsx';

const { api, toast } = vi.hoisted(() => ({
  api: { contarNaoLidas: vi.fn(), listar: vi.fn(), deletar: vi.fn(), limparLidas: vi.fn() },
  toast: { error: vi.fn() },
}));
vi.mock('../../services/api.js', () => ({ notificacoesApi: api }));
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => toast }));
vi.mock('../hooks/useFusoClinica.js', () => ({ useFusoClinica: () => ({ fuso: 'America/Sao_Paulo' }) }));

let banco;
const nova = (id) => ({
  id,
  tipo: 'paciente_confirmou',
  lida: false,
  criadoEm: new Date().toISOString(),
  payload: { pacienteNome: `Pessoa${id}.` },
});
const naTela = () => screen.queryAllByLabelText('Excluir notificação').length;

async function abrir(quantas) {
  banco = Array.from({ length: quantas }, (_, i) => nova(i + 1));
  const canal = criarAvisosFalsos();
  render(<NotificacoesView />, { wrapper: canal.Wrapper });
  await waitFor(() => expect(naTela()).toBeGreaterThan(0));
  return canal;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.contarNaoLidas.mockImplementation(async () => ({ count: banco.length }));
  api.listar.mockImplementation(async ({ page, size }) => ({
    content: banco.slice(page * size, (page + 1) * size),
    last: (page + 1) * size >= banco.length,
  }));
  api.deletar.mockImplementation(async (id) => {
    banco = banco.filter((n) => n.id !== id);
  });
});

describe('NotificacoesView ao vivo', () => {
  it('a notificação que chega aparece sem recarregar, e as já carregadas continuam', async () => {
    const canal = await abrir(40);
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(naTela()).toBe(40));

    banco = [nova(99), ...banco];
    canal.emitirAviso(AVISO.NOTIFICACAO.CRIADA, '99');
    await screen.findByText(/Pessoa99\./);
    expect(naTela()).toBe(41);
  });

  it('falha na releitura mantém a lista', async () => {
    const canal = await abrir(3);
    api.listar.mockRejectedValue(new Error('x'));
    canal.emitirAviso(AVISO.NOTIFICACAO.CRIADA, '9');
    await waitFor(() => expect(api.listar).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(naTela()).toBe(3);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('NotificacoesView em páginas', () => {
  it('30 por vez; o botão some na última página e o filtro avisa que há mais', async () => {
    await abrir(40);
    expect(naTela()).toBe(30);
    expect(screen.getByRole('button', { name: 'Todas (30+)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\(0\+\)/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(naTela()).toBe(40));
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Todas (40)' })).toBeInTheDocument();
  });

  it('depois de excluir, "Carregar mais" não pula nenhuma', async () => {
    await abrir(50);
    for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getAllByLabelText('Excluir notificação')[0]);
    await waitFor(() => expect(banco).toHaveLength(47));
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(naTela()).toBe(47));
    expect(screen.getByText(/Pessoa31\./)).toBeInTheDocument();
  });
});
