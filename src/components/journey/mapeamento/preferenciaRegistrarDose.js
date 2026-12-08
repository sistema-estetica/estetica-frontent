/**
 * Preferência "Registrar dose" do mapa de aplicação, guardada no navegador de cada pessoa.
 * Padrão: ligada. Desligada, o ponto é marcado sem dose (quantidade nula, aceita pelo servidor desde a V185).
 */
export const MAPA_REGISTRAR_DOSE_KEY = 'procedi_mapa_registrar_dose';

export function lerRegistrarDose() {
  try {
    const v = localStorage.getItem(MAPA_REGISTRAR_DOSE_KEY);
    if (v === '0' || v === 'false') return false;
  } catch {
    /* ignore */
  }
  return true;
}

export function salvarRegistrarDose(ligada) {
  try {
    localStorage.setItem(MAPA_REGISTRAR_DOSE_KEY, ligada ? '1' : '0');
  } catch {
    /* ignore */
  }
}
