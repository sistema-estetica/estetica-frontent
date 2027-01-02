import { useCallback, useEffect, useRef } from 'react';
import { atendimentosApi, pacientesGaleriaApi } from '../../services/api';
import { convertToWebP } from '../../utils/imageUtils.js';
import {
  CONSULTA_PHOTO_MAX_SIDE_PX,
  CONSULTA_PHOTO_WEBP_QUALITY,
  MAX_CONCURRENT_PHOTO_UPLOADS,
  criarLimitadorConcorrencia,
} from '../../constants/fotosConsulta.js';
import { mapearItensDaSessao, textoDasFotosNaoEnviadas } from '../consulta/consultaServidor.js';
import { mergeFotosPorId } from '../consulta/mergeFotosPorId.js';
import { formatGaleriaLegendaForUpload, GALERIA_CATEGORIA, normalizePacienteGaleriaResponse } from '../../utils/pacienteGaleria.js';
import { useAviso } from '../../contexts/useAviso.js';
import { PREFIXO_AVISO } from '../../services/avisos/tiposAviso.js';
import { marcacoesApiToOverlayPontos } from '../journey/mapeamento/mapaMarcacoesOverlayUtils.js';

const ESPERAS_MS = [2000, 4000, 8000];
const MSG_LEGENDA_NAO_ENVIADA = 'A legenda da foto não foi salva. Escreva a legenda de novo.';
/** Espera a pessoa parar de digitar antes de gravar a legenda. */
const ESPERA_LEGENDA_MS = 600;

/** Só a anotação não subiu: a foto já está no servidor (não entra no lote das que não foram enviadas). */
const MSG_ANOTACAO_NAO_ENVIADA = 'A foto foi enviada, mas a anotação não. Escreva a anotação de novo.';

/** Só erro de rede e 5xx voltam a ser tentados; 4xx nunca. */
export const deveTentarDeNovo = (err) => !err?.status || err.status >= 500;

/** Mesmo tipo que o encerrar de hoje dá às fotos do procedimento (AppRefactored, uploadProcedureCapturedPhotos). */
export function tipoDaFotoDoProcedimento(meta) {
  const categoria = String(meta?.categoria || 'depois').toLowerCase();
  if (categoria === 'antes') return 'ANTES';
  if (categoria === 'mapa') return 'MAPA';
  if (categoria === GALERIA_CATEGORIA.PRODUTO_ETIQUETA || categoria === GALERIA_CATEGORIA.OUTRO) {
    return 'PRODUTO_ETIQUETA';
  }
  return 'POS_IMEDIATO';
}

/**
 * P2: só o prefixo da legenda de hoje (`[categoria]`), para o encerrar no servidor completar com o nome do item.
 * A avaliação vai com `[avaliacao]`; a categoria fora da lista (ex.: `pos_imediato`) vira `[antes]`, como hoje.
 */
export function legendaDaFoto(origem, meta) {
  if (origem === 'avaliacao') return formatGaleriaLegendaForUpload(GALERIA_CATEGORIA.AVALIACAO);
  if (origem === 'resultado') return formatGaleriaLegendaForUpload(GALERIA_CATEGORIA.DEPOIS, LEGENDA_DO_RESULTADO);
  return formatGaleriaLegendaForUpload(String(meta?.categoria || GALERIA_CATEGORIA.DEPOIS).toLowerCase());
}

const PREFIXO_DA_LEGENDA = /^\s*\[([^\]]+)\]/;
const CATEGORIAS_DO_PREFIXO = new Set([
  GALERIA_CATEGORIA.DEPOIS,
  GALERIA_CATEGORIA.POS_IMEDIATO,
  GALERIA_CATEGORIA.PRODUTO_ETIQUETA,
  GALERIA_CATEGORIA.OUTRO,
]);

/**
 * Inverso da P2: a categoria (faixa do Step 4) da foto do procedimento que volta do servidor, pelo tipo e pelo
 * prefixo da legenda. ANTES e MAPA vêm do tipo; o resto volta pelo prefixo (`[depois]`, `[pos_imediato]`,
 * `[produto_etiqueta]`, `[outro]`).
 * `[antes]` com POS_IMEDIATO é a `pos_imediato` de hoje; sem prefixo conhecido, `PRODUTO_ETIQUETA` → `produto_etiqueta`,
 * `POS_IMEDIATO` → `pos_imediato`, e vazio/`DEPOIS` → `depois`.
 */
export function categoriaDaFotoDoServidor(tipoFotoCodigo, legenda) {
  const tipo = String(tipoFotoCodigo || '').trim().toUpperCase();
  if (tipo === 'ANTES') return GALERIA_CATEGORIA.ANTES;
  if (tipo === 'MAPA') return GALERIA_CATEGORIA.MAPA;
  const m = typeof legenda === 'string' ? legenda.match(PREFIXO_DA_LEGENDA) : null;
  const prefixo = m ? m[1].trim().toLowerCase() : '';
  if (CATEGORIAS_DO_PREFIXO.has(prefixo)) return prefixo;
  if (prefixo === GALERIA_CATEGORIA.ANTES && tipo === 'POS_IMEDIATO') return GALERIA_CATEGORIA.POS_IMEDIATO;
  if (tipo === 'PRODUTO_ETIQUETA') return GALERIA_CATEGORIA.PRODUTO_ETIQUETA;
  if (tipo === 'POS_IMEDIATO') return GALERIA_CATEGORIA.POS_IMEDIATO;
  return GALERIA_CATEGORIA.DEPOIS;
}

