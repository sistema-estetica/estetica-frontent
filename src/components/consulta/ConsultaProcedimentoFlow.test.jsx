import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { ConsultaProcedimentoFlow } from './ConsultaProcedimentoFlow.jsx';

const step4Props = vi.hoisted(() => ({ ultimo: null }));
vi.mock('../journey/Step4LGPD.jsx', () => ({
  Step4Procedimento: (props) => {
    step4Props.ultimo = props;
    return <div>step4-procedimento</div>;
  },
}));

const baseProps = {
  nomeProcedimento: 'Botox',
  setNomeProcedimento: () => {},
  setNomeProcedimentoCatalogoId: () => {},
  setProcedimentoDoCatalogo: () => {},
  catalogoId: 'cat-1',
  observacoesExecucao: '',
  setObservacoesExecucao: () => {},
  procedureCapturedPhotos: [],
  procedurePhotoMax: 8,
  step4Errors: {},
  setStep4Errors: () => {},
  toast: { error: vi.fn(), success: vi.fn() },
};

describe('ConsultaProcedimentoFlow — prévia de orientações e drawer único', () => {
  it('exibe prévia dos tópicos por procedimento e botão único de rodapé Revisar / Editar Orientações', () => {
    render(
      <ConsultaProcedimentoFlow
        {...baseProps}
        procedimentosLote={[
          { itemId: 'it-1', catalogoProcedimentoSaudeId: 'cat-1', nomeProcedimento: 'Toxina' },
          { itemId: 'it-2', catalogoProcedimentoSaudeId: 'cat-2', nomeProcedimento: 'Preenchimento' },
        ]}
        itensOrientacoes={[
          { itemId: 'it-1', nome: 'Toxina', orient: null, legado: false },
          { itemId: 'it-2', nome: 'Preenchimento', orient: [{ descricao: 'Aplicar gelo', checado: true, ordem: 1 }], legado: false },
        ]}
        protocolosPorCatalogo={{
          'cat-1': ['Não deitar por 4h', 'Evitar academia por 24h'],
        }}
      />,
    );

    expect(screen.getByText('step4-procedimento')).toBeInTheDocument();
    expect(screen.getByText('Prévia das orientações pós-procedimento')).toBeInTheDocument();
    expect(screen.getByText('Toxina')).toBeInTheDocument();
    expect(screen.getByText('Preenchimento')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Revisar \/ Editar Orientações \(3 tópicos\)/i }),
    ).toBeInTheDocument();
  });

  it('abre o OrientacoesPosDrawer localmente quando onOpenOrientacoesDrawer não é passado', () => {
    render(
      <ConsultaProcedimentoFlow
        {...baseProps}
        procedimentosLote={[
          { itemId: 'it-1', catalogoProcedimentoSaudeId: 'cat-1', nomeProcedimento: 'Toxina' },
        ]}
        itensOrientacoes={[{ itemId: 'it-1', nome: 'Toxina', orient: null, legado: false }]}
        protocolosPorCatalogo={{ 'cat-1': ['Não deitar por 4h'] }}
        pacienteCpf="12345678901"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Revisar \/ Editar Orientações \(1 tópico\)/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /Concluir revisão/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('delega abertura para onOpenOrientacoesDrawer quando controlado pelo pai', () => {
    const onOpenOrientacoesDrawer = vi.fn();
    render(
      <ConsultaProcedimentoFlow
        {...baseProps}
        onOpenOrientacoesDrawer={onOpenOrientacoesDrawer}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Revisar \/ Editar Orientações/i }));
    expect(onOpenOrientacoesDrawer).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('omite onProcedureOpenCamera quando execucaoBloqueadaPorTermos está ativo', () => {
    const onProcedureOpenCamera = vi.fn();
    render(
      <ConsultaProcedimentoFlow
        {...baseProps}
        execucaoBloqueadaPorTermos
        onProcedureOpenCamera={onProcedureOpenCamera}
      />,
    );
    expect(step4Props.ultimo.onProcedureOpenCamera).toBeUndefined();
  });
});
