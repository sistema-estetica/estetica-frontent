/**
 * Ponte entre a fila da consulta (DELETE e PATCH do item) e o rascunho do mapa (PUT do mapa), que têm filas separadas.
 * Sem ela o PUT chega depois de o item perder o procedimento: o servidor recusa com 422 ou, se o corpo ainda leva o
 * procedimento removido, grava-o de volta no item.
 */

/** Teto da espera: a fila da consulta é única, e um PUT preso na rede não pode segurar os outros envios dela. */
const ESPERA_MAXIMA_MS = 5000;

/** @type {Map<string, Set<{ cancelada?: boolean, envio?: Promise<any>, fim?: Promise<any> }>>} */
const tarefasPorItem = new Map();
const saindo = new Set();
const descarregadores = new Set();

const tarefasDo = (itemId) => [...(tarefasPorItem.get(String(itemId)) ?? [])];

async function esperarAte(promessas, ms) {
  let timer;
  await Promise.race([
    Promise.allSettled(promessas),
    new Promise((resolve) => {
      timer = setTimeout(resolve, ms);
    }),
  ]);
  clearTimeout(timer);
}

/** O autosave avisa como mandar já o que espera o debounce. `fn(itemId)` só age se o pendente for desse item. */
export function registrarDescarregadorDoMapa(fn) {
  descarregadores.add(fn);
  return () => descarregadores.delete(fn);
}

/** Tarefa na fila do mapa até `fim` assentar. Item que está saindo já nasce cancelada. */
export function acompanharTarefaDoMapa(itemId, tarefa, fim) {
  const id = String(itemId);
  const lista = tarefasPorItem.get(id) ?? new Set();
  tarefasPorItem.set(id, lista);
  lista.add(tarefa);
  tarefa.fim = fim;
  if (saindo.has(id)) tarefa.cancelada = true;
  const sair = () => {
    lista.delete(tarefa);
    if (lista.size === 0 && tarefasPorItem.get(id) === lista) tarefasPorItem.delete(id);
  };
  fim.then(sair, sair);
}

function cancelarTarefas(itemId) {
  tarefasDo(itemId).forEach((t) => {
    t.cancelada = true;
  });
}

/** O item vai ser removido: o que ainda não saiu do mapa dele não sai mais. Vale até `itemTerminouDeSair`. */
export function itemVaiSair(itemId) {
  saindo.add(String(itemId));
  cancelarTarefas(itemId);
}

/** O servidor pode manter o item (único da consulta, só esvaziado): depois do DELETE ele volta a aceitar mapa. */
export function itemTerminouDeSair(itemId) {
  saindo.delete(String(itemId));
}

/** Espera só o PUT que já está na rede; o que foi cancelado não conta. */
export function esperarPutDoMapa(itemId, ms = ESPERA_MAXIMA_MS) {
  const envios = tarefasDo(itemId).map((t) => t.envio).filter(Boolean);
  return envios.length ? esperarAte(envios, ms) : Promise.resolve();
}

/** O item fica, mas vai perder o procedimento: grava antes o mapa já limpo e desiste do que passar do teto. */
export async function gravarMapaAntesDeEsvaziarItem(itemId, ms = ESPERA_MAXIMA_MS) {
  descarregadores.forEach((fn) => fn(String(itemId)));
  const fins = tarefasDo(itemId).map((t) => t.fim);
  if (!fins.length) return;
  await esperarAte(fins, ms);
  cancelarTarefas(itemId);
}
