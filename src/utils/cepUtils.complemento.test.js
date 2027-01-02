import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAddressByCepBackend } from './cepUtils.js';

vi.mock('../services/api.js', () => ({ authHeadersForFetch: async () => ({}) }));

function responderCom(complemento) {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ logradouro: 'Avenida Paulista', complemento, bairro: 'Bela Vista', cidade: 'São Paulo', estado: 'SP' }),
  })));
}

describe('complemento vindo do CEP', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    'de 612 a 1510 - lado par',
    'de 2133/2134 ao fim',
    'até 399/400',
    'até 611 - lado ímpar',
    'lado ímpar',
  ])('faixa de numeração "%s" não vira complemento', async (texto) => {
    responderCom(texto);
    const endereco = await fetchAddressByCepBackend('01310-100');
    expect(endereco.rua).toBe('Avenida Paulista');
    expect(endereco).not.toHaveProperty('complemento');
  });

  it.each(['Bloco B', 'Sala 12', 'de frente para a praça'])('complemento de verdade "%s" continua', async (texto) => {
    responderCom(texto);
    expect((await fetchAddressByCepBackend('01310-100')).complemento).toBe(texto);
  });
});
