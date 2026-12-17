/**
 * F4-front: "Sair sem salvar?" ao voltar do módulo Anamnese para o hub.
 * Sem ficha escolhida não há o que digitar na aba (queixa e expectativas moram na Avaliação): volta direto.
 * Com ficha aberta e o "Motivo da consulta" digitado sem sair do campo, o modal abre.
 * (O critério fino do texto não salvo, avaliacaoTemNaoSalvo, é coberto em useAtendimentoServidor.foco.test.jsx.)
 */
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import {
  TIMEOUT,
  assentarMuito,
  clicarBotao,
  esperarEmConsulta,
  iniciarPeloPaciente,
  montarApp,
} from './appConsulta.jsx';
import { campoMotivo, escolherFichaComPerguntas, rotasDaFicha } from './fichaComPerguntas.js';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());


const AVALIACAO_TEXTO = /^\/api\/v1\/atendimentos\/[^/]+\/avaliacao-texto$/;

function rotasDaAvaliacao() {
  const textos = { queixa: null, expectativas: null, observacoesAvaliacao: null, preenchimentoAnamneseId: null };
  return [
    ['PATCH', AVALIACAO_TEXTO, ({ body }) => {
      for (const campo of ['queixa', 'expectativas', 'observacoesAvaliacao']) {
        if (body && Object.hasOwn(body, campo)) textos[campo] = body[campo] === '' ? null : body[campo];
      }
      return { ...textos };
    }],
    ...rotasDaFicha(),
  ];
}

async function abrirAnamnese() {
  await montarApp({ rotas: rotasDaAvaliacao() });
  await iniciarPeloPaciente();
  esperarEmConsulta();
  clicarBotao(/(^|sessões|assinatura)Anamnese/);
  await assentarMuito();
}

describe('F4-front: Sair sem salvar? só com o que não está no servidor', () => {
  afterEach(() => {
    limparAmbienteSnapshot();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('sem ficha escolhida: nada para digitar na aba e Voltar ao hub vai direto, sem o modal', async () => {
    await abrirAnamnese();
    expect(screen.getByText('Escolha uma ficha para preencher')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Descreva o motivo da consulta...')).toBeNull();

    clicarBotao(/Voltar ao hub/);
    await assentarMuito();
    expect(screen.queryByText('Sair sem salvar?')).toBeNull();
    expect(screen.queryByText('Voltar ao hub')).toBeNull();
  }, TIMEOUT);

  it('ficha aberta e motivo digitado sem blur: Voltar ao hub abre o modal', async () => {
    await abrirAnamnese();
    await escolherFichaComPerguntas();
    fireEvent.change(campoMotivo(), { target: { value: 'Rugas na testa' } });

    clicarBotao(/Voltar ao hub/);
    await assentarMuito();
    expect(screen.getByText('Sair sem salvar?')).toBeTruthy();
  }, TIMEOUT);
});
