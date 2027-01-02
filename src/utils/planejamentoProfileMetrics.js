import { isItemFinalizado, isItemCancelado } from './planejamentoStatusUi.js';

const STATUS_RETORNO_FORA_DA_CONTA = new Set(['cancelado', 'reagendado', 'falta']);

function statusSessao(sessao) {
  return String(sessao?.statusCodigo ?? sessao?.status ?? '').trim().toLowerCase();
}

/** Estado do item: normalizado (statusItem) ou como a lista do servidor manda (statusProcedimentoCodigo). */
function statusDoItem(item) {
  return item?.statusItem ?? item?.statusProcedimentoCodigo ?? item?.statusItemNome;
}

/** Retornos (agendas tipo retorno) do item que contam como sessão: fora cancelado/reagendado/falta. */
function retornosDoItem(item) {
  // Sem importar planejamentoSessoes.js: a cadeia dele puxa services/api.js (e o Supabase).
  const sessoes = Array.isArray(item?.sessoes) ? item.sessoes : [];
  return sessoes
    .filter((s) => String(s?.tipoProcedimentoCodigo ?? '').trim().toLowerCase() === 'retorno')
    .filter((s) => !STATUS_RETORNO_FORA_DA_CONTA.has(statusSessao(s)));
}

/**
 * Contagem de sessões realizadas vs total do plano.
 * Cada item não cancelado vale 1 sessão, e cada retorno vinculado a ele vale mais 1
 * (feito quando a agenda do retorno está realizada).
 */
export function calcSessoesPlano(itens) {
  const list = Array.isArray(itens) ? itens : [];
  const naoCancelados = list.filter(
    (item) => !isItemCancelado(statusDoItem(item)),
  );
  let total = naoCancelados.length;
  let feitas = naoCancelados.filter((item) =>
    isItemFinalizado(statusDoItem(item)),
  ).length;
  for (const item of naoCancelados) {
    const retornos = retornosDoItem(item);
    total += retornos.length;
    feitas += retornos.filter((s) => statusSessao(s) === 'realizado').length;
  }
  return { feitas, total };
}

/** Fração 0–1 das sessões feitas; null quando o plano não tem sessão. */
export function progressoSessoesPlano(itens) {
  const { feitas, total } = calcSessoesPlano(itens);
  return total > 0 ? feitas / total : null;
}

/** Data de referência para card de histórico. */
export function dataReferenciaHistorico(plano) {
  if (plano?.statusCodigo === 'concluido') {
    return plano.concluidoEm ?? plano.criadoEm ?? null;
  }
  if (plano?.statusCodigo === 'encerrado') {
    return plano.encerradoEm ?? plano.criadoEm ?? null;
  }
  return plano?.criadoEm ?? null;
}

/** Motivo de encerramento — leitura defensiva; hoje provavelmente null. */
export function motivoEncerramentoPlano(plano) {
  return (
    plano?.motivoEncerramento ??
    plano?.motivoEncerramentoTexto ??
    plano?.observacaoEncerramento ??
    null
  );
}
