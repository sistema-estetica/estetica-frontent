import { isItemFinalizado } from './planejamentoStatusUi.js';
import { instanteMs } from './datasClinica.js';

const RE_DATA_CAL = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_DATA_HORA_SEM_FUSO = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/;

const STATUS_PF_EXCLUIDOS = new Set([
  'cancelado',
  'excluido',
  'reagendado',
  'nao_compareceu',
  'faltou',
  'falta',
  'agendado',
]);

function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function normalizarStatusPf(valor) {
  return normalizarTexto(valor)
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_');
}

function normalizarId(valor) {
  if (valor == null) return '';
  return String(valor).trim();
}

function basePlanejamentoItemId(valor) {
  return normalizarId(valor).replace(/_retorno(?:_\d+)?$/, '');
}

function ehItemRetorno(item) {
  return Boolean(
    item?.isRetorno ||
    normalizarTexto(item?.tipoProcedimentoCodigo || item?.tipo || '') === 'retorno',
  );
}

function parseDataParaMs(valor) {
  if (valor == null || valor === '') return NaN;
  const msInst = instanteMs(valor);
  if (Number.isFinite(msInst)) return msInst;

  const s = String(valor).trim();
  const mData = RE_DATA_CAL.exec(s);
  if (mData) {
    return Date.UTC(Number(mData[1]), Number(mData[2]) - 1, Number(mData[3]));
  }
  const mDt = RE_DATA_HORA_SEM_FUSO.exec(s);
  if (mDt) {
    const msFrac = mDt[7] ? Number(mDt[7].slice(0, 3).padEnd(3, '0')) : 0;
    return Date.UTC(
      Number(mDt[1]),
      Number(mDt[2]) - 1,
      Number(mDt[3]),
      Number(mDt[4]),
      Number(mDt[5]),
      Number(mDt[6] || 0),
      msFrac,
    );
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function timestampOrdenacaoPf(pf) {
  const candidatos = [pf?.horaFim, pf?.horaInicio, pf?.dataRealizacao, pf?.criadoEm];
  for (const valor of candidatos) {
    const ms = parseDataParaMs(valor);
    if (Number.isFinite(ms)) return ms;
  }
  return Infinity;
}

function mesmoProcedimento(pf, item) {
  const pfCatId = normalizarId(pf?.catalogoProcedimentoSaudeId);
  const itemCatId = normalizarId(item?.catalogoProcedimentoSaudeId || item?.catalogoId);
  if (pfCatId && itemCatId) {
    return pfCatId === itemCatId;
  }
  const pfNome = normalizarTexto(pf?.procedimentoNome || pf?.nomeProcedimento || pf?.nome);
  const itemNome = normalizarTexto(item?.catalogoNome);
  return Boolean(pfNome && itemNome && pfNome === itemNome);
}

function pfCorrespondeAoItem(pf, item) {
  const pfId = normalizarId(pf?.id);
  const itemPfId = normalizarId(
    item?.procedimentoFeitoId || item?.sessaoRealizada?.procedimentoFeitoId,
  );
  if (pfId && itemPfId && pfId === itemPfId) {
    return true;
  }

  const pfAgendaId = normalizarId(pf?.agendaId);
  const itemAgendaId = normalizarId(
    item?.agendaId || item?.sessaoAtiva?.agendaId || item?.sessaoRealizada?.agendaId,
  );
  if (pfAgendaId && itemAgendaId && pfAgendaId === itemAgendaId) {
    return true;
  }

  const pfItemId = basePlanejamentoItemId(pf?.planejamentoItemId);
  const itemBaseId = basePlanejamentoItemId(item?.planejamentoItemId || item?.id);
  if (pfItemId && itemBaseId && pfItemId === itemBaseId) {
    return true;
  }

  return false;
}

export function ehPfElegivelParaContagem(pf) {
  if (!pf || typeof pf !== 'object') return false;
  if (
    pf.isRetoque ||
    pf.procedimentoFeitoOrigemId ||
    normalizarTexto(pf.tipoProcedimentoCodigo) === 'retorno'
  ) {
    return false;
  }
  const status = normalizarStatusPf(pf.statusCodigo || pf.status || pf.statusNome || '');
  if (!status) return true;
  return !STATUS_PF_EXCLUIDOS.has(status);
}

export function calcularNumeroVezDoItem(item, procedimentosFeitos = []) {
  if (!item || typeof item !== 'object') return null;
  if (ehItemRetorno(item)) return null;

  const lista = Array.isArray(procedimentosFeitos) ? procedimentosFeitos : [];
  const vistos = new Set();
  const unicos = [];
  lista.forEach((pf, index) => {
    if (!pf || typeof pf !== 'object') return;
    const idNorm = normalizarId(pf.id);
    const dedupeKey = idNorm ? `id:${idNorm}` : `idx:${index}`;
    if (vistos.has(dedupeKey)) return;
    vistos.add(dedupeKey);
    unicos.push({ pf, index });
  });

  const elegiveis = unicos
    .filter(({ pf }) => ehPfElegivelParaContagem(pf) && mesmoProcedimento(pf, item))
    .map((entry) => ({
      ...entry,
      sortMs: timestampOrdenacaoPf(entry.pf),
    }))
    .sort((a, b) => {
      if (a.sortMs !== b.sortMs) {
        return a.sortMs - b.sortMs;
      }
      return a.index - b.index;
    });

  if (isItemFinalizado(item?.statusItem ?? item?.statusItemNome)) {
    const idx = elegiveis.findIndex(({ pf }) => pfCorrespondeAoItem(pf, item));
    if (idx >= 0) return idx + 1;
    return Math.max(1, elegiveis.length);
  }

  const anteriores = elegiveis.filter(({ pf }) => !pfCorrespondeAoItem(pf, item));
  return anteriores.length + 1;
}
