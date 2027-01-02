import { agendasApi } from '../services/api.js';
import { RETORNO_TIPO_CODIGO, resolveTipoProcedimentoIdByCodigo } from './agendaTipoProcedimento.js';

/**
 * Agenda um retorno futuro na agenda para a data informada (YYYY-MM-DD).
 */
export async function registrarRetornoFuturo({
  paciente,
  roleUserId,
  dataRetornoIso,
  procedimentoOrigemId = null,
  planejamentoItemId = null,
}) {
  try {
    const pacienteId = paciente?.id;
    if (!pacienteId || !roleUserId || !dataRetornoIso) return null;

    const tipoProcedimentoId = await resolveTipoProcedimentoIdByCodigo(RETORNO_TIPO_CODIGO);
    if (!tipoProcedimentoId) {
      console.warn(`[registrarRetornoFuturo] Tipo procedimento id não encontrado para retorno`);
      return null;
    }

    const body = {
      dataAgendamento: dataRetornoIso,
      horaInicio: '09:00',
      horaFim: '09:30',
      pacienteId,
      profissionalRoleUserId: roleUserId,
      tipoProcedimentoId,
      statusCodigo: 'confirmado',
      ...(procedimentoOrigemId ? { procedimentoFeitoOrigemId: procedimentoOrigemId } : {}),
      ...(planejamentoItemId ? { planejamentoItemId } : {}),
      observacao: 'Retorno agendado automaticamente pós-procedimento',
    };

    const created = await agendasApi.create(body, { forcar: true });
    return created;
  } catch (err) {
    console.warn('[registrarRetornoFuturo] Erro ao agendar retorno futuro (não-bloqueante):', err);
    return null;
  }
}

/**
 * Enriquece um agendamento prévio marcando como REALIZADO e anexando os procedimentos executados.
 */
export async function enriquecerAgendaAgendada({
  agendaId,
  procedimentosSessao = [],
  novosIdsValidos = [],
}) {
  if (!agendaId) return;

  try {
    // 1. Atualiza status para realizado
    await agendasApi.atualizarStatus(agendaId, 'realizado');

    // 2. Se foram salvos procedimentos no prontuário, anexa a lista de nomes na observação da agenda
    if (Array.isArray(novosIdsValidos) && novosIdsValidos.length > 0) {
      const nomes = (procedimentosSessao || [])
        .map((p) => p.nomeProcedimento || p.nome || p.nomeCatalogo)
        .filter(Boolean);

      if (nomes.length > 0) {
        const slotAtual = await agendasApi.get(agendaId).catch(() => null);
        if (slotAtual) {
          const obsAntiga = slotAtual.observacao ? String(slotAtual.observacao).trim() : '';
          const textoExecutado = `Executado: ${nomes.join(', ')}`;
          const novaObs = obsAntiga ? `${obsAntiga} | ${textoExecutado}` : textoExecutado;

          await agendasApi.update(agendaId, {
            ...slotAtual,
            observacao: novaObs,
          }, { forcar: true }).catch((e) => {
            console.warn('[enriquecerAgendaAgendada] Erro ao atualizar observação da agenda:', e);
          });
        }
      }
    }
  } catch (err) {
    console.warn('[enriquecerAgendaAgendada] Erro ao enriquecer agenda agendada (não-bloqueante):', err);
  }
}
