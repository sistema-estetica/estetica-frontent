/** Traço é linha desenhada, não aplicação: não entra na conta de pontos. */
export function ehTraco(marcacao) {
  const tipo = String(marcacao?.tipoGeometria || '').toLowerCase();
  return tipo ? tipo === 'traco' : (marcacao?.vertices?.length || 0) > 1;
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** "3 pontos", "1 traço", "2 pontos e 1 traço"; '' quando não há marcação. */
export function textoDaContagem(marcacoes) {
  const lista = Array.isArray(marcacoes) ? marcacoes : [];
  const tracos = lista.filter(ehTraco).length;
  const pontos = lista.length - tracos;
  return [pontos ? plural(pontos, 'ponto', 'pontos') : '', tracos ? plural(tracos, 'traço', 'traços') : '']
    .filter(Boolean)
    .join(' e ');
}

/** "Ponto #2" ou "Traço #1": com traço no meio, cada tipo tem a própria numeração, na ordem da lista. */
export function rotulosDasMarcacoes(marcacoes) {
  const lista = Array.isArray(marcacoes) ? marcacoes : [];
  if (!lista.some(ehTraco)) return lista.map((m, i) => `Ponto #${m?.ordemPonto ?? i + 1}`);
  let pontos = 0;
  let tracos = 0;
  return lista.map((m) => (
    ehTraco(m) ? `Traço #${(tracos += 1)}` : `Ponto #${(pontos += 1)}`
  ));
}
