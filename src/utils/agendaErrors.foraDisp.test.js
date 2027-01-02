import { describe, expect, it } from 'vitest';
import { formatAgendamentoApiError, formatJourneyFinishError } from './agendaErrors.js';

const ERRO_REAL = {
  status: 409,
  message: 'FORA_DA_DISPONIBILIDADE: profissional não atende neste horário',
  body: { detail: 'FORA_DA_DISPONIBILIDADE: profissional não atende neste horário' },
};

describe('formatAgendamentoApiError · fora da disponibilidade', () => {
  it('sem permissão para encaixar: frase específica', () => {
    expect(formatAgendamentoApiError(ERRO_REAL, { podeEncaixar: false })).toBe(
      'Este horário está fora da disponibilidade do profissional e você não tem permissão para encaixar. Escolha um horário dentro da disponibilidade.',
    );
  });

  it('com permissão ou opção ausente: frase atual', () => {
    const atual =
      'Profissional não atende neste horário. Escolha um horário dentro da disponibilidade cadastrada.';
    expect(formatAgendamentoApiError(ERRO_REAL, { podeEncaixar: true })).toBe(atual);
    expect(formatAgendamentoApiError(ERRO_REAL)).toBe(atual);
  });

  it('limpa prefixos técnicos [HTTP n] e não vaza texto dev em 401/403/default', () => {
    const err401 = formatAgendamentoApiError({
      status: 401,
      sessaoExpirada: true,
      message: '[HTTP 401] Token expirado',
    });
    expect(err401).not.toMatch(/\[HTTP\s+\d+\]/);
    expect(err401).not.toMatch(/localhost:5173|VITE_API_BASE_URL/);
    expect(err401).toContain('Token expirado');

    const err403 = formatAgendamentoApiError({
      status: 403,
      message: '[HTTP 403] Sem acesso',
    });
    expect(err403).not.toMatch(/\[HTTP\s+\d+\]/);
    expect(err403).not.toContain('X-Org-Id');
    expect(err403).toContain('Sem acesso');

    const errDefault = formatAgendamentoApiError({
      status: 422,
      message: '[HTTP 422] CODIGO_TECNICO: Data inválida.',
    });
    expect(errDefault).toBe('Data inválida.');

    expect(
      formatJourneyFinishError({
        status: 401,
        sessaoExpirada: true,
        message: '[HTTP 401] Não autorizado',
      }),
    ).toBe('Não autorizado. Sessão expirada ou sem permissão — faça login novamente.');

    expect(
      formatJourneyFinishError({
        status: 422,
        message: '[HTTP 422] REGRA_BLOQUEIO: Falha controlada.',
      }),
    ).toBe('Falha controlada.');
  });
});
describe('formatAgendamentoApiError · consulta em andamento', () => {
  const erro = (message) => ({ status: 409, message: `[HTTP 409] ${message}` });
  it('mostra o aviso do servidor, também no bloqueio de período', () => {
    const cancelar = 'Há uma consulta em andamento neste agendamento. Encerre a consulta antes de cancelar.';
    const bloquear = 'Há uma consulta em andamento neste período. Encerre a consulta ou bloqueie outro horário.';
    expect(formatAgendamentoApiError(erro(cancelar))).toBe(cancelar);
    expect(formatAgendamentoApiError(erro(bloquear), { context: 'bloqueio' })).toBe(bloquear);
  });
});
