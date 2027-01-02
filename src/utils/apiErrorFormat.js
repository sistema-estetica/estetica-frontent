/**
 * Utilitários puros para higienizar mensagens de erro exibidas ao usuário final,
 * removendo prefixos técnicos como `[HTTP 409]` e códigos `PLANO_ATIVO_EXISTENTE:`.
 */

/** Frase padrão do status (statusText do HTTP/1.1, `error` do Spring): não serve como texto. */
export const FRASES_PADRAO_HTTP = new Set([
  'bad request',
  'unauthorized',
  'forbidden',
  'not found',
  'method not allowed',
  'request timeout',
  'conflict',
  'payload too large',
  'request entity too large',
  'content too large',
  'unprocessable entity',
  'unprocessable content',
  'too many requests',
  'internal server error',
  'bad gateway',
  'service unavailable',
  'gateway timeout',
]);

/**
 * Remove prefixo `[HTTP nnn]` e código técnico em `SCREAMING_SNAKE_CASE:` do início da mensagem.
 * @param {unknown} msg
 * @returns {string}
 */
export function limparPrefixoTecnicoErro(msg) {
  if (msg == null) return '';
  let texto = String(msg).trim();
  if (!texto) return '';
  texto = texto.replace(/^\[HTTP\s+\d{3}\]\s*/i, '').trim();
  texto = texto.replace(/^[A-Z0-9_]{4,}:\s*/, '').trim();
  return texto;
}

/**
 * Extrai mensagem de erro legível (body Spring/ProblemDetail ou `err.message`),
 * sempre sem prefixos técnicos. Retorna `fallback` quando não restar texto útil.
 * @param {unknown} err
 * @param {string} [fallback='']
 * @returns {string}
 */
export function extrairDetalheLimpoErro(err, fallback = '') {
  const body =
    err && typeof err === 'object' && err.body && typeof err.body === 'object'
      ? err.body
      : null;

  let bruto = '';
  if (body) {
    const validationText = Array.isArray(body.errors)
      ? body.errors
          .map((item) => (typeof item === 'string' ? item : item?.defaultMessage))
          .filter((v) => v != null && String(v).trim() !== '')
          .map((v) => String(v).trim())
          .join('; ')
      : '';
    if (validationText) {
      bruto = validationText;
    } else if (body.message != null && String(body.message).trim()) {
      bruto = String(body.message).trim();
    } else if (body.detail != null && String(body.detail).trim()) {
      bruto = String(body.detail).trim();
    } else if (typeof body.error === 'string' && body.error.trim()) {
      bruto = body.error.trim();
    }
  }

  if (!bruto && err && typeof err === 'object' && typeof err.message === 'string') {
    bruto = err.message.trim();
  }

  const limpo = limparPrefixoTecnicoErro(bruto);
  return limpo || fallback;
}
