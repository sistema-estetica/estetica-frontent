import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('../../../hooks/useMediaQuery.js', () => ({ useMediaQuery: () => true }));
vi.mock('../../../hooks/useCatalogoMapeamentoOptions.js', () => ({
  useCatalogoMapeamentoOptions: () => ({ options: [], loading: false }),
}));

import { MapeamentoFullscreenToolbar } from './MapeamentoFullscreenToolbar.jsx';

function ToolbarHarness({
  procedimentos = [],
  activeProcedimentoId = null,
  initialConfig = { registrarDose: true, dosePadrao: 1, confirmarDose: false, profundidade: '' },
  unidadeMedida,
  onConfigSpy,
}) {
  const [config, setConfig] = useState(initialConfig);
  const handleSetConfig = (updater) => {
    setConfig((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      onConfigSpy?.(next);
      return next;
    });
  };

  return (
    <MapeamentoFullscreenToolbar
      procedimentos={procedimentos}
      activeProcedimentoId={activeProcedimentoId}
      configMarcacao={config}
      setConfigMarcacao={handleSetConfig}
      unidadeMedida={unidadeMedida}
      setModo={() => {}}
      hideProcedimentoPicker
    />
  );
}

describe('MapeamentoFullscreenToolbar — F5 (dose digitável & unidade de sessão) e F6 (empty state sem cor livre)', () => {
  beforeEach(() => {
    window.localStorage?.clear?.();
  });

  it('permite digitar 20 para procedimento em u sem zerar', () => {
    const spy = vi.fn();
    render(
      <ToolbarHarness
        procedimentos={[{ id: 'proc-1', nome: 'Toxina Botulínica', unidadeMedida: 'u' }]}
        activeProcedimentoId="proc-1"
        onConfigSpy={spy}
      />,
    );

    const input = screen.getByLabelText(/Dose do próximo ponto para Toxina Botulínica/i);
    expect(input).toHaveAttribute('inputmode', 'decimal');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(spy.mock.calls.every(([cfg]) => cfg.dosePadrao > 0)).toBe(true);

    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.blur(input);

    expect(input.value).toBe('20');
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ dosePadrao: 20 }));
    expect(spy.mock.calls.every(([cfg]) => cfg.dosePadrao > 0)).toBe(true);
  });

  it('permite digitar 0.5 em ml mantendo estados intermediários ("0", "0.") enquanto focado', () => {
    const spy = vi.fn();
    render(
      <ToolbarHarness
        procedimentos={[{ id: 'proc-2', nome: 'Preenchimento Labial', unidadeMedida: 'ml' }]}
        activeProcedimentoId="proc-2"
        initialConfig={{ registrarDose: true, dosePadrao: 1, confirmarDose: false, profundidade: '' }}
        onConfigSpy={spy}
      />,
    );

    const input = screen.getByLabelText(/Dose do próximo ponto para Preenchimento Labial/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '0' } });
    expect(input.value).toBe('0');
    fireEvent.change(input, { target: { value: '0.' } });
    expect(input.value).toBe('0.');
    fireEvent.change(input, { target: { value: '0.5' } });
    fireEvent.blur(input);

    expect(input.value).toBe('0.5');
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ dosePadrao: 0.5 }));
    expect(spy.mock.calls.every(([cfg]) => cfg.dosePadrao > 0)).toBe(true);
  });

  it('restaura o passo mínimo (>= passoAtual) no onBlur quando o campo fica vazio ou zero', () => {
    const spyMl = vi.fn();
    const { unmount } = render(
      <ToolbarHarness
        procedimentos={[{ id: 'proc-ml', nome: 'Bioestimulador', unidadeMedida: 'ml' }]}
        activeProcedimentoId="proc-ml"
        initialConfig={{ registrarDose: true, dosePadrao: 1, confirmarDose: false, profundidade: '' }}
        onConfigSpy={spyMl}
      />,
    );

    const inputMl = screen.getByLabelText(/Dose do próximo ponto para Bioestimulador/i);
    fireEvent.focus(inputMl);
    fireEvent.change(inputMl, { target: { value: '' } });
    fireEvent.blur(inputMl);

    expect(inputMl.value).toBe('0.1');
    expect(spyMl).toHaveBeenLastCalledWith(expect.objectContaining({ dosePadrao: 0.1 }));
    expect(spyMl.mock.calls.every(([cfg]) => cfg.dosePadrao > 0)).toBe(true);
    unmount();

    const spyUn = vi.fn();
    render(
      <ToolbarHarness
        procedimentos={[{ id: 'proc-un', nome: 'Limpeza de Pele' }]}
        activeProcedimentoId="proc-un"
        initialConfig={{ registrarDose: true, dosePadrao: 2, confirmarDose: false, profundidade: '' }}
        onConfigSpy={spyUn}
      />,
    );

    const inputUn = screen.getByLabelText(/Dose do próximo ponto para Limpeza de Pele/i);
    fireEvent.focus(inputUn);
    fireEvent.change(inputUn, { target: { value: '0' } });
    fireEvent.blur(inputUn);

    expect(inputUn.value).toBe('1');
    expect(spyUn).toHaveBeenLastCalledWith(expect.objectContaining({ dosePadrao: 1 }));
    expect(spyUn.mock.calls.every(([cfg]) => cfg.dosePadrao > 0)).toBe(true);
  });

  it('exibe seletor compacto de unidade de sessão quando o procedimento veio sem unidade_medida (fallback un)', () => {
    const spy = vi.fn();
    render(
      <ToolbarHarness
        procedimentos={[{ id: 'proc-sem-un', nome: 'Skinbooster' }]}
        activeProcedimentoId="proc-sem-un"
        onConfigSpy={spy}
      />,
    );

    const seletor = screen.getByLabelText(/Unidade da sessão para Skinbooster/i);
    expect(seletor.value).toBe('un');
    expect(seletor.getAttribute('title')).toMatch(/lembrada neste aparelho/i);
    expect(screen.getByText(/Unidade lembrada neste aparelho/i)).toBeInTheDocument();

    // Presets iniciais de "un" (1, 2, 3)
    expect(screen.queryByRole('button', { name: '0.1' })).not.toBeInTheDocument();

    // Troca para "ml" na sessão -> presets passam a incluir 0.1 e 0.5, e onBlur vazio restaura 0.1
    fireEvent.change(seletor, { target: { value: 'ml' } });
    expect(seletor.value).toBe('ml');
    expect(screen.getByRole('button', { name: '0.1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '0.5' })).toBeInTheDocument();

    const input = screen.getByLabelText(/Dose do próximo ponto para Skinbooster/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('0.1');
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ dosePadrao: 0.1 }));
  });

  it('sem procedimentos oculta a paleta de cores e remove copy contraditória de anotação/cor livre', () => {
    const { container } = render(<ToolbarHarness procedimentos={[]} />);

    expect(
      screen.getByText('Selecione um procedimento acima para começar a marcar no mapa.'),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/anotação livre/i);
    expect(container.textContent).not.toMatch(/cor livre/i);
    expect(screen.queryByText(/Cor da Marcação/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Paleta de cores/i)).not.toBeInTheDocument();
  });
});