/**
 * Foto da vista do rascunho do mapa (`useMapaRascunhoAutosave`, `[mapa] <rótulo da vista>`): fica fora das faixas do
 * Step 4, como antes do F5 (ela só aparece no painel do mapa). A da câmera com categoria mapa sobe só com `[mapa]`.
 */
export function ehFotoDaVistaDoMapa(tipoFotoCodigo, legenda) {
  if (String(tipoFotoCodigo || '').trim().toUpperCase() !== 'MAPA' || typeof legenda !== 'string') return false;
  const m = legenda.match(PREFIXO_DA_LEGENDA);
  return Boolean(m) && m[1].trim().toLowerCase() === GALERIA_CATEGORIA.MAPA && legenda.slice(m[0].length).trim() !== '';
}

/** Texto que a profissional escreveu na foto: a legenda sem a categoria. A de avaliação e a de mapa são do sistema. */
export function textoDaLegenda(tipoFotoCodigo, legenda) {
  const tipo = String(tipoFotoCodigo || '').trim().toUpperCase();
  if (tipo === 'MAPA' || tipo === 'AVALIACAO' || typeof legenda !== 'string') return '';
  return legenda.replace(PREFIXO_DA_LEGENDA, '').trim();
}

class UploadAbortadoPorRemocao extends Error {}

export async function comTentativas(fn, esperasMs = ESPERAS_MS, deveAbortar = null) {
  for (let tentativa = 0; ; tentativa += 1) {
    if (deveAbortar?.()) throw new UploadAbortadoPorRemocao();
    try {
      return await fn();
    } catch (err) {
      if (err instanceof UploadAbortadoPorRemocao) throw err;
      if (deveAbortar?.()) throw new UploadAbortadoPorRemocao();
      if (!deveTentarDeNovo(err) || tentativa >= esperasMs.length) throw err;
      await new Promise((resolve) => setTimeout(resolve, esperasMs[tentativa]));
      if (deveAbortar?.()) throw new UploadAbortadoPorRemocao();
    }
  }
}

const fotoIdDe = (foto, fotoIdPorBlob) =>
  foto?.meta?.fotoId ?? (foto?.blob ? fotoIdPorBlob.get(foto.blob) : null) ?? null;

const ehRetorno = (consulta) => String(consulta?.tipoProcedimentoCodigo || '').toLowerCase() === 'retorno';
const LEGENDA_DO_RESULTADO = 'Resultado do retorno';
const ehResultado = (f) => String(f?.tipoFotoCodigo || '').toUpperCase() === 'DEPOIS';
const ehAvaliacao = (f) => String(f?.tipoFotoCodigo || '').toUpperCase() === 'AVALIACAO';

const TIPO_DA_ORIGEM = { avaliacao: 'AVALIACAO', resultado: 'DEPOIS' };
const SEM_LINHAS = [];
/** Dona da foto do servidor quando é a aba ativa (lista ao vivo); as outras abas são o índice da linha. */
const ABA_ATIVA = 'ativa';

/** Grava o fotoId na foto do blob e tira a cópia que uma rebusca tenha trazido antes da resposta do envio. */
function comFotoId(lista, blob, fotoId) {
  if (!Array.isArray(lista) || !lista.some((f) => f?.blob === blob)) return lista;
  return lista
    .filter((f) => f?.blob === blob || f?.blob || f?.meta?.fotoId !== fotoId)
    .map((f) => {
      if (f?.blob === blob) {
        if (f.meta) f.meta.fotoId = fotoId;
        f.fotoId = fotoId;
        return { ...f, fotoId, meta: { ...(f.meta || {}), fotoId } };
      }
      return f;
    });
}

/** F1: grava a versão do arquivo (`arquivoAtualizadoEm`) na foto do `fotoId` (pela meta ou pelo blob que a subiu). */
function comVersao(lista, fotoId, versao, fotoIdPorBlob) {
  if (!Array.isArray(lista) || !versao) return lista;
  const daFoto = (f) => String(fotoIdDe(f, fotoIdPorBlob) ?? '') === String(fotoId);
  if (!lista.some((f) => daFoto(f) && f?.meta?.arquivoAtualizadoEm !== versao)) return lista;
  return lista.map((f) => (daFoto(f) ? { ...f, meta: { ...(f.meta || {}), arquivoAtualizadoEm: versao } } : f));
}

/** Resposta de `fotoAnotada` quando a anotação ainda vai subir (foto em envio, ou foto que vai subir já anotada). */
const PENDENTE = Object.freeze({ estado: 'pendente' });

