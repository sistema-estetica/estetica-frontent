import { getApiErrorDetail } from '../../services/api';

/** Só a senha recusada fica no campo; falta de permissão (403) e o resto viram aviso na tela. */
export function erroDeSenha(err) {
  if (err?.status === 403) return false;
  return err?.status === 401 || /senha|password|credencial/i.test(String(getApiErrorDetail(err) || ''));
}
