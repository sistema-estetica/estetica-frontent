import { describe, expect, it } from 'vitest';
import { formatarEnderecoClinica } from './enderecoClinica';

describe('formatarEnderecoClinica', () => {
  it('endereço completo', () => {
    expect(
      formatarEnderecoClinica({
        enderecoLogradouro: 'Rua das Flores',
        enderecoNumero: '10',
        enderecoCidade: 'Brasília',
        enderecoEstado: 'DF',
      }),
    ).toBe('Rua das Flores, 10 - Brasília/DF');
  });

  it('sem número', () => {
    expect(
      formatarEnderecoClinica({ enderecoLogradouro: 'Rua das Flores', enderecoCidade: 'Brasília', enderecoEstado: 'DF' }),
    ).toBe('Rua das Flores - Brasília/DF');
  });

  it('sem cidade, o estado acompanha a rua sem barra solta', () => {
    expect(
      formatarEnderecoClinica({ enderecoLogradouro: 'Rua das Flores', enderecoNumero: '10', enderecoEstado: 'DF' }),
    ).toBe('Rua das Flores, 10 - DF');
  });

  it('só cidade e estado', () => {
    expect(formatarEnderecoClinica({ enderecoCidade: 'Brasília', enderecoEstado: 'DF' })).toBe('Brasília/DF');
  });

  it('só o estado não vira endereço (era o "/DF" do cabeçalho do termo)', () => {
    expect(formatarEnderecoClinica({ enderecoEstado: 'DF' })).toBe('');
    expect(formatarEnderecoClinica({ enderecoEstado: 'DF', enderecoNumero: '10' })).toBe('');
  });

  it('vazio, nulo ou só espaços', () => {
    expect(formatarEnderecoClinica(null)).toBe('');
    expect(formatarEnderecoClinica({})).toBe('');
    expect(formatarEnderecoClinica({ enderecoLogradouro: '   ', enderecoCidade: ' ' })).toBe('');
  });

  it('aceita os nomes antigos dos campos', () => {
    expect(formatarEnderecoClinica({ endereco: 'Av. Central', cidade: 'Goiânia', uf: 'GO' })).toBe(
      'Av. Central - Goiânia/GO',
    );
  });
});
