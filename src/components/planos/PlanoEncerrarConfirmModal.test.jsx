import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanoEncerrarConfirmModal } from './PlanoEncerrarConfirmModal.jsx';
import { motivosCancelamentoApi, planejamentosApi } from '../../services/api.js';
import { invalidateMotivosCancelamentoCache } from '../../utils/agendaCancelamentoMotivo.js';

vi.mock('../../services/api.js', () => ({
  planejamentosApi: { agendamentosFuturos: vi.fn() },
  motivosCancelamentoApi: { listar: vi.fn() },
}));

describe('PlanoEncerrarConfirmModal', () => {
  afterEach(cleanup);

  it('não renderiza quando open=false', () => {
    const { container } = render(
      <PlanoEncerrarConfirmModal open={false} onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('exibe nota discreta quando agendamentosFuturosCount=0', () => {
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={0}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Cancelar plano?' })).toBeTruthy();
    expect(
      screen.getByText(/O plano deixará de estar ativo e o tratamento será interrompido/i),
    ).toBeTruthy();
    expect(
      screen.getByText('Agendamentos existentes na Agenda não são cancelados automaticamente.'),
    ).toBeTruthy();
    expect(screen.queryByText(/vinculado/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Manter plano' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar plano' })).toBeTruthy();
  });

  it('exibe alerta âmbar no singular quando agendamentosFuturosCount=1', () => {
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={1}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    const alerta = screen.getByText(
      '1 agendamento futuro vinculado não será cancelado automaticamente. Se necessário, cancele-o na Agenda.',
    );
    expect(alerta.className).toContain('bg-amber-50');
    expect(alerta.className).toContain('border-amber-200');
  });

  it('exibe alerta âmbar no plural quando agendamentosFuturosCount>1', () => {
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={3}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    const alerta = screen.getByText(
      '3 agendamentos futuros vinculados não serão cancelados automaticamente. Se necessário, cancele-os na Agenda.',
    );
    expect(alerta.className).toContain('bg-amber-50');
  });

  it('aciona onCancel em Manter plano, Fechar, Escape e backdrop, e onConfirm em Cancelar plano', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <PlanoEncerrarConfirmModal
        open
        agendamentosFuturosCount={2}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Manter plano' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onCancel).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(3);

    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onCancel).toHaveBeenCalledTimes(4);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar plano' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('PlanoEncerrarConfirmModal · cancelar junto os agendamentos', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    invalidateMotivosCancelamentoCache();
  });

  const caixa = () => screen.queryByRole('checkbox');
  const botaoCancelar = () => screen.getByRole('button', { name: 'Cancelar plano' });

  async function abrir(futuros, props = {}) {
    if (futuros instanceof Error) planejamentosApi.agendamentosFuturos.mockRejectedValue(futuros);
    else
      planejamentosApi.agendamentosFuturos.mockResolvedValue({
        cancelaveis: 0, emAtendimento: 0, compartilhados: 0, deOutroProfissional: 0, ...futuros,
      });
    motivosCancelamentoApi.listar.mockResolvedValue([
      { motivoCancelamentoId: 'm-1', codigo: 'paciente_desistiu', nome: 'Paciente desistiu' },
      { motivoCancelamentoId: 'm-2', codigo: 'outro', nome: 'Outro' },
    ]);
    const onConfirm = vi.fn();
    render(
      <PlanoEncerrarConfirmModal
        open
        planoId="pl-1"
        podeCancelarAgendamentos
        agendamentosFuturosCount={2}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        {...props}
      />,
    );
    await act(async () => {});
    return onConfirm;
  }

  it('nasce desmarcada e, sem marcar, confirma só o plano', async () => {
    const onConfirm = await abrir({ cancelaveis: 3 });
    expect(screen.getByLabelText('Cancelar também os 3 agendamentos futuros vinculados').checked).toBe(false);
    expect(screen.queryByLabelText('Motivo do cancelamento')).toBeNull();
    fireEvent.click(botaoCancelar());
    expect(onConfirm).toHaveBeenCalledWith();
  });

  it('marcada, exige motivo; "Outro" exige o texto', async () => {
    const onConfirm = await abrir({ cancelaveis: 1 });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Cancelar também o agendamento futuro vinculado'));
    });
    expect(botaoCancelar().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Motivo do cancelamento'), { target: { value: 'm-2' } });
    expect(botaoCancelar().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Descreva o motivo'), { target: { value: ' Mudou de cidade ' } });
    fireEvent.click(botaoCancelar());
    expect(onConfirm).toHaveBeenLastCalledWith({
      motivoCancelamentoId: 'm-2', motivoCancelamentoTexto: 'Mudou de cidade',
    });

    fireEvent.change(screen.getByLabelText('Motivo do cancelamento'), { target: { value: 'm-1' } });
    fireEvent.click(botaoCancelar());
    expect(onConfirm).toHaveBeenLastCalledWith({ motivoCancelamentoId: 'm-1' });
  });

  it('avisa quais ficam na Agenda e por quê', async () => {
    await abrir({ cancelaveis: 2, emAtendimento: 1, compartilhados: 2 });
    expect(
      screen.getByText(
        '3 continuam na Agenda: 1 em atendimento, 2 na mesma sessão de procedimentos fora do plano.',
      ),
    ).toBeTruthy();
  });

  it('sem nenhum cancelável, só avisa', async () => {
    await abrir({ emAtendimento: 1 });
    expect(caixa()).toBeNull();
    expect(screen.getByText('1 continua na Agenda: em atendimento.')).toBeTruthy();
  });

  it('se a conferência falhar ou faltar permissão, fica a janela de antes', async () => {
    await abrir(new Error('404'));
    expect(caixa()).toBeNull();
    expect(screen.getByText(/2 agendamentos futuros vinculados não serão cancelados/)).toBeTruthy();
    cleanup();
    planejamentosApi.agendamentosFuturos.mockClear();
    await abrir({ cancelaveis: 2 }, { podeCancelarAgendamentos: false });
    expect(caixa()).toBeNull();
    expect(planejamentosApi.agendamentosFuturos).not.toHaveBeenCalled();
  });

  it('motivos que não carregam deixam o plano cancelável sem a opção', async () => {
    await abrir({ cancelaveis: 2 });
    motivosCancelamentoApi.listar.mockRejectedValue(new Error('rede'));
    await act(async () => {
      fireEvent.click(caixa());
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(botaoCancelar().disabled).toBe(true);
    fireEvent.click(caixa());
    expect(botaoCancelar().disabled).toBe(false);
  });
});
