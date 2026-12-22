import { atendimentosApi } from '../../services/api';
import {
  camposDaLinhaSessao,
  camposDoItemServidor,
  ehLinhaConsultaSemCatalogo,
  mapearItensDaSessao,
} from './consultaServidor.js';

const idOuNulo = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());

/** Id do item do plano sem o sufixo `_retorno` que a tela dos planos põe no retorno. */
export function idDoItemDoPlano(item) {
  const bruto = item?.id || item?.planejamentoItemId || null;
  return bruto ? String(bruto).replace(/_retorno$/, '').trim() || null : null;
}

/** Fotos das faixas do procedimento: a da avaliação é da consulta e a da vista do mapa conta como mapa. */
const ehFotoDoProcedimento = (f) => {
  const tipo = String(f?.tipoFotoCodigo || '').trim().toUpperCase();
  return tipo !== 'AVALIACAO' && tipo !== 'MAPA';
};

/**
 * Card 19: "Usar item do plano" troca a sessão inteira pelo item do plano (PUT /itens/plano). No servidor, cada item
 * que sai é apagado, o rascunho do mapa é apagado (`soltarMapasDosItens`) e as fotos ficam na consulta, sem item
 * (`soltarFotosDosItens`). Esta função lista o que a pessoa perde, para a tela perguntar antes.
 *
 * A descrição que a pessoa digita no Procedimento é da consulta (`tb_atendimento.observacao_execucao`), não do item:
 * a troca não mexe nela, e a pergunta diz que ela continua (`descricaoFica`). A `temDescricao` de uma linha é a
 * descrição antiga gravada no próprio item (`itens[].observacaoExecucao`), que a tela de hoje não escreve mais.
 *
 * Entra na lista: todo procedimento da consulta que não é o item do plano escolhido; e o próprio item do plano, se já
 * está na consulta com mapa ou descrição (a troca recria o item vazio). O marcador da agenda sem catálogo
 * ("Consulta", "Avaliação"...) e a linha vazia não entram, a menos que tenham descrição ou mapa.
 *
 * @param {{
 *   procedimentosSessao: object[] | null,
 *   consulta: { itens?: object[], fotos?: object[] } | null,
 *   planejamentoItemId: string | null,
 *   mapaPorItem?: Map<string, boolean | null>,
 *   descricaoDaConsulta?: string | null,
 * }} dados `mapaPorItem`: `true` com marcações, `false` sem mapa, `null`/ausente se não deu para saber.
 *   `descricaoDaConsulta`: o texto da descrição da consulta, como está na tela.
 * @returns {{ linhas: Array<{ chave: string, nome: string, mesmoItemDoPlano: boolean, temMapa: boolean | null, temDescricao: boolean }>, fotos: number, descricaoFica: boolean } | null}
 *   `null` se nada é apagado (a troca segue sem pergunta).
 */
