import { describe, expect, it } from 'vitest';
import { normalizePatientName } from './normalizePatientName';

describe('normalizePatientName', () => {
  it.each([
    ['maria da silva', 'Maria da Silva'],
    ['ANA PAULA', 'Ana Paula'],
    ['josé DOS santos', 'José dos Santos'],
    ['maria  silva', 'Maria Silva'],
    ['  joão  ', 'João'],
    ['da silva neto', 'Da Silva Neto'],
    ['ana', 'Ana'],
    ['Débora Conceição QA', 'Débora Conceição QA'],
    ['débora QA DE souza', 'Débora QA de Souza'],
    ['ANA LI', 'Ana Li'],
    ['JOÃO PAULO III', 'João Paulo III'],
    ['', ''],
    [null, null],
  ])('%j -> %j', (input, expected) => {
    expect(normalizePatientName(input)).toBe(expected);
  });
});
