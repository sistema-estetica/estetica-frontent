import { describe, expect, it } from 'vitest';
import { iniciaisDoNome } from './gerarCorAvatar.js';
import { displayInitials } from '../components/layout/identityDisplay.js';

describe('iniciais do nome', () => {
  it.each([
    ['Dra. Marina QA Esteli', 'ME'],
    ['Dr. João Souza', 'JS'],
    ['dra Ana', 'AN'],
    ['Prof. Carla Lima', 'CL'],
    ['Maria Silva', 'MS'],
    ['Drica Moraes', 'DM'],
    ['Dra.', 'DR'],
  ])('%s vira %s', (nome, iniciais) => {
    expect(iniciaisDoNome(nome)).toBe(iniciais);
    expect(displayInitials(nome)).toBe(iniciais);
  });
});
