export function resolveStatusCodigo(entry) {
  if (!entry) return '';
  if (typeof entry.status === 'string') return entry.status;
  return entry.status?.codigo ?? entry.statusCodigo ?? '';
}

export function resolveFichaTemplateIdFromEntry(entry) {
  const v = entry?.anamneseId ?? entry?.fichaId ?? entry?.anamneseFichaId;
  return v != null && v !== '' ? String(v) : null;
}

export function historicoEntryMatchesFichaId(entry, fichaId) {
  const eid = resolveFichaTemplateIdFromEntry(entry);
  return eid != null && eid === String(fichaId);
}

export function historicoTimestamp(entry) {
  const raw = entry.dataHora ?? entry.dataPreenchimento ?? entry.createdAt ?? entry.dataCriacao ?? null;
  const t = raw ? new Date(raw).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
}

/**
 * Pedido em branco do paciente: preenchido pelo paciente, não finalizado e com contagem numérica 0.
 * Contagem ausente/null/não numérica => não é em branco (na dúvida, nunca esconder).
 */
export function isPreenchimentoEmBrancoDoPaciente(entry) {
  if (entry?.preenchidoPorPaciente !== true) return false;
  if (resolveStatusCodigo(entry).toLowerCase() === 'finalizada') return false;
  const q = entry?.quantidadeRespostas;
  return typeof q === 'number' && Number.isFinite(q) && q === 0;
}

export function semPreenchimentosEmBranco(lista) {
  return Array.isArray(lista) ? lista.filter((h) => !isPreenchimentoEmBrancoDoPaciente(h)) : [];
}

/** Só a ficha assinada vale como vigente: o servidor só marca `finalizada` depois da assinatura. */
export function isFichaAssinada(entry) {
  return resolveStatusCodigo(entry).toLowerCase() === 'finalizada';
}

/** Assinadas: a mais recente de cada ficha, da mais nova para a mais antiga. A primeira é a vigente. */
export function resumirPreenchimentosPorFicha(lista, fichas = []) {
  return resumirMaisRecentes(semPreenchimentosEmBranco(lista).filter(isFichaAssinada), fichas);
}

/**
 * Ficha respondida e ainda sem assinatura, para mostrar marcada, nunca como vigente: a desta consulta ou, sem ela, a
 * mais recente feita depois da vigente. Sem resposta alguma (a que nasce do texto da Avaliação) não há o que mostrar;
 * a cancelada só aparece quando é a desta consulta ou quando o paciente não tem ficha assinada.
 */
export function resumirFichaSemAssinatura(lista, fichas = [], vigente = null, idDaConsulta = null) {
  const semAssinatura = semPreenchimentosEmBranco(lista).filter(
    (h) => !isFichaAssinada(h) && h?.quantidadeRespostas !== 0,
  );
  const daConsulta = idDaConsulta
    ? semAssinatura.filter((h) => String(h.id) === String(idDaConsulta))
    : [];
  const candidatas = daConsulta.length > 0
    ? daConsulta
    : semAssinatura.filter((h) => !vigente || (
      resolveStatusCodigo(h).toLowerCase() !== 'cancelada' && historicoTimestamp(h) > historicoTimestamp(vigente)
    ));
  return resumirMaisRecentes(candidatas, fichas)[0] ?? null;
}

function resumirMaisRecentes(exibiveis, fichas) {
  if (exibiveis.length === 0) return [];
  const ultimoPorFicha = new Map();
  for (const h of exibiveis) {
    const fid = resolveFichaTemplateIdFromEntry(h);
    if (!fid) continue;
    const prev = ultimoPorFicha.get(fid);
    if (!prev || historicoTimestamp(h) >= historicoTimestamp(prev)) {
      ultimoPorFicha.set(fid, h);
    }
  }
  const rows = Array.from(ultimoPorFicha.entries()).map(([fichaId, ultimo]) => {
    const f = (fichas || []).find((x) => String(x.id) === fichaId);
    const nome =
      f?.nome
      ?? ultimo.anamneseNome
      ?? ultimo.fichaNome
      ?? ultimo.nomeFicha
      ?? ultimo.nome
      ?? 'Ficha de anamnese';
    const dataHora =
      ultimo.dataHora
      ?? ultimo.dataPreenchimento
      ?? ultimo.createdAt
      ?? ultimo.dataCriacao
      ?? null;
    return { fichaId, nome, dataHora, ultimo };
  });
  rows.sort((a, b) => historicoTimestamp(b.ultimo) - historicoTimestamp(a.ultimo));
  return rows;
}

/** O preenchimento pedido (`preenchimentoId`) ou, sem ele, o mais recente da ficha. */
export function escolherPreenchimentoDaFicha(lista, fichaId, preenchimentoId = null) {
  const candidatos = semPreenchimentosEmBranco(lista).filter((h) => historicoEntryMatchesFichaId(h, fichaId));
  const pedido = preenchimentoId && candidatos.find((h) => String(h.id) === String(preenchimentoId));
  return pedido || [...candidatos].sort((a, b) => historicoTimestamp(b) - historicoTimestamp(a))[0];
}
