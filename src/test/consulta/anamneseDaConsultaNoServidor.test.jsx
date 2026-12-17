/**
 * Decisões 4 (avaliação no servidor), lado da tela, depois de a anamnese passar a nascer só de uma ficha:
 * sem ficha escolhida a aba Anamnese não tem queixa nem expectativas, o Concluir fica desligado e nada de anamnese
 * é gravado (a ficha "Consulta Básica" não é mais pedida). Com ficha respondida, o "Motivo da consulta" vai no blur
 * pelo PATCH /atendimentos/{id}/avaliacao-texto e o Concluir grava a ficha: PUT no preenchimento que a consulta já
 * tem, ou um único POST quando não há.
 */
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS } from '../encerrar/cenariosEncerrar.js';
import {
  TIMEOUT,
  assentarMuito,
  clicarBotao,
  escritasDe,
  esperarEmConsulta,
  iniciarPeloPaciente,
  montarApp,
} from './appConsulta.jsx';
import { FICHA_ID, campoMotivo, escolherFichaComPerguntas, responderPergunta, rotasDaFicha } from './fichaComPerguntas.js';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

const PREENCHIMENTO_DO_SERVIDOR = 'b5000000-0000-4000-8000-0000000000a1';
const AVALIACAO_TEXTO = /^\/api\/v1\/atendimentos\/[^/]+\/avaliacao-texto$/;

/**
 * PATCH avaliacao-texto como o servidor: grava os campos presentes. `criaPreenchimento`: a consulta já tem um
 * preenchimento de anamnese e o servidor devolve o id dele; sem isso o id segue nulo.
 */
function rotasDaAvaliacao({ criaPreenchimento = false, pediuBasica = () => {} } = {}) {
  const textos = { queixa: null, expectativas: null, observacoesAvaliacao: null, preenchimentoAnamneseId: null };
  return [
    ['PATCH', AVALIACAO_TEXTO, ({ body }) => {
      for (const campo of ['queixa', 'expectativas', 'observacoesAvaliacao']) {
        if (body && Object.hasOwn(body, campo)) textos[campo] = body[campo] === '' ? null : body[campo];
      }
      if (criaPreenchimento && !textos.preenchimentoAnamneseId && (textos.queixa || textos.expectativas)) {
        textos.preenchimentoAnamneseId = PREENCHIMENTO_DO_SERVIDOR;
      }
      return { ...textos };
    }],
    ['GET', /^\/api\/v1\/anamnese\/fichas\/basica$/, () => {
      pediuBasica();
      return { id: IDS.FICHA_BASICA, nome: 'Consulta Básica' };
    }],
    ...rotasDaFicha(),
  ];
}

const escritasDaAnamnese = (srv) => srv.escritas.filter((e) => e.path.startsWith('/api/v1/anamnese/paciente/'));

async function abrirAnamnese(opcoes) {
  const srv = await montarApp({ rotas: rotasDaAvaliacao(opcoes) });
  await iniciarPeloPaciente();
  esperarEmConsulta();
  clicarBotao(/(^|sessões|assinatura)Anamnese/);
  await assentarMuito();
  return srv;
}

describe('anamnese da consulta no servidor (Decisões 4)', () => {
  afterEach(() => {
    limparAmbienteSnapshot();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('sem ficha: sem queixa/expectativas na aba, Concluir desligado e nada de anamnese gravado', async () => {
    const pediuBasica = vi.fn();
    const srv = await abrirAnamnese({ pediuBasica });

    expect(screen.getByText('Escolha uma ficha para preencher')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Descreva o motivo da consulta...')).toBeNull();
    expect(screen.queryByPlaceholderText(/O que o paciente espera/)).toBeNull();
    const concluir = screen.getByRole('button', { name: 'Concluir Anamnese' });
    expect(concluir.disabled).toBe(true);
    fireEvent.click(concluir);
    await assentarMuito(4);

    expect(escritasDaAnamnese(srv)).toEqual([]);
    expect(escritasDe(srv, 'PATCH', AVALIACAO_TEXTO)).toEqual([]);
    expect(pediuBasica).not.toHaveBeenCalled();
  }, TIMEOUT);

  it('ficha respondida e sem preenchimento: o motivo vai pela consulta e o Concluir cria com um único POST da ficha', async () => {
    const srv = await abrirAnamnese();
    await escolherFichaComPerguntas();

    const motivo = campoMotivo();
    fireEvent.change(motivo, { target: { value: 'Rugas na testa' } });
    fireEvent.blur(motivo);
    await assentarMuito();
    expect(escritasDe(srv, 'PATCH', AVALIACAO_TEXTO).map((e) => e.body)).toEqual([{ queixa: 'Rugas na testa' }]);
    expect(escritasDaAnamnese(srv)).toEqual([]);

    await responderPergunta('Dipirona');
    clicarBotao(/Concluir Anamnese/);
    await assentarMuito(6);

    const anamnese = escritasDaAnamnese(srv);
    expect(anamnese.filter((e) => e.method === 'PUT')).toEqual([]);
    const posts = anamnese.filter((e) => e.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toMatchObject({ anamneseId: FICHA_ID, observacoes: 'Queixa: Rugas na testa' });
    expect(posts[0].body.respostas).toEqual([{ perguntaId: 'perg1', respostaTexto: 'Dipirona' }]);
  }, TIMEOUT);

  it('com preenchimento devolvido pelo servidor: o Concluir faz PUT nele com a ficha escolhida, nunca POST', async () => {
    const srv = await abrirAnamnese({ criaPreenchimento: true });
    await escolherFichaComPerguntas();

    const motivo = campoMotivo();
    fireEvent.change(motivo, { target: { value: 'Rugas na testa' } });
    fireEvent.blur(motivo);
    await assentarMuito();

    await responderPergunta('Dipirona');
    clicarBotao(/Concluir Anamnese/);
    await assentarMuito(6);

    const anamnese = escritasDaAnamnese(srv);
    expect(anamnese.filter((e) => e.method === 'POST')).toEqual([]);
    const puts = anamnese.filter((e) => e.method === 'PUT');
    expect(puts).toHaveLength(1);
    expect(puts[0].path).toMatch(
      new RegExp(`^/api/v1/anamnese/paciente/${IDS.PACIENTE}/${PREENCHIMENTO_DO_SERVIDOR}\\?roleUserId=`),
    );
    // o id da ficha vai junto: é com ele que o servidor troca a ficha do preenchimento quando ela mudou
    expect(puts[0].body).toMatchObject({ anamneseId: FICHA_ID, observacoes: 'Queixa: Rugas na testa' });
    expect(puts[0].body.respostas).toEqual([{ perguntaId: 'perg1', respostaTexto: 'Dipirona' }]);
  }, TIMEOUT);
});
