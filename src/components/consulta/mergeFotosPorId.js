/**
 * Y11: a rebusca das fotos da consulta junta por `fotoId`.
 * - Foto local ainda sem `fotoId` (envio pendente) fica sempre.
 * - Foto local com `fotoId` sai só se o servidor já a conhecia (estava em `idsAnteriores`) e agora não tem mais:
 *   uma lista velha nunca apaga a foto que acabou de subir.
 * - Foto do servidor que o aparelho não tem entra com a URL da galeria (Y14) e sem blob; com `categoriaDe`, entra
 *   também com a categoria (a faixa em que estava no aparelho que a tirou).
 * - F1 (anotação em outro aparelho): foto que o aparelho já tem, com versão (`arquivoAtualizadoEm`) diferente da do
 *   servidor, é trocada no lugar pela URL de reserva do arquivo (`?v=<epochMs>`), sem blob e com a versão nova; a
 *   meta é mantida. Precisa de `pacienteId`; sem ele, nada é trocado. Foto local sem versão só adota a do servidor
 *   (meta), sem trocar url nem blob: a partir daí uma anotação feita noutro aparelho passa a ser percebida.
 *
 * @param {Array<{ url?: string, blob?: Blob | null, meta?: object }>} locais
 * @param {Array<{ id: string, atendimentoItemId?: string | null, tipoFotoCodigo?: string | null, arquivoAtualizadoEm?: string | null }>} doServidor
 * @param {{
 *   idsAnteriores?: Set<string>,
 *   urlDe: (fotoId: string) => string | null,
 *   entra?: (foto: object) => boolean,
 *   categoriaDe?: (foto: object) => string | null,
 *   legendaDe?: (foto: object) => string,
 *   versaoDe?: (fotoLocal: object) => string | null,
 *   pacienteId?: string | null,
 * }} opcoes `entra` escolhe quais fotos do servidor esta lista recebe; a saída sempre olha a lista inteira.
 * @returns {Array} a mesma lista se nada mudou
 */
