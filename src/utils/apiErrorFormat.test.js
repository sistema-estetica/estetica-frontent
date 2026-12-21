import { describe, expect, it } from 'vitest';
import { extrairDetalheLimpoErro, limparPrefixoTecnicoErro } from './apiErrorFormat.js';

describe('apiErrorFormat', () => {
  describe('limparPrefixoTecnicoErro', () => {
    it('remove prefixo [HTTP nnn]', () => {
      expect(limparPrefixoTecnicoErro('[HTTP 403] CPF não confere com o cadastro.')).toBe(
        'CPF não confere com o cadastro.',
      );
      expect(limparPrefixoTecnicoErro('[HTTP 409]')).toBe('');
    });

    it('remove código SCREAMING_SNAKE_CASE com 4+ chars seguido de dois-pontos', () => {
      expect(
        limparPrefixoTecnicoErro('PLANO_ATIVO_EXISTENTE: Este paciente já possui um plano ativo.'),
      ).toBe('Este paciente já possui um plano ativo.');
      expect(
        limparPrefixoTecnicoErro(
          '[HTTP 409] PLANO_ATIVO_EXISTENTE: Este paciente já possui um plano ativo.',
        ),
      ).toBe('Este paciente já possui um plano ativo.');
    });

    it('preserva prefixo amigável em caixa mista e trata nulos', () => {
      expect(limparPrefixoTecnicoErro('Atenção: verifique os dados informados.')).toBe(
        'Atenção: verifique os dados informados.',
      );
      expect(limparPrefixoTecnicoErro(null)).toBe('');
      expect(limparPrefixoTecnicoErro(undefined)).toBe('');
      expect(limparPrefixoTecnicoErro('   ')).toBe('');
    });
  });

  describe('extrairDetalheLimpoErro', () => {
    it('prioriza errors[].defaultMessage > message > detail > error > err.message', () => {
      expect(
        extrairDetalheLimpoErro({
          body: { errors: [{ defaultMessage: '[HTTP 400] Campo inválido' }] },
          message: '[HTTP 400] fallback',
        }),
      ).toBe('Campo inválido');

      expect(
        extrairDetalheLimpoErro({
          body: { detail: 'PLANO_ATIVO_EXISTENTE: Paciente já tem plano ativo.' },
        }),
      ).toBe('Paciente já tem plano ativo.');

      expect(
        extrairDetalheLimpoErro({
          message: '[HTTP 403] Link inválido.',
        }),
      ).toBe('Link inválido.');
    });

    it('retorna fallback quando só sobra prefixo técnico', () => {
      expect(extrairDetalheLimpoErro({ message: '[HTTP 500]' }, 'Falha genérica.')).toBe(
        'Falha genérica.',
      );
      expect(extrairDetalheLimpoErro(null, 'Fallback padrão.')).toBe('Fallback padrão.');
    });
  });
});
