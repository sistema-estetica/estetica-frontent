import { useCallback, useEffect, useRef } from 'react';
import { atendimentosApi, pacientesGaleriaApi } from '../../services/api';
import { buildGaleriaArquivoFallbackPath } from '../../hooks/usePacienteGaleriaArquivoBlobUrl.js';
import { useAviso } from '../../contexts/useAviso.js';
import { PREFIXO_AVISO } from '../../services/avisos/tiposAviso.js';
import { hydrateMapaFromGet, mapLocalPontoToApi } from '../../utils/procedimentoMapaPayload.js';
import { formatGaleriaLegendaForUpload, GALERIA_CATEGORIA, normalizePacienteGaleriaResponse } from '../../utils/pacienteGaleria.js';
import { getVistaLabel } from '../../constants/vistasMapaAplicacao.js';
import { isRealUuid } from '../../utils/planejamentoDraftUtils.js';
import { somarPontosPorVista } from './useMapaAplicacaoState.js';
import { comTentativas } from './useEnvioFotosConsulta.js';
import { acompanharTarefaDoMapa, registrarDescarregadorDoMapa } from './mapaDoItemEmEnvio.js';
import { criarUrlDaFoto, useLiberarUrlsDasFotos } from './urlsDasFotosDoMapa.js';
import { convertToWebP } from '../../utils/imageUtils.js';
import { CONSULTA_PHOTO_MAX_SIDE_PX, CONSULTA_PHOTO_WEBP_QUALITY } from '../../constants/fotosConsulta.js';

const DEBOUNCE_MS = 700;
const MSG_FALHA = 'Falha ao salvar mapa de aplicação.';

function mensagemDoErro(err) {
  const doCorpo = err?.body && typeof err.body === 'object'
    ? String(err.body.message || err.body.detail || '')
    : '';
  if (err?.status >= 400 && err?.status < 500 && doCorpo) return doCorpo;
  return MSG_FALHA;
}

function marcacoesDo(pontosPorVista, invalidCatIds = []) {
  const invalidSet = new Set(Array.isArray(invalidCatIds) ? invalidCatIds.map(String) : []);
  const marcacoes = [];
  for (const [vista, lista] of Object.entries(pontosPorVista || {})) {
    const vistaCodigo = String(vista || '').trim();
    if (!vistaCodigo || !Array.isArray(lista)) continue;
    for (const p of lista) {
      const pt = mapLocalPontoToApi(p);
      let catId = pt.catalogoProcedimentoSaudeId || pt.catalogoId || null;
      if (catId && (!isRealUuid(catId) || invalidSet.has(String(catId)))) {
        catId = null;
      }
      marcacoes.push({
        anguloFotoCodigo: vistaCodigo,
        tipoGeometria: pt.tipoGeometria || 'ponto',
        quantidade: pt.quantidade,
        tamanho: pt.tamanho,
        catalogoProcedimentoSaudeId: catId,
        procedimentoIndex: pt.procedimentoIndex != null ? pt.procedimentoIndex : null,
        corHex: pt.cor || pt.corHex || null,
        vertices: pt.vertices?.length ? pt.vertices : [{ ordem: 1, posX: pt.posX, posY: pt.posY }],
      });
    }
  }
  return marcacoes;
}

/** O item existe no servidor, mas vazio: a pessoa removeu o procedimento e o servidor guardou o lugar. */
function itemSemProcedimento(consulta, itemId) {
  const item = Array.isArray(consulta?.itens) ? consulta.itens.find((i) => String(i?.id) === String(itemId)) : null;
  return Boolean(item) && !item.catalogoProcedimentoSaudeId && !item.planejamentoItemId;
}

/** P2: a mesma legenda que a foto da vista ganha hoje no encerrar (persistirMapaAplicacao.js, uploadModeloFoto). */
export const legendaDaFotoDaVista = (vista) =>
  formatGaleriaLegendaForUpload(GALERIA_CATEGORIA.MAPA, getVistaLabel(vista) || vista);