/**
 * C3: cada foto tirada na consulta sobe na hora, pelo aparelho que a tirou, com a consulta, o item e o tipo (Y7).
 * B5: remover e anotar foto já enviada viram ações do servidor (só com `fotoId`, P4).
 * P5: a fila mora no nível do AppRefactored e cada envio leva a consulta de quando a foto foi tirada; se a consulta
 * já fechou, o servidor guarda a foto só na galeria.
 * Retorno: a lista `fotosAvaliacao` é a das fotos do resultado (tipo DEPOIS) e nenhuma foto leva item, porque o
 * procedimento só nasce no "Concluir Retorno", que liga cada foto a ele (`atendimentosApi.ligarFoto`).
 *
 * @param {{
 *   consulta: { id: string, pacienteId: string, tipoProcedimentoCodigo?: string, itens?: object[] } | null,
 *   roleUserId: string | null,
 *   fotosAvaliacao: Array<{ blob?: Blob, meta?: object }>,
 *   fotosProcedimento: Array<{ blob?: Blob, meta?: object }>,
 *   procedimentosSessao?: Array<{ fotosSnapshot?: Array<{ blob?: Blob, meta?: object }> }>,
 *   itemDoProcedimentoAtivo: string | null,
 *   aparelho: { setEvaluationCapturedPhotos: Function, setProcedureCapturedPhotos: Function,
 *     setProcedimentosSessao?: Function },
 *   avisarErro: (mensagem: string) => void,
 *   esperasMs?: number[],
 * }} opcoes
 */
