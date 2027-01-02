import { resolveApiUrl } from '../../config/apiEnv';
import { formatCargoLabel } from '../configuracoes/gestaoUsuariosUtils';
import { iniciaisDoNome, primeiroNome } from '../../utils/iniciaisNome.js';

export function clinicaLogoDisplaySrc(u) {
  if (u == null || typeof u !== 'string') return '';
  const t = u.trim();
  if (!t) return '';
  if (t.startsWith('data:') || t.startsWith('http://') || t.startsWith('https://')) return t;
  if (t.startsWith('/')) return resolveApiUrl(t);
  return t;
}

export function perfilFotoDisplaySrc(u) {
  return clinicaLogoDisplaySrc(u);
}

export function displayInitials(name) {
  return iniciaisDoNome(name, 'U');
}

export function displayRole(role) {
  if (!role || typeof role !== 'string') return 'Usuário';
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}

/** "Médico · Dono": cargo e perfil de acesso juntos, sem repetir quando são iguais. Vazio sem nenhum dos dois. */
export function rotuloCargoEPerfil(cargoNome, perfilNome) {
  const cargo = formatCargoLabel(cargoNome);
  const perfil = typeof perfilNome === 'string' && !/^CST_/i.test(perfilNome.trim()) ? perfilNome.trim() : '';
  if (cargo.toLowerCase() === perfil.toLowerCase()) return perfil;
  return [cargo, perfil].filter(Boolean).join(' · ');
}

/**
 * Textos de reserva da identidade (clínica e usuário) exibidos na Sidebar e no GlobalHeader.
 *
 * @param {{
 *   clinicaNome?: string,
 *   clinicaLogoUrl?: string,
 *   perfilNomeCompleto?: string,
 *   perfilApelido?: string,
 *   perfilFotoUrl?: string,
 *   authUser?: object,
 *   cargoNome?: string,
 *   perfilNome?: string,
 * }} params
 */
export function resolveIdentity({
  clinicaNome,
  clinicaLogoUrl,
  perfilNomeCompleto,
  perfilApelido,
  perfilFotoUrl,
  authUser,
  cargoNome,
  perfilNome,
} = {}) {
  const tituloClinica =
    (typeof clinicaNome === 'string' && clinicaNome.trim()) || 'Esteli';
  const clinicaLogoResolved =
    clinicaLogoUrl && String(clinicaLogoUrl).trim() ? clinicaLogoDisplaySrc(clinicaLogoUrl) : '';
  const displayName =
    (typeof perfilNomeCompleto === 'string' && perfilNomeCompleto.trim()) ||
    authUser?.email ||
    authUser?.username ||
    'Usuário';
  const apelido = typeof perfilApelido === 'string' ? perfilApelido.trim() : '';
  const nomeCompleto = typeof perfilNomeCompleto === 'string' ? perfilNomeCompleto.trim() : '';
  const shortName = apelido || primeiroNome(nomeCompleto) || displayName;
  const perfilFotoResolved =
    perfilFotoUrl && String(perfilFotoUrl).trim() ? perfilFotoDisplaySrc(perfilFotoUrl) : '';
  const roleLabel = rotuloCargoEPerfil(cargoNome, perfilNome) || displayRole(authUser?.role);
  return { tituloClinica, clinicaLogoResolved, displayName, shortName, perfilFotoResolved, roleLabel };
}
