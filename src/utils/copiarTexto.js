/**
 * Copia para a área de transferência. `true` só quando copiou de verdade.
 * Sem HTTPS o navegador não oferece `navigator.clipboard`; aí vale o jeito antigo.
 */
export async function copiarTexto(texto) {
  if (!texto) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* cai para o plano B */
  }
  try {
    if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false;
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok === true;
  } catch {
    return false;
  }
}