export function mergeFotosPorId(locais, doServidor, {
  idsAnteriores = new Set(),
  urlDe,
  entra = () => true,
  categoriaDe,
  legendaDe,
  overlayDe,
  versaoDe = versaoDaFotoLocal,
  pacienteId = null,
}) {
  const lista = Array.isArray(locais) ? locais : [];
  const servidor = Array.isArray(doServidor) ? doServidor : [];
  const idsServidor = new Set(servidor.map((f) => String(f.id)));
  const porId = new Map(servidor.map((f) => [String(f.id), f]));

  const extrairIdDaFoto = (f) => f?.meta?.fotoId || f?.fotoId || f?.id || null;
  const aplicarOverlay = (fotoBase, ov) => {
    if (!ov || typeof ov !== 'object') return fotoBase;
    const pontos = Array.isArray(ov.pontos) ? ov.pontos : [];
    const procedimentos = Array.isArray(ov.procedimentos) ? ov.procedimentos : [];
    const anguloFotoCodigo = ov.anguloFotoCodigo || ov.anguloCodigo || fotoBase.anguloFotoCodigo || null;
    return {
      ...fotoBase,
      ...(ov.mapaId ? { mapaId: ov.mapaId } : {}),
      ...(anguloFotoCodigo ? { anguloFotoCodigo } : {}),
      mapaOverlay: ov,
      pontos,
      procedimentosMapeados: procedimentos,
      isAnnotated: pontos.length > 0 || Boolean(ov.mapaId),
      meta: {
        ...(fotoBase.meta || {}),
        ...(anguloFotoCodigo ? { anguloFotoCodigo } : {}),
        ...(pontos.length > 0 || ov.mapaId ? { annotated: true } : {}),
      },
    };
  };

  let trocou = false;
  const ficam = lista
    .filter((f) => {
      const id = extrairIdDaFoto(f);
      if (!id) return true;
      return idsServidor.has(String(id)) || !idsAnteriores.has(String(id));
    })
    .map((f) => {
      const id = extrairIdDaFoto(f);
      if (!id) return f;
      let atual = f;
      if (typeof overlayDe === 'function') {
        const ov = overlayDe(String(id));
        const jaTemAnotacaoLocal =
          (Array.isArray(atual.pontos) && atual.pontos.length > 0) ||
          Boolean(atual.mapaOverlay?.mapaId);
        if (ov && (!jaTemAnotacaoLocal || (ov.mapaId && atual.mapaOverlay?.mapaId !== ov.mapaId))) {
          atual = aplicarOverlay(atual, ov);
          trocou = true;
        }
      }
      const srv = porId.get(String(id));
      const versaoServidor = srv?.arquivoAtualizadoEm ?? null;
      if (!versaoServidor) return atual;
      const versaoLocal = versaoDe(atual) ?? null;
      if (versaoLocal === versaoServidor) return atual;
      if (!versaoLocal) {
        trocou = true;
        return { ...atual, meta: { ...(atual.meta || {}), fotoId: String(id), arquivoAtualizadoEm: versaoServidor } };
      }
      // Foto que este aparelho acabou de anotar: a troca só vale quando a do servidor é mais nova.
      if (Date.parse(versaoServidor) < Date.parse(versaoLocal)) return atual;
      const url = urlDeReservaDaFoto(pacienteId, id, versaoServidor);
      if (!url) return atual;
      trocou = true;
      return {
        ...atual,
        url,
        blob: null,
        meta: { ...(atual.meta || {}), fotoId: String(id), arquivoAtualizadoEm: versaoServidor },
      };
    });
  const idsLocais = new Set(ficam.map(extrairIdDaFoto).filter(Boolean).map(String));
  const urlsLocais = new Set(ficam.map((f) => f.cleanUrl || f.url).filter(Boolean).map(String));
  const novas = [];
  for (const f of servidor) {
    if (idsLocais.has(String(f.id)) || !entra(f)) continue;
    const url = urlDe(String(f.id));
    if (!url || urlsLocais.has(url)) continue;
    const categoria = categoriaDe ? categoriaDe(f) : null;
    const legendaTexto = legendaDe ? legendaDe(f) : '';
    const novaBase = {
      url,
      blob: null,
      meta: {
        fotoId: String(f.id),
        atendimentoItemId: f.atendimentoItemId ?? null,
        tipoFotoCodigo: f.tipoFotoCodigo ?? null,
        ...(categoria ? { categoria } : {}),
        ...(legendaTexto ? { legendaTexto } : {}),
        ...(f.arquivoAtualizadoEm ? { arquivoAtualizadoEm: f.arquivoAtualizadoEm } : {}),
        source: 'servidor',
      },
    };
    const ov = typeof overlayDe === 'function' ? overlayDe(String(f.id)) : null;
    novas.push(ov ? aplicarOverlay(novaBase, ov) : novaBase);
  }
  if (!trocou && novas.length === 0 && ficam.length === lista.length) return locais;
  return [...ficam, ...novas];
}

/** Versão do arquivo que a foto local conhece (`AtendimentoFotoDTO.arquivoAtualizadoEm`, ISO UTC com ms). */
export function versaoDaFotoLocal(foto) {
  return foto?.meta?.arquivoAtualizadoEm ?? null;
}

/**
 * URL de reserva do arquivo da foto da galeria: `/api/v1/pacientes/{p}/galeria/{fotoId}/arquivo?v=<epochMs>`.
 * Sem paciente ou sem fotoId devolve null; sem versão (ou versão que não é data) vai sem `?v=`.
 * O servidor exige X-Org-Id: carregue por `usePacienteGaleriaArquivoBlobUrl` com forceBlob, nunca em `<img src>`.
 *
 * @param {string | null | undefined} pacienteId
 * @param {string | null | undefined} fotoId
 * @param {string | null | undefined} arquivoAtualizadoEm ISO UTC
 * @returns {string | null}
 */
export function urlDeReservaDaFoto(pacienteId, fotoId, arquivoAtualizadoEm) {
  if (!pacienteId || !fotoId) return null;
  const base = `/api/v1/pacientes/${encodeURIComponent(String(pacienteId))}/galeria/${encodeURIComponent(String(fotoId))}/arquivo`;
  const epochMs = arquivoAtualizadoEm ? Date.parse(arquivoAtualizadoEm) : NaN;
  return Number.isFinite(epochMs) ? `${base}?v=${epochMs}` : base;
}
