// Modais da consulta saem em document.body (não dependem de ancestral com transform/overflow)
// e os que podem ficar mais altos que a tela rolam em vez de cortar.
import React, { useRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../lib/supabaseClient.js', async () =>
  (await import('../../test/encerrar/servidorEncerrarFalso.js')).supabaseFalso(),
);

import { ModalEscolhaAssinatura } from '../assinaturas/ModalEscolhaAssinatura.jsx';
import { SignatureFullscreenModal } from '../journey/Step4LGPD.jsx';
import { PontoQuantidadeModal } from '../journey/mapeamento/PontoQuantidadeModal.jsx';
import { EscolherVistaModal } from '../journey/mapeamento/EscolherVistaModal.jsx';
import { GaleriaVistaPickerModal } from '../journey/mapeamento/FotoVistaCanvas.jsx';
import { ConsultaEncerrarConfirmModal } from './ConsultaEncerrarConfirmModal.jsx';

const nada = () => {};

function AssinaturaDoPaciente() {
  const canvasRef = useRef(null);
  const hasStrokeRef = useRef(false);
  return (
    <SignatureFullscreenModal open title="Assinatura do Paciente" onClose={nada} canvasRef={canvasRef} hasStrokeRef={hasStrokeRef} onConfirm={nada} />
  );
}

/** Monta dentro de um painel que prenderia um `fixed` (transform + overflow) e devolve o fundo do modal. */
function montarPreso(ui, titulo) {
  const { container } = render(
    <div data-testid="painel-preso" style={{ transform: 'translateY(0)', overflow: 'hidden' }}>{ui}</div>,
  );
  const fundo = screen.getByText(titulo).closest('.fixed');
  return { container, fundo };
}

const CASOS = [
  ['Como o paciente vai assinar?', <ModalEscolhaAssinatura key="a" open onClose={nada} />, true],
  ['Assinatura do Paciente', <AssinaturaDoPaciente key="b" />, false],
  [
    'Encerrar ou Sair da consulta?',
    <ConsultaEncerrarConfirmModal key="c" open message="O que deseja fazer?" onCancel={nada} onConfirm={nada} procedimentoSemTermo pacienteSemCpf />,
    true,
  ],
  [
    'Quantidade no traço',
    <PontoQuantidadeModal key="d" open modo="traco" procedimentoArmado={{ id: 'c1', nome: 'Toxina' }} onConfirm={nada} onCancel={nada} />,
    true,
  ],
  ['Escolher vista — Rosto', <EscolherVistaModal key="e" open grupo="rosto" onSelectVista={nada} onClose={nada} />, false],
  ['Escolher da galeria', <GaleriaVistaPickerModal key="f" open items={[]} onSelect={nada} onClose={nada} />, false],
];

describe('modais da consulta abrem sobre a janela inteira', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(CASOS)('%s: sai em document.body, fora do painel que o prenderia', (titulo, ui) => {
    const { container, fundo } = montarPreso(ui, titulo);
    expect(fundo).not.toBeNull();
    expect(container.contains(fundo)).toBe(false);
    expect(fundo.parentElement).toBe(document.body);
  });

  it.each(CASOS.filter(([, , rola]) => rola))('%s: em tela baixa o fundo rola em vez de cortar o painel', (titulo, ui) => {
    const { fundo } = montarPreso(ui, titulo);
    expect(fundo.className).toContain('overflow-y-auto');
    expect(fundo.className).not.toContain('items-center');
    const painel = fundo.firstElementChild;
    expect(painel.className).toContain('m-auto');
  });
});
