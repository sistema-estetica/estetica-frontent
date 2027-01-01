import { somarDias } from '../../utils/datasClinica.js';

/** Retorno ainda de pé; realizado, reagendado e cancelado não têm o que cancelar. */
const STATUS_ABERTOS = new Set(['pendente', 'aguardando_confirmacao', 'confirmado']);
/** Até quantos dias à frente o retorno é procurado. */
const DIAS_A_FRENTE = 365;

const idDa = (linha) => String(linha?.agendaId || linha?.id || '');
const itemDoPlano = (linha) => String(linha?.planejamentoItemId || '').trim();
const ehRetorno = (linha) => String(linha?.tipoProcedimentoCodigo || '').toLowerCase() === 'retorno';

/** Agendas que o modal de cancelamento vai cancelar: o grupo inteiro ou só a clicada. */
export function agendasDoCancelamento(alvo) {
  const grupo = alvo?.groupAppointments;
  if (Array.isArray(grupo) && grupo.length > 1) return grupo;
  return alvo?.agenda ? [alvo.agenda] : [];
}

/** Itens do plano dos procedimentos (não retornos) da lista. */
function itensDosProcedimentos(agendas) {
  return new Set((agendas || []).filter((a) => !ehRetorno(a)).map(itemDoPlano).filter(Boolean));
}

/** Período em que o retorno pode estar; null quando nada do que será cancelado pode ter retorno. */
export function periodoDosRetornos(agendas, hojeIso) {
  if (itensDosProcedimentos(agendas).size === 0) return null;
  const datas = [hojeIso, ...agendas.map((a) => String(a.data || a.dataAgendamento || '').slice(0, 10))]
    .filter(Boolean)
    .sort();
  return { inicio: datas[0], fim: somarDias(datas[datas.length - 1], DIAS_A_FRENTE) };
}

/**
 * Retornos abertos ligados, pelo item do plano, aos procedimentos que serão cancelados.
 * Retorno com `procedimentoFeitoOrigemId` é de uma sessão já realizada do mesmo item: fica fora.
 */
export function retornosVinculados(linhas, agendas) {
  const itens = itensDosProcedimentos(agendas);
  const cancelando = new Set(agendas.map(idDa));
  return (linhas || []).filter(
    (l) =>
      ehRetorno(l) &&
      itens.has(itemDoPlano(l)) &&
      !l.procedimentoFeitoOrigemId &&
      !cancelando.has(idDa(l)) &&
      STATUS_ABERTOS.has(l.status),
  );
}

/** Dos retornos escolhidos, só os de procedimentos que foram mesmo cancelados. */
export function retornosDosCancelados(retornos, cancelados) {
  const itens = itensDosProcedimentos(cancelados);
  return (retornos || []).filter((r) => itens.has(itemDoPlano(r)));
}
