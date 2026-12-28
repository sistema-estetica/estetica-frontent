/**
 * Caneta x palma da mão em telas de toque.
 *
 * Quem desenha com caneta apoia a mão na tela: o navegador entrega a palma como mais um
 * toque (`pointerType: 'touch'`) junto da caneta (`pointerType: 'pen'`). Sem separar os dois,
 * a palma vira "segundo dedo", ponto fantasma, risco na assinatura ou cancela o traço.
 *
 * Regra usada no mapa de aplicação e na assinatura em tela cheia: depois que a caneta aparece
 * naquela tela, só a caneta desenha ali; o toque continua valendo para pinça, botões e rolagem.
 * A marca "a caneta apareceu" mora em cada tela (um `useRef`), nunca aqui: se fosse do app
 * inteiro, o profissional usaria a caneta no mapa e o paciente não conseguiria mais assinar
 * com o dedo. Sem caneta nada muda: dedo e mouse desenham como sempre.
 */
export function ehCaneta(evento) {
  return evento?.pointerType === 'pen';
}

export function ehToque(evento) {
  return evento?.pointerType === 'touch';
}
