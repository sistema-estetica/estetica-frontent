import { describe, expect, it } from 'vitest';
import { iniciaisDoNome, primeiroNome } from './iniciaisNome.js';
import { initialsFromName } from './agendaAvatarUtils.js';
import { displayInitials } from '../components/layout/identityDisplay.js';
import { getPatientInitials } from '../components/utils/formatters.js';
import { initials } from '../components/configuracoes/equipePessoaDados.js';

describe('iniciaisDoNome', () => {
  it.each([
    ['Dra. Marina QA Esteli', 'ME'],
    ['Dr.Marcos Lima', 'ML'],
    ['Dr(a). Marcos Lima', 'ML'],
    ['Prof. Dr. Caio Reis', 'CR'],
    ['Dr. House', 'HO'],
    ['Dra.', 'DR'],
    ['Andréa Dias', 'AD'],
    ['Sra Ângela Ávila', 'ÂÁ'],
    ['Toxina Botulinica (Botox)', 'TB'],
    ['(Botox)', 'BO'],
    ['Débora Conceição QA ✨', 'DQ'],
    ['maria@x.com', 'MA'],
    ['  ', '?'],
    [null, '?'],
  ])('%s → %s', (nome, esperado) => expect(iniciaisDoNome(nome)).toBe(esperado));

  it('cabeçalho, agenda, pacientes e equipe dão o mesmo resultado', () => {
    for (const nome of ['Dra. Débora Conceição Prado', 'Bruno Reis Costa', 'Ana']) {
      const esperado = iniciaisDoNome(nome);
      expect([displayInitials, initialsFromName, getPatientInitials, initials].map((f) => f(nome))).toEqual(
        Array(4).fill(esperado),
      );
    }
  });
});

describe('primeiroNome', () => {
  it.each([
    ['Dra. Marina Lima', 'Marina'],
    ['Drauzio Lima', 'Drauzio'],
    ['Dr.', 'Dr.'],
    ['', ''],
    [undefined, ''],
  ])('%s → %s', (nome, esperado) => expect(primeiroNome(nome)).toBe(esperado));
});