export function useEnvioFotosConsulta({
  consulta,
  roleUserId,
  fotosAvaliacao,
  fotosProcedimento,
  procedimentosSessao = SEM_LINHAS,
  itemDoProcedimentoAtivo,
  aparelho,
  avisarErro,
  esperasMs = ESPERAS_MS,
}) {
  const vistosRef = useRef(new WeakSet());
  const envioPorBlobRef = useRef(new Map());
  const fotoIdPorBlobRef = useRef(new WeakMap());
  const pendentesRef = useRef(new Set());
  /** Fotos cujo envio falhou (depois das tentativas): continuam só no aparelho. */
  const naoEnviadasRef = useRef(new WeakSet());
  /** Lote por origem: envios em andamento e falhas; o aviso sai uma vez, quando o último envio da origem termina. */
  const loteRef = useRef({ avaliacao: { emAndamento: 0, falhas: 0 }, procedimento: { emAndamento: 0, falhas: 0 }, resultado: { emAndamento: 0, falhas: 0 } });
  const aparelhoRef = useRef(aparelho);
  const avisarRef = useRef(avisarErro);
  const esperasRef = useRef(esperasMs);
  const itemAtivoRef = useRef(itemDoProcedimentoAtivo);
  const fotosRef = useRef({ avaliacao: fotosAvaliacao, procedimento: fotosProcedimento, sessao: procedimentosSessao });
  const idsServidorRef = useRef({ consultaId: null, ids: new Set() });
  /** Fotos da vista do mapa já vistas na galeria: não entram e não fazem buscar a galeria de novo. */
  const foraDasFaixasRef = useRef(new Set());
  const uploadLimiterRef = useRef(null);
  if (!uploadLimiterRef.current) {
    uploadLimiterRef.current = criarLimitadorConcorrencia(MAX_CONCURRENT_PHOTO_UPLOADS);
  }

  useEffect(() => {
    aparelhoRef.current = aparelho;
    avisarRef.current = avisarErro;
    esperasRef.current = esperasMs;
    itemAtivoRef.current = itemDoProcedimentoAtivo;
  });

  const rastrear = useCallback((promessa) => {
    pendentesRef.current.add(promessa);
    promessa.finally(() => pendentesRef.current.delete(promessa)).catch(() => {});
    return promessa;
  }, []);

  const gravarFotoId = useCallback((blob, fotoId) => {
    fotoIdPorBlobRef.current.set(blob, fotoId);
    const ap = aparelhoRef.current;
    ap.setEvaluationCapturedPhotos((prev) => comFotoId(prev, blob, fotoId));
    ap.setProcedureCapturedPhotos((prev) => comFotoId(prev, blob, fotoId));
    ap.setProcedimentosSessao?.((prev) => {
      if (!Array.isArray(prev) || !prev.some((p) => p?.fotosSnapshot?.some((f) => f?.blob === blob))) return prev;
      return prev.map((p) => (p?.fotosSnapshot ? { ...p, fotosSnapshot: comFotoId(p.fotosSnapshot, blob, fotoId) } : p));
    });
  }, []);

  const gravarVersao = useCallback((fotoId, versao) => {
    if (!fotoId || !versao) return;
    const mapa = fotoIdPorBlobRef.current;
    const ap = aparelhoRef.current;
    ap.setEvaluationCapturedPhotos((prev) => comVersao(prev, fotoId, versao, mapa));
    ap.setProcedureCapturedPhotos((prev) => comVersao(prev, fotoId, versao, mapa));
    ap.setProcedimentosSessao?.((prev) => {
      if (!Array.isArray(prev)) return prev;
      let mudou = false;
      const proximo = prev.map((p) => {
        if (!p?.fotosSnapshot) return p;
        const nova = comVersao(p.fotosSnapshot, fotoId, versao, mapa);
        if (nova === p.fotosSnapshot) return p;
        mudou = true;
        return { ...p, fotosSnapshot: nova };
      });
      return mudou ? proximo : prev;
    });
  }, []);

  /**
   * PUT do arquivo anotado (com as tentativas). Relança o erro depois da última tentativa: quem chamou decide o
   * aviso. Devolve a resposta do servidor (`{ id, arquivoAtualizadoEm }`) e grava a versão nova na foto.
   */
  const anotarNoServidor = useCallback(async (envio, fotoId, blob) => {
    const webp = await convertToWebP(blob, CONSULTA_PHOTO_WEBP_QUALITY, CONSULTA_PHOTO_MAX_SIDE_PX);
    const r = await comTentativas(() => atendimentosApi.anotarFoto(envio.atendimentoId, fotoId, webp), esperasRef.current);
    const versao = r?.arquivoAtualizadoEm ?? null;
    gravarVersao(fotoId, versao);
    return { estado: 'salva', arquivoAtualizadoEm: versao };
  }, [gravarVersao]);

  /** fotoId → último texto gravado (ou indo). Falhou: sai daqui e a próxima chamada tenta de novo. */
  const legendasGravadasRef = useRef(new Map());
  /** Uma gravação por vez por foto: a resposta atrasada de um texto velho nunca fica por cima do novo. */
  const filaLegendasRef = useRef(new Map());

  /** Grava as legendas escritas neste aparelho que o servidor ainda não tem. Foto ainda subindo espera o fotoId. */
  const gravarLegendas = useCallback((atendimentoId) => {
    for (const foto of fotosRef.current.procedimento || []) {
      const fotoId = foto?.meta?.legendaEditada ? fotoIdDe(foto, fotoIdPorBlobRef.current) : null;
      const texto = (foto?.meta?.legendaTexto ?? '').trim();
      const gravadas = legendasGravadasRef.current;
      if (!fotoId || gravadas.get(fotoId) === texto) continue;
      gravadas.set(fotoId, texto);
      const anterior = filaLegendasRef.current.get(fotoId) ?? Promise.resolve();
      const envio = anterior.then(async () => {
        if (gravadas.get(fotoId) !== texto) return; // já há um texto mais novo na fila
        try {
          await comTentativas(() => atendimentosApi.legendaDaFoto(atendimentoId, fotoId, texto), esperasRef.current);
        } catch (err) {
          console.warn('[consulta] Legenda da foto não enviada:', err?.message || err);
          if (gravadas.get(fotoId) !== texto) return;
          gravadas.delete(fotoId);
          avisarRef.current?.(MSG_LEGENDA_NAO_ENVIADA);
        }
      });
      filaLegendasRef.current.set(fotoId, envio);
      rastrear(envio);
    }
  }, [rastrear]);

  const removerNoServidor = useCallback(async (atendimentoId, fotoId) => {
    try {
      await comTentativas(() => atendimentosApi.removerFoto(atendimentoId, fotoId), esperasRef.current);
    } catch (err) {
      console.warn('[consulta] Foto removida no aparelho e não no servidor:', err?.message || err);
    }
  }, []);

  const enviar = useCallback((foto, origem, base) => {
    const blob = foto.blob;
    const envio = {
      atendimentoId: base.atendimentoId,
      origem,
      removida: false,
      anotadaCom: null,
      promessa: null,
    };
    envioPorBlobRef.current.set(blob, envio);
    const lote = loteRef.current[origem];
    lote.emAndamento += 1;
    envio.promessa = rastrear((async () => {
      try {
        const dto = await uploadLimiterRef.current(async () => {
          if (envio.removida) throw new UploadAbortadoPorRemocao();
          const webp = await convertToWebP(blob, CONSULTA_PHOTO_WEBP_QUALITY, CONSULTA_PHOTO_MAX_SIDE_PX);
          if (envio.removida) throw new UploadAbortadoPorRemocao();
          return comTentativas(() => pacientesGaleriaApi.upload(base.pacienteId, webp, {
            roleUserId: base.roleUserId,
            tipoFotoCodigo: TIPO_DA_ORIGEM[origem] ?? tipoDaFotoDoProcedimento(foto.meta),
            legenda: legendaDaFoto(origem, foto.meta),
            atendimentoId: base.atendimentoId,
            atendimentoItemId: origem === 'procedimento' && !base.retorno ? base.itemId : null,
          }), esperasRef.current, () => envio.removida);
        });
        const fotoId = dto?.id;
        if (!fotoId) return;
        if (envio.removida) {
          await removerNoServidor(envio.atendimentoId, fotoId);
          return;
        }
        if (envio.anotadaCom) {
          vistosRef.current.add(envio.anotadaCom);
          gravarFotoId(envio.anotadaCom, fotoId);
          // A anotação feita durante o envio: o editor já resolveu 'pendente', então o aviso de falha sai daqui.
          try {
            await anotarNoServidor(envio, fotoId, envio.anotadaCom);
          } catch (err) {
            console.warn('[consulta] Foto anotada não enviada:', err?.message || err);
            avisarRef.current?.(MSG_ANOTACAO_NAO_ENVIADA);
          }
          return;
        }
        gravarFotoId(blob, fotoId);
      } catch (err) {
        if (err instanceof UploadAbortadoPorRemocao) return;
        console.warn('[consulta] Foto não enviada:', err?.message || err);
        naoEnviadasRef.current.add(envio.anotadaCom ?? blob);
        if (envio.anotadaCom) vistosRef.current.delete(envio.anotadaCom);
        lote.falhas += 1;
      } finally {
        envioPorBlobRef.current.delete(blob);
        lote.emAndamento -= 1;
        if (lote.emAndamento === 0 && lote.falhas > 0) {
          const falhas = lote.falhas;
          lote.falhas = 0;
          avisarRef.current?.(textoDasFotosNaoEnviadas(falhas, origem));
        }
      }
    })());
  }, [anotarNoServidor, gravarFotoId, rastrear, removerNoServidor]);

  const consultaId = consulta?.id ?? null;
  const retorno = ehRetorno(consulta);
  const consultaPacienteId = consulta?.pacienteId ?? null;
  useEffect(() => {
    if (!consultaId || !consultaPacienteId) return;
    const base = { atendimentoId: consultaId, pacienteId: consultaPacienteId, roleUserId, retorno };
    const novas = (lista, origem) => {
      for (const foto of Array.isArray(lista) ? lista : []) {
        const blob = foto?.blob;
        if (!blob || vistosRef.current.has(blob)) continue;
        vistosRef.current.add(blob);
        if (foto.meta?.fotoId) continue;
        enviar(foto, origem, { ...base, itemId: itemAtivoRef.current });
      }
    };
    novas(fotosAvaliacao, retorno ? 'resultado' : 'avaliacao');
    novas(fotosProcedimento, 'procedimento');
  }, [consultaId, consultaPacienteId, retorno, roleUserId, fotosAvaliacao, fotosProcedimento, enviar]);

  // Y11: a rebusca (F5, outro aparelho, aviso GALERIA) junta as fotos do servidor por fotoId. Cada foto do
  // procedimento vai para a aba do seu item (`atendimentoItemId`): a ativa na lista ao vivo, as outras no
  // `fotosSnapshot` da linha, que a troca de aba restaura. Foto sem item entra na aba ativa, como antes; foto de item
  // sem aba espera a aba existir. A categoria (faixa) volta pelo tipo e pela legenda (inverso da P2). A foto da vista
  // do mapa não entra em faixa nenhuma (antes do F5 ela não estava em nenhuma).
  const fotosServidor = consultaId ? consulta.fotos : null;
  /** Item do servidor de cada linha da sessão; muda só quando a ligação aba ↔ item muda. */
  const chaveAbas = consultaId
    ? mapearItensDaSessao(procedimentosSessao, consulta.itens).map((id) => id ?? '').join('|')
    : '';
  useEffect(() => {
    fotosRef.current = { avaliacao: fotosAvaliacao, procedimento: fotosProcedimento, sessao: procedimentosSessao };
  }, [fotosAvaliacao, fotosProcedimento, procedimentosSessao]);

  // Legenda digitada: grava quando a pessoa para de digitar (e quando a foto, que ainda subia, ganha o fotoId).
  useEffect(() => {
    if (!consultaId || !(fotosProcedimento || []).some((f) => f?.meta?.legendaEditada)) return undefined;
    const t = setTimeout(() => gravarLegendas(consultaId), ESPERA_LEGENDA_MS);
    return () => clearTimeout(t);
  }, [consultaId, fotosProcedimento, gravarLegendas]);
  useEffect(() => {
    if (!consultaId || !consultaPacienteId || !Array.isArray(fotosServidor)) return undefined;
    let cancelado = false;
    const daPrimeiraLista = retorno ? ehResultado : ehAvaliacao;
    const anteriores = idsServidorRef.current.consultaId === consultaId ? idsServidorRef.current.ids : new Set();
    const itemAtivo = itemDoProcedimentoAtivo != null ? String(itemDoProcedimentoAtivo) : null;
    const abas = chaveAbas.split('|').map((id) => id || null);
    const donaDa = (f) => {
      const item = f.atendimentoItemId != null ? String(f.atendimentoItemId) : null;
      if (!item || item === itemAtivo) return ABA_ATIVA;
      const indice = abas.indexOf(item);
      return indice >= 0 ? indice : null;
    };
    const { avaliacao, procedimento, sessao } = fotosRef.current;
    const locais = [
      ...(avaliacao || []),
      ...(procedimento || []),
      ...(Array.isArray(sessao) ? sessao : []).flatMap((linha) => linha?.fotosSnapshot || []),
    ];
    /** Fotos que o aparelho já tem em alguma aba: nunca entram de novo (nem na aba que a troca vai restaurar). */
    const noAparelho = new Set(locais.map((f) => fotoIdDe(f, fotoIdPorBlobRef.current)).filter(Boolean).map(String));
    /** F1: versão (`arquivoAtualizadoEm`) que o aparelho conhece de cada foto; foto sem versão na meta não conta. */
    const versaoNoAparelho = new Map();
    for (const f of locais) {
      const id = fotoIdDe(f, fotoIdPorBlobRef.current);
      if (id && f?.meta?.arquivoAtualizadoEm) versaoNoAparelho.set(String(id), f.meta.arquivoAtualizadoEm);
    }
    const foraDasFaixas = foraDasFaixasRef.current;
    const versaoMudou = (f) => {
      const local = versaoNoAparelho.get(String(f.id));
      return Boolean(local) && Boolean(f.arquivoAtualizadoEm) && local !== f.arquivoAtualizadoEm;
    };
    const faltam = fotosServidor.some((f) => (!noAparelho.has(String(f.id)) && !foraDasFaixas.has(String(f.id))
      && (daPrimeiraLista(f) || donaDa(f) !== null)) || versaoMudou(f));
    const avaliacoesSemOverlayLocal = fotosServidor.some((f) => {
      if (!ehAvaliacao(f)) return false;
      const fid = String(f.id);
      const local = (aparelhoRef.current?.evaluationCapturedPhotos || []).find(
        (lf) => String(lf?.meta?.fotoId || lf?.fotoId || lf?.id || '') === fid,
      );
      return Boolean(local) && !local.mapaOverlay && !(Array.isArray(local.pontos) && local.pontos.length > 0);
    });
    const precisaGaleria = faltam || avaliacoesSemOverlayLocal;
    (async () => {
      const urls = new Map();
      const legendas = new Map();
      const overlaysPorFotoId = new Map();
      if (precisaGaleria) {
        try {
          const r = await pacientesGaleriaApi.list(consultaPacienteId);
          const itens = Array.isArray(r) ? r : (r?.fotos || r?.itens || []);
          for (const item of itens) {
            if (!item?.id) continue;
            const itemId = String(item.id);
            if (item.url) urls.set(itemId, item.url);
            legendas.set(itemId, item.legenda ?? null);
            const rawOverlay = item.mapaOverlay ?? item.mapa_overlay ?? null;
            if (rawOverlay && typeof rawOverlay === 'object') {
              const pontos = marcacoesApiToOverlayPontos(rawOverlay.marcacoes, rawOverlay.procedimentos);
              overlaysPorFotoId.set(itemId, {
                ...rawOverlay,
                mapaId: rawOverlay.mapaId || rawOverlay.id || null,
                anguloFotoCodigo: rawOverlay.anguloFotoCodigo || rawOverlay.anguloCodigo || null,
                pontos,
              });
            }
          }
        } catch (err) {
          console.warn('[consulta] Falha ao buscar as URLs das fotos:', err?.message || err);
        }
      }
      if (cancelado) return;
      for (const f of fotosServidor) {
        if (ehFotoDaVistaDoMapa(f.tipoFotoCodigo, legendas.get(String(f.id)))) foraDasFaixas.add(String(f.id));
      }
      const urlDe = (id) => urls.get(id) ?? null;
      const overlayDe = (id) => overlaysPorFotoId.get(id) ?? null;
      const daAba = (aba) => ({
        idsAnteriores: anteriores,
        urlDe,
        entra: (f) => !daPrimeiraLista(f) && donaDa(f) === aba && !noAparelho.has(String(f.id))
          && !foraDasFaixas.has(String(f.id)),
        legendaDe: (f) => textoDaLegenda(f.tipoFotoCodigo, legendas.get(String(f.id))),
        categoriaDe: (f) => categoriaDaFotoDoServidor(f.tipoFotoCodigo, legendas.get(String(f.id)) ?? null),
        pacienteId: consultaPacienteId,
      });
      const ap = aparelhoRef.current;
      ap.setEvaluationCapturedPhotos((prev) => mergeFotosPorId(prev, fotosServidor, {
        idsAnteriores: anteriores,
        urlDe,
        overlayDe,
        entra: daPrimeiraLista,
        pacienteId: consultaPacienteId,
      }));
      ap.setProcedureCapturedPhotos((prev) => mergeFotosPorId(prev, fotosServidor, daAba(ABA_ATIVA)));
      ap.setProcedimentosSessao?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        let mudou = false;
        const proximo = prev.map((linha, indice) => {
          if (!abas[indice] || abas[indice] === itemAtivo) return linha;
          const lista = Array.isArray(linha?.fotosSnapshot) ? linha.fotosSnapshot : [];
          const nova = mergeFotosPorId(lista, fotosServidor, daAba(indice));
          if (nova === lista) return linha;
          mudou = true;
          return { ...linha, fotosSnapshot: nova };
        });
        return mudou ? proximo : prev;
      });
      idsServidorRef.current = { consultaId, ids: new Set(fotosServidor.map((f) => String(f.id))) };
    })();
    return () => {
      cancelado = true;
    };
  }, [consultaId, consultaPacienteId, retorno, fotosServidor, itemDoProcedimentoAtivo, chaveAbas]);

  // Sincronização em tempo real via SSE (GALERIA_FOTO_ANOTADA):
  // Quando uma aba salva anotações no mapa, hidrata o mapaOverlay e pontos nas fotos da avaliação no outro aparelho
  const sincronizarMapasGaleria = useCallback(async () => {
    if (!consultaPacienteId) return;
    try {
      const gravadasAntes = new Map(legendasGravadasRef.current);
      const resp = await pacientesGaleriaApi.list(consultaPacienteId);
      const itens = normalizePacienteGaleriaResponse(resp);
      const mapaPorFotoId = new Map();
      const legendaPorFotoId = new Map();
      const fotosGaleriaIds = new Set();
      for (const item of itens) {
        const fid = item?.serverId || item?.id;
        if (fid) {
          fotosGaleriaIds.add(String(fid));
          mapaPorFotoId.set(String(fid), item.mapaOverlay || null);
          legendaPorFotoId.set(String(fid), textoDaLegenda(item.tipoFotoCodigo, item.legenda));
        }
      }
      if (fotosGaleriaIds.size === 0) return;
      const ap = aparelhoRef.current;
      // Legenda escrita em outro aparelho. A que este aparelho escreveu e ainda não gravou (ou gravou durante a busca) fica.
      ap?.setProcedureCapturedPhotos?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        let mudou = false;
        const next = prev.map((f) => {
          const id = fotoIdDe(f, fotoIdPorBlobRef.current);
          const doServidor = id ? legendaPorFotoId.get(String(id)) : undefined;
          const local = (f?.meta?.legendaTexto ?? '').trim();
          if (doServidor === undefined || doServidor === local) return f;
          const gravada = legendasGravadasRef.current.get(id);
          if (f.meta?.legendaEditada && (gravada !== local || gravadasAntes.get(id) !== gravada)) return f;
          mudou = true;
          return { ...f, meta: { ...(f.meta || {}), legendaTexto: doServidor, legendaEditada: false } };
        });
        return mudou ? next : prev;
      });
      ap?.setEvaluationCapturedPhotos?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        let mudou = false;
        const next = prev.map((f) => {
          const fid = f?.meta?.fotoId || f?.fotoId || f?.id;
          if (!fid || !fotosGaleriaIds.has(String(fid))) return f;
          const overlay = mapaPorFotoId.get(String(fid));
          if (!overlay) {
            // Protege foto local ainda não persistida no servidor contra wipe por SSE durante edição concorrente
            const jaPersistidaNoServidor = Boolean(f.mapaId || f.mapaOverlay?.mapaId);
            if (!jaPersistidaNoServidor) return f;
            if ((Array.isArray(f.pontos) && f.pontos.length > 0) || f.mapaOverlay || f.isAnnotated) {
              mudou = true;
              return {
                ...f,
                mapaId: null,
                mapaOverlay: null,
                pontos: [],
                procedimentosMapeados: [],
                isAnnotated: false,
                meta: {
                  ...(f.meta || {}),
                  annotated: false,
                },
              };
            }
            return f;
          }
          const pontos = marcacoesApiToOverlayPontos(overlay.marcacoes, overlay.procedimentos);
          const anguloFotoCodigo = overlay.anguloFotoCodigo || overlay.anguloCodigo || f.anguloFotoCodigo || null;
          const mesmosPontos = JSON.stringify(f.pontos || []) === JSON.stringify(pontos || []);
          const mesmosProcs =
            JSON.stringify(f.mapaOverlay?.procedimentos || []) ===
            JSON.stringify(overlay.procedimentos || []);

          if (
            f.mapaOverlay?.mapaId === overlay.mapaId &&
            (f.anguloFotoCodigo || null) === anguloFotoCodigo &&
            mesmosPontos &&
            mesmosProcs
          ) {
            return f;
          }
          mudou = true;
          return {
            ...f,
            ...(overlay.mapaId ? { mapaId: overlay.mapaId } : {}),
            ...(anguloFotoCodigo ? { anguloFotoCodigo } : {}),
            mapaOverlay: { ...overlay, pontos },
            pontos,
            procedimentosMapeados: overlay.procedimentos || f.procedimentosMapeados || [],
            isAnnotated: (pontos || []).length > 0,
            meta: {
              ...(f.meta || {}),
              ...(anguloFotoCodigo ? { anguloFotoCodigo } : {}),
              annotated: (pontos || []).length > 0,
            },
          };
        });
        return mudou ? next : prev;
      });
    } catch (err) {
      console.warn('[consulta] Falha ao sincronizar mapa overlay via SSE:', err?.message || err);
    }
  }, [consultaPacienteId]);

  useAviso(PREFIXO_AVISO.GALERIA, (msg) => {
    if (msg?.tipo === 'aviso') {
      sincronizarMapasGaleria();
    }
  });

  /** B5: chamado pelo botão de remover de hoje, antes de tirar a foto da lista. */
  const fotoRemovida = useCallback((foto) => {
    if (!consultaId || !foto) return;
    const fotoId = fotoIdDe(foto, fotoIdPorBlobRef.current);
    if (fotoId) {
      rastrear(removerNoServidor(consultaId, fotoId));
      return;
    }
    const envio = foto.blob ? envioPorBlobRef.current.get(foto.blob) : null;
    if (envio) envio.removida = true;
  }, [consultaId, rastrear, removerNoServidor]);

  /**
   * B5/F1: chamado pelo editor ANTES de a anotação substituir a foto na lista (o `meta.fotoId` segue para a nova).
   * Devolve uma Promise que:
   * - foto já no servidor (`fotoId`): resolve `{ estado: 'salva', arquivoAtualizadoEm }` só depois do 2xx do PUT
   *   (com as tentativas) e rejeita com o erro depois da última tentativa — sem aviso aqui: quem avisa é o editor;
   * - foto ainda subindo: guarda o blob anotado para subir com o envio e resolve `{ estado: 'pendente' }`;
   * - foto cujo envio falhou (ou sem envio): o blob anotado vai subir como foto nova quando entrar na lista
   *   (decisão 2: exceção ao F5, a tela avisa) e resolve `{ estado: 'pendente' }`.
   * Sem consulta resolve `{ estado: 'pendente' }`: a foto sobe pelo fluxo de hoje.
   * @returns {Promise<{ estado: 'salva' | 'pendente', arquivoAtualizadoEm?: string | null }>}
   */
  const fotoAnotada = useCallback((foto, blobNovo, origem) => {
    if (!consultaId || !foto || !blobNovo) return Promise.resolve(PENDENTE);
    const fotoId = fotoIdDe(foto, fotoIdPorBlobRef.current);
    const envio = foto.blob ? envioPorBlobRef.current.get(foto.blob) : null;
    // Os pontos vivem no mapa, não na imagem: a mesma foto de volta não é regravada e o original no servidor fica intacto.
    if (blobNovo === foto.blob && (fotoId || envio)) {
      return Promise.resolve(fotoId ? { estado: 'salva', arquivoAtualizadoEm: foto.meta?.arquivoAtualizadoEm ?? null } : PENDENTE);
    }
    if (fotoId) {
      vistosRef.current.add(blobNovo);
      fotoIdPorBlobRef.current.set(blobNovo, fotoId);
      const promessa = anotarNoServidor({ atendimentoId: consultaId, origem }, fotoId, blobNovo);
      rastrear(promessa);
      return promessa.catch((err) => {
        console.warn('[consulta] Foto anotada não enviada:', err?.message || err);
        throw err;
      });
    }
    if (envio) {
      vistosRef.current.add(blobNovo);
      envio.anotadaCom = blobNovo;
      return Promise.resolve(PENDENTE);
    }
    // Envio falhou (ou nunca houve): a foto anotada substitui a original e sobe como foto nova.
    if (foto.blob) naoEnviadasRef.current.delete(foto.blob);
    vistosRef.current.delete(blobNovo);
    return Promise.resolve(PENDENTE);
  }, [anotarNoServidor, consultaId, rastrear]);

  /**
   * Espera todos os envios (com as tentativas) terminarem. Usado pelo encerrar e pelo "Apenas sair". Devolve quantas
   * fotos ainda na tela não subiram (o envio falhou e elas ficaram só no aparelho).
   * @returns {Promise<number>}
   */
  const aguardarPendentes = useCallback(async () => {
    const esperar = async () => {
      while (pendentesRef.current.size > 0) {
        await Promise.allSettled([...pendentesRef.current]);
      }
    };
    await esperar();
    // Depois dos envios: a foto que ainda subia já tem o fotoId para receber a legenda.
    if (consultaId) gravarLegendas(consultaId);
    await esperar();
    const { avaliacao, procedimento, sessao } = fotosRef.current;
    const naTela = [
      ...(avaliacao || []),
      ...(procedimento || []),
      ...(Array.isArray(sessao) ? sessao : []).flatMap((linha) => linha?.fotosSnapshot || []),
    ];
    const naoEnviadas = new Set(
      naTela.filter((f) => f?.blob && !f.meta?.fotoId && naoEnviadasRef.current.has(f.blob)).map((f) => f.blob),
    );
    return naoEnviadas.size;
  }, [consultaId, gravarLegendas]);

  const obterFotoId = useCallback((foto) => fotoIdDe(foto, fotoIdPorBlobRef.current), []);

  return { fotoRemovida, fotoAnotada, aguardarPendentes, obterFotoId };
}
