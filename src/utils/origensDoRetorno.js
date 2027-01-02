import { ehProcedimentoRetorno } from '../components/agenda/retornoOrigemUtils.js';

const CHAVE = 'procedi_retorno_origens';
const id = (v) => (v == null ? '' : String(v).replace(/_retorno$/, '').trim());
const catalogoDe = (p) => id(p?.catalogoProcedimentoSaudeId || p?.nomeProcedimentoCatalogoId || p?.catalogoId);

/** Guarda na aba qual procedimento original a pessoa escolheu para cada item (só ids): o servidor só guarda o do primeiro. */
export function lembrarOrigens(linhas) {
  const pares = (linhas || [])
    .filter((l) => l?.itemId && l.procedimentoFeitoOrigemId)
    .map((l) => [String(l.itemId), String(l.procedimentoFeitoOrigemId)]);
  if (!pares.length) return;
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify({ ...origensLembradas(), ...Object.fromEntries(pares) }));
  } catch {
    /* sem espaço: a origem é achada pelo histórico */
  }
}

function origensLembradas() {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE)) || {};
  } catch {
    return {};
  }
}

/** Alguma linha de um retorno de vários procedimentos voltou sem a própria origem. */
export const faltaOrigem = (linhas) =>
  (linhas || []).length > 1 && linhas.some((l) => l && !l.procedimentoFeitoOrigemId);

/**
 * Origem de cada linha que a perdeu ao reabrir a consulta: a lembrada na aba; a da consulta, se for do mesmo
 * procedimento; senão a do histórico, pelo item do plano e depois pelo catálogo (a mais recente).
 * `emDuvida` traz as linhas em que o histórico tinha mais de uma opção. Linha sem nenhuma opção fica como veio.
 */
export function resolverOrigens({ linhas, procedimentos, origemDaConsulta = null, atendimentoId = null }) {
  const raizes = (procedimentos || []).filter(
    (p) =>
      p?.id &&
      !ehProcedimentoRetorno(p) &&
      !/cancel/i.test(p.statusNome || '') &&
      (!atendimentoId || id(p.atendimentoId) !== id(atendimentoId)),
  );
  const quando = (p) => Date.parse(p.horaInicio || p.criadoEm || '') || 0;
  raizes.sort((a, b) => quando(b) - quando(a));
  const lembradas = origensLembradas();
  const exata = (l) => {
    const o = l?.procedimentoFeitoOrigemId || lembradas[l?.itemId];
    return o ? String(o) : null;
  };
  const usadas = new Set(linhas.map(exata).filter(Boolean));
  const emDuvida = [];

  const resolvidas = linhas.map((linha) => {
    if (!linha || linha.procedimentoFeitoOrigemId) return linha;
    const certa = exata(linha);
    if (certa) return { ...linha, procedimentoFeitoOrigemId: certa };

    const livres = raizes.filter((p) => !usadas.has(String(p.id)));
    const item = id(linha.planejamentoItemId);
    const cat = catalogoDe(linha);
    const doItem = item ? livres.filter((p) => id(p.planejamentoItemId) === item) : [];
    const opcoes = doItem.length ? doItem : cat ? livres.filter((p) => catalogoDe(p) === cat) : [];
    const daConsulta = opcoes.find((p) => String(p.id) === id(origemDaConsulta));
    const escolhida = daConsulta || opcoes[0];
    if (!escolhida) return linha;
    usadas.add(String(escolhida.id));
    const nova = { ...linha, procedimentoFeitoOrigemId: String(escolhida.id) };
    if (!daConsulta && opcoes.length > 1) emDuvida.push({ linha: nova, origem: escolhida });
    return nova;
  });
  return { linhas: resolvidas, emDuvida };
}

/**
 * Registro que esta consulta já gravou para cada linha do retorno (`null` = ainda não), pelo que está no servidor:
 * depois de recarregar, a memória da tela se perde e concluir de novo duplicaria o retorno no histórico.
 * É desta consulta o retorno do mesmo profissional, começado depois dela, com a mesma origem e o mesmo catálogo.
 * Linha de origem incerta (adivinhada pelo histórico) casa só pelo catálogo: o registro já gravado é que está certo.
 * Retoque marcado agora não aproveita registro sem retoque: é ato novo.
 */
export function registrosJaFeitos({ linhas, procedimentos, origemDaConsulta = null, iniciadoEm, roleUserId, agendaId = null, isRetoque = false, origemIncerta = [] }) {
  const inicio = Date.parse(iniciadoEm || '');
  if (!inicio) return linhas.map(() => null);
  const usados = new Set();
  return linhas.map((linha) => {
    const origem = id(linha?.procedimentoFeitoOrigemId || origemDaConsulta);
    const cat = catalogoDe(linha);
    const achado = (procedimentos || []).find(
      (p) =>
        p?.id &&
        !usados.has(p.id) &&
        !/cancel/i.test(p.statusNome || '') &&
        Date.parse(p.horaInicio || '') >= inicio &&
        id(p.roleUserId) === id(roleUserId) &&
        (origemIncerta.includes(linha)
          ? Boolean(p.procedimentoFeitoOrigemId)
          : origem ? id(p.procedimentoFeitoOrigemId) === origem : Boolean(agendaId) && id(p.agendaId) === id(agendaId)) &&
        (!cat || !catalogoDe(p) || catalogoDe(p) === cat) &&
        (!isRetoque || p.isRetoque === true),
    );
    if (achado) usados.add(achado.id);
    return achado || null;
  });
}
