/**
 * @param {number} cw
 * @param {number} ch
 * @param {number} iw
 * @param {number} ih
 * @returns {{ drawW: number, drawH: number, dx: number, dy: number }}
 */
export function getLetterboxLayout(cw, ch, iw, ih) {
  if (!iw || !ih) return { drawW: 0, drawH: 0, dx: 0, dy: 0 };
  const s = Math.min(cw / iw, ch / ih);
  const drawW = iw * s;
  const drawH = ih * s;
  const dx = (cw - drawW) / 2;
  const dy = (ch - drawH) / 2;
  return { drawW, drawH, dx, dy };
}
