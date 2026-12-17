import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import '@testing-library/jest-dom';
import {
  COPY_ENCERRAR_SEM_TERMO,
  ConsultaEncerrarConfirmModal,
} from './ConsultaEncerrarConfirmModal.jsx';

describe('ConsultaEncerrarConfirmModal', () => {
  it('mostra aviso quando há procedimento sem termo e confirma encerrar', async () => {
    const onConfirm = vi.fn();
    render(
      <ConsultaEncerrarConfirmModal
        open
        message="O que deseja fazer com o atendimento?"
        procedimentoSemTermo
        onCancel={() => {}}
        onConfirm={onConfirm}
      />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(COPY_ENCERRAR_SEM_TERMO)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Finalizar Atendimento' }));
    expect(onConfirm).toHaveBeenCalledWith('finalizar');
  });

  it('não mostra o aviso quando o termo não bloqueia', () => {
    render(
      <ConsultaEncerrarConfirmModal
        open
        message="O que deseja fazer?"
        procedimentoSemTermo={false}
        onCancel={() => {}}
        onConfirm={() => {}}
      />
    );
    expect(screen.queryByText(COPY_ENCERRAR_SEM_TERMO)).not.toBeInTheDocument();
  });

  it('exibe faixa compacta de orientações pós com botão Revisar e aviso não-bloqueante sem CPF mantendo os 3 botões reais', async () => {
    const onRevisar = vi.fn();
    render(
      <ConsultaEncerrarConfirmModal
        open
        message="O que deseja fazer?"
        onCancel={() => {}}
        onConfirm={() => {}}
        orientacoesResumo={{
          blocos: [
            { procedimentoNome: 'Toxina', itens: ['A', 'B'] },
            { procedimentoNome: 'Preenchimento', itens: ['C'] },
          ],
          totalTopicos: 3,
        }}
        onRevisarOrientacoes={onRevisar}
        pacienteSemCpf
      />,
    );

    expect(screen.getByText('Orientações pós prontas')).toBeInTheDocument();
    expect(screen.getByText('Toxina (2) · Preenchimento (1)')).toBeInTheDocument();
    expect(screen.getByText(/Paciente sem CPF cadastrado/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finalizar Atendimento' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Apenas Sair (Manter em andamento)' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Revisar' }));
    expect(onRevisar).toHaveBeenCalledTimes(1);
  });
});
