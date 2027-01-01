import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getSession: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock('../../lib/supabaseClient', () => ({ supabase: { auth } }));

import { conferirSenha, conferirSenhaAtual, erroDaConferencia } from './conferirSenhaAtual';

beforeEach(() => {
  auth.getSession.mockReset();
  auth.signInWithPassword.mockReset();
});

describe('conferirSenhaAtual', () => {
  it('sem sessão devolve false e não tenta entrar', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    expect(await conferirSenhaAtual('x')).toBe(false);
    expect(await conferirSenha('x')).toBe('indisponivel');
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('sessão sem e-mail devolve false', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: {} } } });
    expect(await conferirSenhaAtual('x')).toBe(false);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('e-mail ok e senha errada devolve false', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { email: 'a@b.com' } } } });
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials', status: 400 } });
    expect(await conferirSenhaAtual('errada')).toBe(false);
    expect(await conferirSenha('errada')).toBe('errada');
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.com', password: 'errada' });
  });

  it('senha certa devolve true', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { email: 'a@b.com' } } } });
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await conferirSenhaAtual('certa')).toBe(true);
  });

  it('falha que não é da senha nunca vira "errada"', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { email: 'a@b.com' } } } });
    auth.signInWithPassword.mockResolvedValue({
      error: { code: 'over_request_rate_limit', status: 429 },
    });
    expect(await conferirSenha('certa')).toBe('limite');
    auth.signInWithPassword.mockResolvedValue({ error: { name: 'AuthRetryableFetchError', status: 0 } });
    expect(await conferirSenha('certa')).toBe('falha');
    auth.signInWithPassword.mockRejectedValue(new Error('rede'));
    expect(await conferirSenha('certa')).toBe('falha');
    for (const r of ['limite', 'falha', 'indisponivel'])
      expect(erroDaConferencia(r)).not.toMatch(/incorreta/);
    expect(erroDaConferencia('errada')).toMatch(/incorreta/);
    expect(erroDaConferencia('ok')).toBe('');
  });
});
