import { describe, expect, it } from 'vitest';
import { linkWhatsApp, numeroWhatsApp } from './telefoneWhatsApp.js';

describe('numeroWhatsApp', () => {
  it.each([
    ['(11) 98888-7777', '5511988887777'],
    ['11988887777', '5511988887777'],
    ['+5511988887777', '5511988887777'],
    ['5511988887777', '5511988887777'],
    ['011988887777', '5511988887777'],
    // DDD 55 (Rio Grande do Sul) sem o país: celular e fixo
    ['(55) 99999-0000', '5555999990000'],
    ['5532210000', '555532210000'],
    ['+55 55 99999-0000', '5555999990000'],
    // estrangeiro não ganha o 55 (o dos EUA também tem 11 dígitos)
    ['+1 415 555 2671', '14155552671'],
    ['+351 912 345 678', '351912345678'],
    ['00351912345678', '351912345678'],
    // incompleto ou vazio não vira número de outra pessoa
    ['98888-7777', ''],
    ['+55 1198888', ''],
    ['55', ''],
    ['', ''],
    [null, ''],
  ])('%s → %s', (telefone, esperado) => {
    expect(numeroWhatsApp(telefone)).toBe(esperado);
  });

  it('link leva o texto; sem número válido, abre para escolher o contato', () => {
    expect(linkWhatsApp('(55) 99999-0000', 'oi você')).toBe('https://wa.me/5555999990000?text=oi%20voc%C3%AA');
    expect(linkWhatsApp('', 'oi')).toBe('https://wa.me/?text=oi');
    expect(linkWhatsApp('11988887777')).toBe('https://wa.me/5511988887777');
  });
});