export function perdasAoUsarItemDoPlano({
  procedimentosSessao,
  consulta,
  planejamentoItemId,
  mapaPorItem,
  descricaoDaConsulta = null,
}) {
  const sessao = Array.isArray(procedimentosSessao) ? procedimentosSessao : [];
  const itens = Array.isArray(consulta?.itens) ? [...consulta.itens].sort((a, b) => a.ordem - b.ordem) : [];
  const fotos = Array.isArray(consulta?.fotos) ? consulta.fotos : [];
  const doPlano = idOuNulo(planejamentoItemId);
  const ligacao = mapearItensDaSessao(sessao, itens);
  const ligados = new Set(ligacao.filter(Boolean).map(String));

  const pares = sessao.map((linha, idx) => ({
    linha,
    item: ligacao[idx] ? itens.find((i) => String(i.id) === String(ligacao[idx])) ?? null : null,
    chave: `linha-${idx}`,
  }));
  // Item que o servidor tem e a tela ainda não mostra: também é apagado pela troca.
  for (const item of itens) {
    if (!ligados.has(String(item.id))) pares.push({ linha: null, item, chave: `item-${item.id}` });
  }

  const linhas = [];
  let fotosQueFicam = 0;
  for (const { linha, item, chave } of pares) {
    if (!linha && !item) continue;
    const daLinha = camposDaLinhaSessao(linha);
    const doItem = camposDoItemServidor(item);
    const nomeNaTela = String(linha?.nomeProcedimento || linha?.procedimentoNome || '').trim();
    const nome = nomeNaTela || String(item?.procedimentoNome || item?.nomeLivre || '').trim() || 'Procedimento';
    const temProcedimento = linha
      ? linha.nomeSoDeTela !== true && !ehLinhaConsultaSemCatalogo(linha)
        && Boolean(daLinha.cat || daLinha.nome || daLinha.planItemId)
      : Boolean(doItem.cat || doItem.nome || doItem.planItemId);
    const temDescricao = Boolean((daLinha.obs || doItem.obs).trim());
    const itemId = idOuNulo(item?.id);
    const temMapa = itemId ? mapaPorItem?.get(itemId) ?? null : false;
    const mesmoItemDoPlano = Boolean(doPlano) && (daLinha.planItemId === doPlano || doItem.planItemId === doPlano);

    // O próprio item do plano só é perda se já tem algo dentro; marcador e linha vazia, só com descrição ou mapa.
    const entra = mesmoItemDoPlano || !temProcedimento ? temDescricao || temMapa === true : true;
    if (!entra) continue;
    linhas.push({ chave, nome, mesmoItemDoPlano, temMapa, temDescricao });
    if (itemId) {
      fotosQueFicam += fotos.filter((f) => idOuNulo(f?.atendimentoItemId) === itemId && ehFotoDoProcedimento(f)).length;
    }
  }
  if (linhas.length === 0) return null;
  return { linhas, fotos: fotosQueFicam, descricaoFica: String(descricaoDaConsulta ?? '').trim() !== '' };
}

/**
 * Frase do que a troca não apaga: a descrição da consulta e as fotos já tiradas. `null` se não há nenhuma das duas.
 * @param {{ fotos?: number, descricaoFica?: boolean } | null | undefined} perdas
 * @returns {string | null}
 */
export function textoDoQueFica(perdas) {
  const fotos = Math.max(0, Math.trunc(Number(perdas?.fotos) || 0));
  const descricao = perdas?.descricaoFica === true;
  if (descricao && fotos === 0) return 'A descrição já escrita continua na consulta.';
  const dasFotos = fotos === 1 ? 'a foto já tirada' : `as ${fotos} fotos já tiradas`;
  if (descricao) return `A descrição e ${dasFotos} continuam na consulta.`;
  if (fotos === 1) return 'A foto já tirada continua na consulta.';
  return fotos > 1 ? `As ${fotos} fotos já tiradas continuam na consulta.` : null;
}

/**
 * Frase de uma linha da pergunta: "Botox, com mapa de aplicação e descrição" para o procedimento que sai;
 * "Mapa de aplicação e descrição de Botox" quando é o próprio item do plano que volta vazio.
 */
export function textoDaPerda({ nome, mesmoItemDoPlano, temMapa, temDescricao }) {
  const partes = [temMapa === true ? 'mapa de aplicação' : null, temDescricao ? 'descrição' : null].filter(Boolean);
  if (mesmoItemDoPlano) {
    const junto = partes.join(' e ');
    return `${junto.charAt(0).toUpperCase()}${junto.slice(1)} de ${nome}`;
  }
  return partes.length > 0 ? `${nome}, com ${partes.join(' e ')}` : nome;
}

/**
 * Rascunho do mapa de cada item da consulta: `true` com marcações, `false` sem mapa (204) ou vazio, `null` se a busca
 * falhou (não deu para saber).
 * @returns {Promise<Map<string, boolean | null>>}
 */
export async function mapasDosItensDaConsulta(consulta, buscarMapa = atendimentosApi.buscarMapa) {
  const consultaId = idOuNulo(consulta?.id);
  const ids = (Array.isArray(consulta?.itens) ? consulta.itens : []).map((i) => idOuNulo(i?.id)).filter(Boolean);
  if (!consultaId || ids.length === 0) return new Map();
  const pares = await Promise.all(
    ids.map(async (id) => {
      try {
        const mapa = await buscarMapa(consultaId, id);
        return [id, Array.isArray(mapa?.marcacoes) && mapa.marcacoes.length > 0];
      } catch {
        return [id, null];
      }
    }),
  );
  return new Map(pares);
}
