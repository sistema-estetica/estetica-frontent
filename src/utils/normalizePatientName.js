const PARTICLES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
const SIGLA_CURTA = /^\p{Lu}{2}$/u;
const NUMERAL_ROMANO = /^(?:II|III|IV)$/;

/**
 * Normaliza capitalização de nome completo de paciente (pt-BR).
 * Trim, colapsa espaços, title-case com partículas minúsculas (exceto se primeira palavra).
 * Sigla de 2 letras em maiúsculas ("QA", "JB") fica como foi digitada quando o resto do nome não está todo em
 * maiúsculas; com tudo em maiúsculas não dá para saber o que é sigla. Numeral romano (II, III, IV) sempre fica.
 *
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export function normalizePatientName(value) {
  if (value == null) return null;
  const trimmed = String(value).trim().replace(/\s+/g, ' ');
  if (trimmed === '') return '';

  const tudoMaiusculo = trimmed === trimmed.toLocaleUpperCase('pt-BR');
  return trimmed
    .split(' ')
    .map((original, index) => {
      const word = original.toLocaleLowerCase('pt-BR');
      if (index > 0 && PARTICLES.has(word)) return word;
      if (NUMERAL_ROMANO.test(original)) return original;
      if (!tudoMaiusculo && SIGLA_CURTA.test(original)) return original;
      const first = word.charAt(0).toLocaleUpperCase('pt-BR');
      const rest = word.slice(1);
      return first + rest;
    })
    .join(' ');
}
