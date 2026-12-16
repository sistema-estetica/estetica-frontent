/**
 * Ficha de anamnese com uma pergunta de texto, para os testes do app inteiro.
 * Desde que a anamnese só nasce de uma ficha (a "Consulta Básica" vazia saiu), queixa só é digitada na aba Anamnese
 * pelo campo "Motivo da consulta" de uma ficha com perguntas, e o Concluir só liga com ao menos uma resposta.
 */
import { fireEvent, screen } from '@testing-library/react';
import { IDS } from '../encerrar/cenariosEncerrar.js';
import { assentarMuito } from './appConsulta.jsx';

export const FICHA_ID = IDS.FICHA_BASICA;
export const PLACEHOLDER_MOTIVO = 'O que trouxe o paciente nesta consulta…';

export const FICHA_COM_PERGUNTAS = {
  id: FICHA_ID,
  nome: 'Ficha de teste',
  itens: [
    {
      id: 'it1',
      ordem: 1,
      pergunta: { id: 'perg1', tipoResposta: 'texto', descricao: 'Alguma alergia?', categoriaSexoAplicavel: null },
    },
  ],
};

/** Rotas do servidor falso: a lista de fichas e a ficha com perguntas. */
export const rotasDaFicha = () => [
  ['GET', new RegExp(`^/api/v1/anamnese/fichas/${FICHA_ID}$`), () => FICHA_COM_PERGUNTAS],
  ['GET', /^\/api\/v1\/anamnese\/fichas$/, () => [{ id: FICHA_ID, nome: FICHA_COM_PERGUNTAS.nome }]],
];

/** Na aba Anamnese já aberta: escolhe a ficha na lista e espera as perguntas. */
export async function escolherFichaComPerguntas() {
  fireEvent.click(screen.getByText('Selecione uma ficha de anamnese'));
  await assentarMuito(2);
  fireEvent.click(screen.getAllByText(FICHA_COM_PERGUNTAS.nome)[0]);
  await assentarMuito(6);
}

export const campoMotivo = () => screen.getByPlaceholderText(PLACEHOLDER_MOTIVO);

/** Responde a única pergunta da ficha (é o que liga o Concluir Anamnese). */
export async function responderPergunta(texto = 'Dipirona') {
  const campo = screen.getByPlaceholderText('Digite a resposta...');
  fireEvent.change(campo, { target: { value: texto } });
  fireEvent.blur(campo);
  await assentarMuito(2);
}
