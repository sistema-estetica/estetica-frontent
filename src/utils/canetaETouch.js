/**
 * Caneta x palma da mão em telas de toque.
 *
 * Quem desenha com caneta apoia a mão na tela: o navegador entrega a palma como mais um
 * toque (`pointerType: 'touch'`) junto da caneta (`pointerType: 'pen'`). Sem separar os dois,
 * a palma vira "segundo dedo", ponto fantasma ou cancela o traço.
 *
 * Regra: a partir do primeiro uso da caneta nesta sessão, só a caneta desenha; o toque de
 * dedo deixa de marcar (continua valendo para pinça/zoom, botões e rolagem). Sem caneta,
 * nada muda: dedo e mouse desenham como sempre.
 */
let canetaJaUsada = false;

export function ehCaneta(evento) {
  return evento?.pointerType === 'pen';
}

/** Registra o uso da caneta; chame no pointerdown. */
export function notarCaneta(evento) {
  if (ehCaneta(evento)) canetaJaUsada = true;
}

/** Toque de dedo/palma que deve ser ignorado para desenho porque a caneta está em uso. */
export function ehToqueIgnoradoPelaCaneta(evento) {
  return canetaJaUsada && evento?.pointerType === 'touch';
}

/** Só para testes: volta ao estado "nenhuma caneta vista". */
export function esquecerCaneta() {
  canetaJaUsada = false;
}
