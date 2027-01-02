/** Pergunta condicional anda junto com a pergunta de que depende: a filha nunca fica antes do pai. */
function irmasDe(perguntas, pergunta) {
  const chaves = new Set(perguntas.map((q) => q.clientKey));
  const paiDe = (q) => (q.perguntaPaiClientKey && chaves.has(q.perguntaPaiClientKey) ? q.perguntaPaiClientKey : null);
  return { paiDe, irmas: perguntas.filter((q) => paiDe(q) === paiDe(pergunta)) };
}

export function podeMoverPergunta(perguntas, clientKey, dir) {
  const pergunta = perguntas.find((q) => q.clientKey === clientKey);
  if (!pergunta) return false;
  const { irmas } = irmasDe(perguntas, pergunta);
  return Boolean(irmas[irmas.indexOf(pergunta) + dir]);
}

/** Troca a pergunta com a irmã de cima (-1) ou de baixo (1), levando as condicionais de cada uma. */
export function moverPergunta(perguntas, clientKey, dir) {
  if (!podeMoverPergunta(perguntas, clientKey, dir)) return perguntas;
  const pergunta = perguntas.find((q) => q.clientKey === clientKey);
  const { paiDe, irmas } = irmasDe(perguntas, pergunta);
  const vizinha = irmas[irmas.indexOf(pergunta) + dir];
  const trocadas = perguntas.map((q) => (q === pergunta ? vizinha : q === vizinha ? pergunta : q));
  const comFilhas = (q) => [q, ...trocadas.filter((f) => paiDe(f) === q.clientKey).flatMap(comFilhas)];
  return trocadas.filter((q) => paiDe(q) === null).flatMap(comFilhas);
}