/**
 * C4: rascunho do mapa de cada item da consulta no servidor, sem procedimento feito. Salva 700 ms depois da última
 * mudança, só o item com vista suja, com as tentativas da fila de fotos (rede e 5xx; 4xx nunca) e o aviso de erro.
 * Hidrata do rascunho do item ao entrar nele e a cada aviso PROCEDIMENTO; a rebusca nunca sobrescreve vista suja.
 * O servidor troca o mapa inteiro a cada envio: nada é gravado antes da primeira leitura do item, e o que foi marcado
 * enquanto ela não chegava soma com o que já estava salvo.
 * A foto da vista sobe como foto MAPA da consulta só para o rascunho; o estado do mapa não guarda esse id, para o
 * encerrar de hoje seguir igual até a Etapa 3.
 *
 * @param {{
 *   consulta: { id: string, pacienteId: string, tipoProcedimentoCodigo?: string } | null,
 *   itemId: string | null,
 *   mapaState: ReturnType<typeof import('./useMapaAplicacaoState.js').useMapaAplicacaoState>,
 *   roleUserId: string | null,
 *   avisarErro: (mensagem: string) => void,
 *   debounceMs?: number,
 *   esperasMs?: number[],
 * }} opcoes
 */
export function useMapaRascunhoAutosave({
  consulta,
  itemId,
  mapaState,
  roleUserId,
  avisarErro,
  debounceMs = DEBOUNCE_MS,
  esperasMs,
  invalidCatIds = [],
}) {
  const consultaId = consulta?.id ?? null;
  const pacienteId = consulta?.pacienteId ?? null;
  const { pontosPorVista, fotosPorVista, fotoGaleriaIdPorVista } = mapaState;
  useLiberarUrlsDasFotos(fotosPorVista);
  const sujas = mapaState.getDirtyVistas();
  const semProcedimento = itemSemProcedimento(consulta, itemId);
  const chaveSujas = sujas.join('|');

  const atualRef = useRef(null);
  const timerRef = useRef(null);
  const pendenteRef = useRef(null);
  const filaPorItemRef = useRef(new Map());
  const fotoIdPorBlobRef = useRef(new WeakMap());
  const salvoNoServidorRef = useRef(new Set());
  const hidratadosRef = useRef(new Set());
  const primeiraLeituraRef = useRef(new Map());
  const incorporadosRef = useRef(new Set());
  const chaveAtualRef = useRef(null);
  const consultaAnteriorRef = useRef(null);
  const ordemRelerRef = useRef(0);
  const opcoesRef = useRef({ roleUserId, avisarErro, esperasMs, mapaState, invalidCatIds });

  useEffect(() => {
    atualRef.current = { consultaId, itemId, consulta, pontosPorVista, fotosPorVista, fotoGaleriaIdPorVista, sujas };
    opcoesRef.current = { roleUserId, avisarErro, esperasMs, mapaState, invalidCatIds };
  });

  const fotoDaVista = useCallback(async (tarefa, vista, foto) => {
    if (foto?.fotoGaleriaId) return String(foto.fotoGaleriaId);
    if (!(foto?.blob instanceof Blob)) return tarefa.fotoGaleriaIdPorVista?.[vista] ?? null;
    const conhecido = fotoIdPorBlobRef.current.get(foto.blob);
    if (conhecido) return conhecido;
    const { roleUserId: rid, esperasMs: esperas } = opcoesRef.current;
    const arquivo = await convertToWebP(foto.blob, CONSULTA_PHOTO_WEBP_QUALITY, CONSULTA_PHOTO_MAX_SIDE_PX);
    const dto = await comTentativas(() => pacientesGaleriaApi.upload(tarefa.pacienteId, arquivo, {
      roleUserId: rid,
      tipoFotoCodigo: 'MAPA',
      legenda: legendaDaFotoDaVista(vista),
      atendimentoId: tarefa.consultaId,
      atendimentoItemId: tarefa.itemId,
    }), esperas, () => tarefa.cancelada);
    if (!dto?.id) return null;
    fotoIdPorBlobRef.current.set(foto.blob, String(dto.id));
    return String(dto.id);
  }, []);

  /** Uma leitura por item, dividida entre a hidratação e o primeiro envio. Falhou: o próximo que precisar lê de novo. */
  const lerPrimeiraVez = useCallback((cid, iid) => {
    const chave = `${cid}:${iid}`;
    const leituras = primeiraLeituraRef.current;
    if (!leituras.has(chave)) {
      const leitura = comTentativas(() => atendimentosApi.buscarMapa(cid, iid), opcoesRef.current.esperasMs);
      leituras.set(chave, leitura);
      leitura.catch(() => {
        if (leituras.get(chave) === leitura) leituras.delete(chave);
      });
    }
    return leituras.get(chave);
  }, []);

  /** Põe na tela o que veio do servidor. Na primeira leitura do item, soma com o que já foi marcado. */
  const incorporar = useCallback((cid, iid, dto) => {
    const agora = atualRef.current;
    if (agora?.consultaId !== cid || agora?.itemId !== iid) return null;
    const chave = `${cid}:${iid}`;
    const somar = !incorporadosRef.current.has(chave);
    incorporadosRef.current.add(chave);
    if (!dto) return null;
    salvoNoServidorRef.current.add(chave);
    const { applied, data } = opcoesRef.current.mapaState.hydrateFromApi(dto, {
      preservarVistas: [...agora.sujas],
      allowEmpty: Boolean(typeof dto === 'object' && (dto.mapaId || Array.isArray(dto.marcacoes))),
      somar,
      vistasComFotoLocal: Object.keys(agora.fotosPorVista || {}).filter((v) => agora.fotosPorVista[v]),
    });
    return applied ? { agora, data, somar } : null;
  }, []);

  const salvar = useCallback(async (tarefa) => {
    if (tarefa.cancelada) return;
    // Mapa sem ponto em item sem procedimento: o servidor recusa (422) e não há o que perder. A vista segue suja e sai
    // quando o item ganhar procedimento. Com ponto, vai: o aviso do servidor é o que a pessoa precisa ver.
    const daTela = atualRef.current;
    if (daTela?.consultaId === tarefa.consultaId && itemSemProcedimento(daTela.consulta, tarefa.itemId)
      && !Object.values(tarefa.pontosPorVista || {}).some((l) => Array.isArray(l) && l.length)) return;
    const { esperasMs: esperas, avisarErro: avisar, mapaState: ms } = opcoesRef.current;
    try {
      let pontos = tarefa.pontosPorVista;
      const fotos = {};
      if (tarefa.semLeitura) {
        const dto = await lerPrimeiraVez(tarefa.consultaId, tarefa.itemId);
        if (tarefa.cancelada) return;
        if (!incorporadosRef.current.has(`${tarefa.consultaId}:${tarefa.itemId}`)) {
          incorporar(tarefa.consultaId, tarefa.itemId, dto);
        }
        const doServidor = dto ? hydrateMapaFromGet(dto) : null;
        pontos = somarPontosPorVista(doServidor?.pontosPorVista, tarefa.pontosPorVista);
        Object.assign(fotos, doServidor?.fotoGaleriaIdPorVista);
      }
      const vistas = new Set([
        ...Object.keys(tarefa.fotosPorVista || {}),
        ...Object.keys(tarefa.fotoGaleriaIdPorVista || {}),
      ]);
      for (const vista of vistas) {
        const id = await fotoDaVista(tarefa, vista, tarefa.fotosPorVista?.[vista]);
        if (id) fotos[vista] = id;
      }
      const marcacoes = marcacoesDo(pontos, opcoesRef.current.invalidCatIds);
      const chave = `${tarefa.consultaId}:${tarefa.itemId}`;
      const temSujas = Array.isArray(tarefa.sujas) && tarefa.sujas.length > 0;
      if (!marcacoes.length && !Object.keys(fotos).length && !salvoNoServidorRef.current.has(chave) && !temSujas) return;
      await comTentativas(
        () => {
          tarefa.envio = atendimentosApi.salvarMapa(
            tarefa.consultaId, tarefa.itemId, { fotoGaleriaIdPorVista: fotos, marcacoes },
          );
          return tarefa.envio;
        },
        esperas,
        () => tarefa.cancelada,
      );
      salvoNoServidorRef.current.add(chave);
      const agora = atualRef.current;
      if (agora?.consultaId !== tarefa.consultaId || agora?.itemId !== tarefa.itemId) return;
      for (const vista of tarefa.sujas) {
        const igual = agora.pontosPorVista?.[vista] === tarefa.pontosPorVista?.[vista]
          && agora.fotosPorVista?.[vista] === tarefa.fotosPorVista?.[vista];
        if (igual) ms.clearDirty(vista);
      }
    } catch (err) {
      // Item que a pessoa removeu: o mapa dele não interessa mais e as vistas seguem sujas para o item que ficou.
      if (tarefa.cancelada || err?.status === 404) return;
      console.warn('[consulta] Rascunho do mapa não salvo:', err?.message || err);
      avisar?.(mensagemDoErro(err));
    }
  }, [fotoDaVista, incorporar, lerPrimeiraVez]);

  const enfileirar = useCallback((tarefa) => {
    const fila = filaPorItemRef.current;
    const anterior = fila.get(tarefa.itemId) ?? Promise.resolve();
    const proxima = anterior.then(() => salvar(tarefa));
    fila.set(tarefa.itemId, proxima);
    acompanharTarefaDoMapa(tarefa.itemId, tarefa, proxima);
    proxima.finally(() => {
      if (fila.get(tarefa.itemId) === proxima) fila.delete(tarefa.itemId);
    });
  }, [salvar]);

  const descarregar = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    const tarefa = pendenteRef.current;
    pendenteRef.current = null;
    if (tarefa) enfileirar(tarefa);
  }, [enfileirar]);

  useEffect(() => registrarDescarregadorDoMapa((id) => {
    if (String(pendenteRef.current?.itemId) === id) descarregar();
  }), [descarregar]);

  // Troca de item (aba do lote) ou saída da consulta: o que estava esperando o debounce sai na hora, para o item dele.
  useEffect(() => descarregar, [consultaId, itemId, descarregar]);

  useEffect(() => {
    if (!consultaId || !itemId || !pacienteId || !chaveSujas) return;
    pendenteRef.current = {
      consultaId,
      itemId,
      pacienteId,
      pontosPorVista,
      fotosPorVista,
      fotoGaleriaIdPorVista,
      sujas: chaveSujas.split('|'),
      semLeitura: !incorporadosRef.current.has(`${consultaId}:${itemId}`),
    };
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(descarregar, debounceMs);
  }, [consultaId, itemId, pacienteId, chaveSujas, pontosPorVista, fotosPorVista, fotoGaleriaIdPorVista, debounceMs,
    descarregar, semProcedimento]);

  const hidratar = useCallback(async (cid, iid, pid) => {
    const chave = `${cid}:${iid}`;
    let dto;
    try {
      if (!incorporadosRef.current.has(chave)) dto = await lerPrimeiraVez(cid, iid);
      // O envio já pôs a primeira leitura na tela enquanto esta esperava: ela ficou velha, lê o estado de agora.
      if (incorporadosRef.current.has(chave)) dto = await atendimentosApi.buscarMapa(cid, iid);
    } catch (err) {
      console.warn('[consulta] Falha ao buscar o rascunho do mapa:', err?.message || err);
      return;
    }
    const feito = incorporar(cid, iid, dto);
    if (!feito) return;
    const { agora, data, somar } = feito;
    const { mapaState: ms } = opcoesRef.current;
    const preservar = new Set(agora.sujas);
    const semFotoNaTela = (vista) => somar && !agora.fotosPorVista?.[vista];
    const porVista = Object.entries(data.fotoGaleriaIdPorVista || {})
      .filter(([vista, fid]) => (!preservar.has(vista) || semFotoNaTela(vista))
        && agora.fotosPorVista?.[vista]?.fotoGaleriaId !== String(fid)
        && fotoIdPorBlobRef.current.get(agora.fotosPorVista?.[vista]?.blob) !== String(fid));
    if (!porVista.length) return;
    let itens = [];
    try {
      itens = normalizePacienteGaleriaResponse(await pacientesGaleriaApi.list(pid));
    } catch {
      itens = [];
    }
    for (const [vista, fid] of porVista) {
      const item = itens.find((i) => String(i.serverId) === String(fid));
      if (!item?.url) continue;
      try {
        const blob = await pacientesGaleriaApi.fetchArquivoBlob(item.url, {
          reserva: buildGaleriaArquivoFallbackPath(pid, fid),
        });
        const suja = atualRef.current?.sujas.includes(vista);
        if (atualRef.current?.itemId !== iid) continue;
        if (suja && (!semFotoNaTela(vista) || atualRef.current?.fotosPorVista?.[vista])) continue;
        ms.setFotoVista(vista, { displayUrl: criarUrlDaFoto(blob), fotoGaleriaId: String(fid), source: 'galeria' });
        if (!suja) ms.clearDirty(vista);
      } catch {
        /* foto indisponível — as marcações já entraram */
      }
    }
  }, [incorporar, lerPrimeiraVez]);

  // Releitura: espera o envio pendente do item (falha dele não bloqueia) e só aplica se a chave e o número de ordem ainda valem.
  const reler = useCallback((cid, iid, pid) => {
    const chave = `${cid}:${iid}`;
    const ordem = ++ordemRelerRef.current;
    const aplicar = () => {
      if (chaveAtualRef.current === chave && ordemRelerRef.current === ordem) hidratar(cid, iid, pid);
    };
    const fila = filaPorItemRef.current.get(iid);
    if (fila) fila.catch(() => {}).then(aplicar);
    else aplicar(); // sem envio pendente: lê na hora (síncrono)
  }, [hidratar]);

  // Cada item é lido uma vez por consulta. Ao voltar à consulta (nulo -> valor) só relê se o mapa em memória está vazio.
  useEffect(() => {
    const chave = consultaId && itemId ? `${consultaId}:${itemId}` : null;
    chaveAtualRef.current = chave;
    const voltou = consultaId && !consultaAnteriorRef.current;
    consultaAnteriorRef.current = consultaId;
    const { pontosPorVista: pv, fotosPorVista: fv } = atualRef.current;
    const vazio = !Object.values(pv || {}).some((l) => Array.isArray(l) && l.length)
      && !Object.values(fv || {}).some(Boolean);
    if (voltou && vazio) {
      hidratadosRef.current.clear();
      incorporadosRef.current.clear();
      primeiraLeituraRef.current.clear();
    }
    if (!chave || !pacienteId) return;
    if (hidratadosRef.current.has(chave)) return;
    hidratadosRef.current.add(chave);
    reler(consultaId, itemId, pacienteId);
  }, [consultaId, itemId, pacienteId, reler]);

  const aoAvisoDoMapa = useCallback(() => {
    const agora = atualRef.current;
    if (agora?.consultaId && agora?.itemId && pacienteId) reler(agora.consultaId, agora.itemId, pacienteId);
  }, [reler, pacienteId]);
  useAviso(PREFIXO_AVISO.PROCEDIMENTO, aoAvisoDoMapa);

  /** Salva na hora o que espera o debounce e aguarda os envios do mapa. Usado pelo encerrar e pelo "Apenas sair". */
  const aguardarMapa = useCallback(async () => {
    descarregar();
    while (filaPorItemRef.current.size > 0) {
      await Promise.allSettled([...filaPorItemRef.current.values()]);
    }
  }, [descarregar]);

  return { aguardarMapa };
}
