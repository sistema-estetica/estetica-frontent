import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { ConsultaProcedimentoFlow } from './ConsultaProcedimentoFlow.jsx';

const props = vi.hoisted(() => ({ s4: null }));
vi.mock('../journey/Step4LGPD.jsx', () => ({
  Step4Procedimento: (p) => {
    props.s4 = p;
    return <div>step4</div>;
  },
}));

let toast;
const base = () => ({
  nomeProcedimento: 'Botox',
  setNomeProcedimento: () => {},
  setNomeProcedimentoCatalogoId: () => {},
  setProcedimentoDoCatalogo: () => {},
  catalogoId: 'cat-1',
  observacoesExecucao: 'obs',
  setObservacoesExecucao: () => {},
  procedureCapturedPhotos: [],
  procedurePhotoMax: 8,
  toast,
});

describe('rede · fluxo do procedimento (caixa-preta)', () => {
  beforeEach(() => {
    toast = { error: vi.fn(), success: vi.fn() };
    props.s4 = null;
  });

  it('repassa ao Step4 os campos esperados', () => {
    render(
      <ConsultaProcedimentoFlow
        {...base()}
        procedimentosLote={[{ itemId: 'i1', nomeProcedimento: 'X' }]}
      />,
    );
    expect(screen.getByText('step4')).toBeInTheDocument();
    expect(props.s4.itemId).toBe('i1');
    expect(props.s4.nomeProcedimento).toBe('X');
    expect(props.s4.observacoesExecucao).toBe('obs');
  });

  it('exibe botão único Revisar / Editar Orientações e abre drawer sem checkboxes', () => {
    const setOrientacoesDoItem = vi.fn();
    render(
      <ConsultaProcedimentoFlow
        {...base()}
        procedimentosLote={[{ itemId: 'i1', catalogoProcedimentoSaudeId: 'cat-1', nomeProcedimento: 'Botox' }]}
        itensOrientacoes={[{ itemId: 'i1', nome: 'Botox', orient: null, legado: false }]}
        protocolosPorCatalogo={{ 'cat-1': ['Evitar sol', 'Não massagear'] }}
        setOrientacoesDoItem={setOrientacoesDoItem}
      />,
    );

    const btn = screen.getByRole('button', { name: /Revisar \/ Editar Orientações \(2 tópicos\)/i });
    fireEvent.click(btn);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(setOrientacoesDoItem).not.toHaveBeenCalled();
  });
});
