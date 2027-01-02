import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationBell from './NotificationBell.jsx';
import { criarAvisosFalsos } from '../../test/avisosFalsos.jsx';
import { AVISO } from '../../services/avisos/tiposAviso.js';

vi.mock('../../services/api.js', () => ({
  notificacoesApi: {
    contarNaoLidas: vi.fn(),
    listar: vi.fn(),
    marcarLida: vi.fn(),
    marcarTodasLidas: vi.fn(),
  },
}));

import { notificacoesApi } from '../../services/api.js';

const passar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function montar() {
  const canal = criarAvisosFalsos();
  render(<NotificationBell />, { wrapper: canal.Wrapper });
  return canal;
}

describe('NotificationBell — contagem pelo canal de avisos', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    notificacoesApi.contarNaoLidas.mockResolvedValue({ count: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('busca ao montar e não faz polling', async () => {
    montar();
    await passar(0);
    expect(notificacoesApi.contarNaoLidas).toHaveBeenCalledTimes(1);
    await passar(5 * 60_000);
    expect(notificacoesApi.contarNaoLidas).toHaveBeenCalledTimes(1);
  });

  it.each([AVISO.NOTIFICACAO.CRIADA, AVISO.NOTIFICACAO.ALTERADA])('rebusca a contagem em %s', async (tipo) => {
    const canal = montar();
    await passar(0);
    notificacoesApi.contarNaoLidas.mockResolvedValue({ count: 3 });
    canal.emitirAviso(tipo, 'n-1');
    await passar(300);
    expect(notificacoesApi.contarNaoLidas).toHaveBeenCalledTimes(2);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('10 NOTIFICACAO.CRIADA em 100 ms disparam uma única busca da contagem', async () => {
    const canal = montar();
    await passar(0);
    for (let i = 0; i < 10; i += 1) {
      canal.emitirAviso(AVISO.NOTIFICACAO.CRIADA, `n-${i}`);
      await passar(10);
    }
    await passar(300);
    expect(notificacoesApi.contarNaoLidas).toHaveBeenCalledTimes(2);
  });

  it('avisos de outros módulos não rebuscam', async () => {
    const canal = montar();
    await passar(0);
    canal.emitirAviso(AVISO.AGENDA.CRIADO, 'ag-1');
    await passar(1000);
    expect(notificacoesApi.contarNaoLidas).toHaveBeenCalledTimes(1);
  });
});

describe('NotificationBell — falha ao carregar a lista', () => {
  it('mostra a falha com "Tentar de novo", nunca "Nenhuma notificação"', async () => {
    notificacoesApi.contarNaoLidas.mockResolvedValue({ count: 0 });
    notificacoesApi.listar.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ content: [] });
    montar();
    await act(async () => { screen.getByRole('button', { name: 'Notificações' }).click(); });
    expect(screen.getByText('Não foi possível carregar as notificações')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma notificação')).toBeNull();
    await act(async () => { screen.getByRole('button', { name: 'Tentar de novo' }).click(); });
    expect(screen.getByText('Nenhuma notificação')).toBeInTheDocument();
  });
});

describe('NotificationBell — lista aberta', () => {
  const n = (id, nome) => ({ id, tipo: 'paciente_confirmou', lida: false, criadoEm: new Date().toISOString(), payload: { pacienteNome: nome } });

  beforeEach(() => {
    vi.useFakeTimers();
    notificacoesApi.listar.mockReset();
    notificacoesApi.contarNaoLidas.mockReset().mockResolvedValue({ count: 1 });
  });
  afterEach(() => vi.useRealTimers());

  it('relê a lista quando chega aviso, e a falha da releitura mantém o que está na tela', async () => {
    notificacoesApi.listar.mockResolvedValue({ content: [n('1', 'Ana')] });
    const canal = montar();
    await act(async () => { screen.getByRole('button', { name: 'Notificações' }).click(); });
    expect(screen.getByText(/Ana/)).toBeInTheDocument();

    notificacoesApi.listar.mockResolvedValue({ content: [n('2', 'Bia'), n('1', 'Ana')] });
    canal.emitirAviso(AVISO.NOTIFICACAO.CRIADA, '2');
    await passar(300);
    expect(screen.getByText(/Bia/)).toBeInTheDocument();

    notificacoesApi.listar.mockRejectedValue(new Error('x'));
    canal.emitirAviso(AVISO.NOTIFICACAO.CRIADA, '3');
    await passar(300);
    expect(screen.getByText(/Bia/)).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar as notificações')).toBeNull();
  });

  it('fechado, o aviso não busca a lista', async () => {
    const canal = montar();
    await passar(0);
    canal.emitirAviso(AVISO.NOTIFICACAO.CRIADA, '2');
    await passar(300);
    expect(notificacoesApi.listar).not.toHaveBeenCalled();
  });

  it('abre no primeiro clique, mesmo antes de a lista responder', async () => {
    notificacoesApi.listar.mockReturnValue(new Promise(() => {}));
    montar();
    await passar(0);
    fireEvent.click(screen.getByLabelText(/Notificações/));
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
  });
});
