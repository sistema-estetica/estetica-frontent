import { catalogoClinicoApi } from '../../services/api';
import { resolveApiUrl } from '../../config/apiEnv';

function asList(data) {
  return Array.isArray(data) ? data : [];
}

export function searchCatalogoHub(tipoResposta, { sexo, tipoAntecedenteCodigo } = {}) {
  return async (q) => {
    if (tipoResposta === 'catalogo_alergia') {
      const qTrim = String(q ?? '').trim();
      const [alimentos, outras] = await Promise.all([
        catalogoClinicoApi.alimentos(q).then(asList).catch(() => []),
        qTrim.length >= 2
          ? catalogoClinicoApi.outrasAlergias(q).then(asList).catch(() => [])
          : Promise.resolve([]),
      ]);
      return [...alimentos, ...outras];
    }
    if (tipoResposta === 'catalogo_principio_ativo') {
      return catalogoClinicoApi.principiosAtivos(q).then(asList).catch(() => []);
    }
    if (tipoResposta === 'catalogo_medicamento') {
      return catalogoClinicoApi.medicamentos(q).then(asList).catch(() => []);
    }
    if (tipoResposta === 'catalogo_antecedente') {
      return catalogoClinicoApi
        .antecedentesPessoais(q, sexo, tipoAntecedenteCodigo)
        .then(asList)
        .catch(() => []);
    }
    if (tipoResposta === 'catalogo_reacao') {
      return catalogoClinicoApi.reacoesAdversas().then(asList);
    }
    return [];
  };
}

// O catálogo é igual para todos os pacientes: o que já veio nesta página não é pedido de novo.
// Só resposta boa entra aqui; falha é sempre tentada outra vez.
const LIMITE_MEMORIA = 60;
const memoria = new Map();

export function limparMemoriaDoCatalogo() {
  memoria.clear();
}

function guardar(path, lista) {
  if (memoria.size >= LIMITE_MEMORIA) memoria.delete(memoria.keys().next().value);
  memoria.set(path, lista);
  return lista;
}

async function fetchJson(path, signal) {
  if (memoria.has(path)) return memoria.get(path);
  const res = await fetch(resolveApiUrl(path), {
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
    signal,
  });
  if (!res.ok) return [];
  return guardar(path, asList(await res.json()));
}

/** Como fetchJson, mas propaga rejeição em HTTP não-OK (lista fixa de reação). */
async function fetchJsonOrThrow(path) {
  if (memoria.has(path)) return memoria.get(path);
  const res = await fetch(resolveApiUrl(path), {
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  if (!res.ok) {
    throw new Error(`Catálogo indisponível (${res.status})`);
  }
  return guardar(path, asList(await res.json()));
}

export function searchCatalogoPublico(tipoResposta, { sexo, tipoAntecedenteCodigo } = {}) {
  return async (q, { signal } = {}) => {
    const enc = encodeURIComponent(q);
    if (tipoResposta === 'catalogo_alergia') {
      const qTrim = String(q ?? '').trim();
      const [alimentos, outras] = await Promise.all([
        fetchJson(`/api/public/anamnese/catalogo/alimentos?q=${enc}`, signal),
        qTrim.length >= 2
          ? fetchJson(`/api/public/anamnese/catalogo/outras-alergias?q=${enc}`, signal)
          : Promise.resolve([]),
      ]);
      return [...alimentos, ...outras];
    }
    if (tipoResposta === 'catalogo_principio_ativo') {
      return fetchJson(`/api/public/anamnese/catalogo/principios-ativos?q=${enc}`, signal);
    }
    if (tipoResposta === 'catalogo_medicamento') {
      return fetchJson(`/api/public/anamnese/catalogo/medicamentos?q=${enc}`, signal);
    }
    if (tipoResposta === 'catalogo_antecedente') {
      const params = new URLSearchParams({ q });
      if (sexo && sexo !== 'N') params.set('sexo', sexo);
      if (tipoAntecedenteCodigo) params.set('tipo', tipoAntecedenteCodigo);
      return fetchJson(`/api/public/anamnese/catalogo/antecedentes-pessoais?${params.toString()}`, signal);
    }
    if (tipoResposta === 'catalogo_reacao') {
      return fetchJsonOrThrow('/api/public/anamnese/catalogo/reacoes-adversas');
    }
    return [];
  };
}
