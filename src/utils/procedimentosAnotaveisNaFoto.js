import { extrairCatalogoIdProcedimento } from './deduplicarProcedimentosMapa.js';
import { pfIdNestaSessaoParaCatalogo, statusTermoPorProcedimento } from './termoResolucao.js';

/**
 * Procedimentos que podem ser marcados na foto do procedimento (Antes/Depois/Produto): só os escolhidos na consulta,
 * com catálogo (o servidor guarda o ponto pelo catálogo) e sem termo obrigatório pendente. Linha vazia ou rótulo da
 * agenda ("Consulta", "Retorno") fica de fora: era ela que virava o item "Procedimento" no editor.
 */
export function procedimentosAnotaveisNaFoto({ procedimentosSessao, catalogoId, nomeProcedimento, resolucao } = {}) {
  const daSessao = (Array.isArray(procedimentosSessao) ? procedimentosSessao : []).filter(
    (p) => p && p.nomeSoDeTela !== true && extrairCatalogoIdProcedimento(p),
  );
  const cat = String(catalogoId ?? '').trim();
  const lista =
    daSessao.length > 0 || !cat ? daSessao : [{ id: cat, catalogoProcedimentoSaudeId: cat, nomeProcedimento }];
  return lista.filter((p) => {
    const cid = extrairCatalogoIdProcedimento(p);
    // Mesma regra do bloqueioExecucaoTermos: procedimento já registrado não volta a pedir termo.
    if (pfIdNestaSessaoParaCatalogo(cid, procedimentosSessao)) return true;
    return statusTermoPorProcedimento(cid, resolucao).status !== 'pendente';
  });
}
