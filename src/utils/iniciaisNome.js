// Primeiro nome e iniciais: a mesma conta para todas as telas (cabeçalho, agenda, pacientes, equipe).

const TRATAMENTOS = new Set(['dr', 'dra', 'enf', 'enfa', 'prof', 'profa', 'sr', 'sra']);

const ehTratamento = (palavra) => TRATAMENTOS.has(palavra.toLowerCase().replace(/[.ªº]/g, ''));

/** Palavras do nome sem o tratamento da frente ("Dra. Marina Lima" → ["Marina", "Lima"]). */
function palavrasDoNome(nome) {
  const palavras = String(nome ?? '')
    .replace(/\bdr\(a\)\.?/gi, 'Dr. ')
    .replace(/^\s*(dra?|enfa?|profa?|sra?)\.(?=\S)/i, '$1. ')
    .split(/\s+/)
    .filter(Boolean);
  let inicio = 0;
  while (inicio < palavras.length - 1 && ehTratamento(palavras[inicio])) inicio += 1;
  return palavras.slice(inicio);
}

/** Primeiro nome, sem "Dr."/"Dra."; só o tratamento, sem nome depois, volta como está. */
export function primeiroNome(nome) {
  return palavrasDoNome(nome)[0] ?? '';
}

/**
 * Iniciais do avatar: primeira e última palavra; com uma palavra só, as duas primeiras letras.
 * Não entram na conta o tratamento, o que está entre parênteses, emoji e pontuação.
 * @param {string | null | undefined} nome
 * @param {string} [reserva] o que mostrar sem nome
 */
export function iniciaisDoNome(nome, reserva = '?') {
  const texto = String(nome ?? '').replace(/\bdr\(a\)/gi, 'Dr');
  const limpar = (t) =>
    palavrasDoNome(t)
      .map((p) => p.replace(/^[^\p{L}\p{N}]+/u, ''))
      .filter(Boolean);
  const semParenteses = limpar(texto.replace(/\([^)]*\)?/g, ' '));
  const palavras = semParenteses.length ? semParenteses : limpar(texto);
  if (!palavras.length) return reserva;
  const letras =
    palavras.length === 1
      ? [...palavras[0]].slice(0, 2)
      : [[...palavras[0]][0], [...palavras[palavras.length - 1]][0]];
  return letras.join('').toUpperCase();
}
