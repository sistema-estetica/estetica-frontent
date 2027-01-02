import { diaDoInstante, ehInstante } from './datasClinica.js';
import { isItemCancelado } from './planejamentoStatusUi.js';

const RE_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const STATUS_SESSAO_EXCLUIDOS = new Set([
  'realizado',
  'finalizado',
  'concluido',
  'cancelado',
  'reagendado',
  'nao_compareceu',
  'faltou',
  'falta',
]);

function normalizarStatusSessao(sessao) {
  return String(sessao?.statusCodigo ?? sessao?.status ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

function extrairDataAgendamentoIso(valor, fuso) {
  if (valor == null || valor === '') return '';
  const dataIso = ehInstante(valor)
    ? diaDoInstante(valor, fuso)
    : String(valor).trim().slice(0, 10);
  return RE_DATA_ISO.test(dataIso) ? dataIso : '';
}

/**
 * Conta sessões de agendamento futuras (ou de hoje em diante) vinculadas a itens não cancelados do plano.
 * Ignora `item.dataPlanejada` isolada sem sessão e deduplica entre `sessaoAtiva`, `sessaoRetornoAtiva` e `sessoes`.
 */
export function contarAgendamentosFuturosVinculados(plano, hojeIso, fuso) {
  const itens = Array.isArray(plano?.itens) ? plano.itens : [];
  if (itens.length === 0) return 0;

  const hojeTrim = String(hojeIso ?? '').trim().slice(0, 10);
  const temHojeValido = RE_DATA_ISO.test(hojeTrim);
  const chavesContadas = new Set();

  itens.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    if (isItemCancelado(item.statusItem ?? item.statusItemNome)) return;

    const itemKey = String(item.id ?? idx);
    const candidatas = [];
    if (item.sessaoAtiva && typeof item.sessaoAtiva === 'object') {
      candidatas.push(item.sessaoAtiva);
    }
    if (item.sessaoRetornoAtiva && typeof item.sessaoRetornoAtiva === 'object') {
      candidatas.push(item.sessaoRetornoAtiva);
    }
    if (Array.isArray(item.sessoes)) {
      item.sessoes.forEach((s) => {
        if (s && typeof s === 'object') candidatas.push(s);
      });
    }

    candidatas.forEach((s) => {
      const statusNorm = normalizarStatusSessao(s);
      if (STATUS_SESSAO_EXCLUIDOS.has(statusNorm)) return;

      const dataIso = extrairDataAgendamentoIso(s.dataAgendamento, fuso);
      if (!dataIso) return;
      if (temHojeValido && dataIso < hojeTrim) return;

      const agendaId = s.agendaId != null ? String(s.agendaId).trim() : '';
      const tipo = String(s.tipoProcedimentoCodigo ?? s.tipo ?? '').trim().toLowerCase();
      const chave = agendaId
        ? `ag:${agendaId}`
        : `s:${String(s.id || `${itemKey}|${tipo}|${dataIso}|${String(s.horaInicio || '').slice(0, 5)}`)}`;
      chavesContadas.add(chave);
    });
  });

  return chavesContadas.size;
}

/** Por que parte dos agendamentos do plano continua na agenda; '' quando nenhum fica. */
export function textoAgendamentosQueFicam(futuros) {
  const partes = [
    [futuros?.emAtendimento, 'em atendimento'],
    [futuros?.compartilhados, 'na mesma sessão de procedimentos fora do plano'],
    [futuros?.deOutroProfissional, 'na agenda de outro profissional'],
  ].filter(([n]) => n > 0);
  if (partes.length === 0) return '';
  const total = partes.reduce((soma, [n]) => soma + n, 0);
  const motivos = partes.length === 1 ? partes[0][1] : partes.map(([n, motivo]) => `${n} ${motivo}`).join(', ');
  return `${total} ${total === 1 ? 'continua' : 'continuam'} na Agenda: ${motivos}.`;
}

/** Resultado do cancelamento do plano junto com os agendamentos. */
export function mensagemAgendamentosCancelados(futuros) {
  const n = futuros?.cancelaveis ?? 0;
  const cancelados =
    n === 0
      ? 'Nenhum agendamento foi cancelado.'
      : `${n} ${n === 1 ? 'agendamento cancelado' : 'agendamentos cancelados'}.`;
  return ['Plano cancelado.', cancelados, textoAgendamentosQueFicam(futuros)].filter(Boolean).join(' ');
}
