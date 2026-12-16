const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ehUuidValido(valor) {
  if (typeof valor !== 'string') return false;
  return UUID_RE.test(valor.trim());
}

/**
 * Normaliza Set, Array, string única ou null/undefined em Set<string> sem entradas vazias.
 * Essencial porque `PlanoVisitasTimeline` mantém `visita.atendimentoIds` e
 * `visita.procedimentoFeitoIds` como `Set`, enquanto outros objetos usam `Array` ou string.
 */
export function toIdSet(valor) {
  const out = new Set();
  if (!valor) return out;
  if (valor instanceof Set || Array.isArray(valor)) {
    for (const item of valor) {
      if (item == null) continue;
      const s = String(item).trim();
      if (s) out.add(s);
    }
    return out;
  }
  const s = String(valor).trim();
  if (s) out.add(s);
  return out;
}

function temIntersecao(setA, setB) {
  if (!setA || !setB || setA.size === 0 || setB.size === 0) return false;
  for (const id of setA) {
    if (setB.has(id)) return true;
  }
  return false;
}

function timestampEnvio(envio) {
  const raw = envio?.enviadoEm || envio?.criadoEm || '';
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : 0;
}

export function estaExpiradoPorData(envio, agoraMs = Date.now()) {
  if (!envio?.expiraEm) return false;
  const expMs = Date.parse(envio.expiraEm);
  if (!Number.isFinite(expMs)) return false;
  return expMs <= agoraMs;
}

/**
 * Resolve qual status visual deve ser exibido para um envio (ou registro legado / sem CPF).
 * Ordem de precedência:
 * 1. Legado/ausente -> Sem CPF · Não enviada | Não enviada
 * 2. CONCLUIDO / confirmadoEm -> Confirmada
 * 3. EXPIRADO ou PENDENTE com expiraEm <= agora -> Expirada
 * 4. CANCELADO -> Bloqueada (CPF) | Substituída
 * 5. visualizadoEm -> Visualizada
 * 6. disparadoWhatsappEm -> Enviada · Aguardando paciente
 * 7. PENDENTE ativo -> Link gerado · Falta enviar
 */
export function resolverStatusOrientacao(envio, { semCpf = false, agoraMs = Date.now() } = {}) {
  if (!envio) {
    return {
      codigo: semCpf ? 'SEM_CPF' : 'NAO_ENVIADA',
      label: semCpf ? 'Sem CPF · Não enviada' : 'Não enviada',
      badgeCurto: semCpf ? 'Orientações · Sem CPF' : 'Orientações · Não enviada',
      tom: semCpf ? 'amber' : 'slate',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: false,
    };
  }

  const status = String(envio.status || '').toUpperCase();
  const expiradoPorData = status === 'PENDENTE' && estaExpiradoPorData(envio, agoraMs);

  if (status === 'CONCLUIDO' || envio.confirmadoEm) {
    return {
      codigo: 'CONFIRMADA',
      label: 'Confirmada',
      badgeCurto: 'Orientações confirmadas',
      tom: 'emerald',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: false,
    };
  }

  if (status === 'EXPIRADO' || expiradoPorData) {
    return {
      codigo: 'EXPIRADA',
      label: 'Expirada',
      badgeCurto: 'Orientações expiradas',
      tom: 'rose',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: false,
    };
  }

  if (status === 'CANCELADO') {
    const bloqueada = (envio.tentativasCpf ?? 0) >= 5;
    return {
      codigo: bloqueada ? 'BLOQUEADA_CPF' : 'SUBSTITUIDA',
      label: bloqueada ? 'Bloqueada (CPF)' : 'Substituída',
      badgeCurto: bloqueada ? 'Orientações bloqueadas' : 'Orientações substituídas',
      tom: bloqueada ? 'rose' : 'slate',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: false,
    };
  }

  const pendenteValido =
    status === 'PENDENTE' &&
    envio.ativo !== false &&
    (envio.tentativasCpf ?? 0) < 5 &&
    !expiradoPorData;

  if (envio.visualizadoEm) {
    return {
      codigo: 'VISUALIZADA',
      label: 'Visualizada',
      badgeCurto: 'Orientações visualizadas',
      tom: 'blue',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: pendenteValido && Boolean(envio.urlWhatsApp),
    };
  }

  if (envio.disparadoWhatsappEm) {
    return {
      codigo: 'ENVIADA',
      label: 'Enviada · Aguardando paciente',
      badgeCurto: 'Orientações enviadas',
      tom: 'amber',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: pendenteValido && Boolean(envio.urlWhatsApp),
    };
  }

  if (envio.ativo === false) {
    return {
      codigo: 'INATIVA',
      label: 'Inativa',
      badgeCurto: 'Orientações inativas',
      tom: 'slate',
      faltaEnviar: false,
      podeAbrirDiretoWhatsApp: false,
    };
  }

  return {
    codigo: 'PENDENTE',
    label: 'Link gerado · Falta enviar',
    badgeCurto: 'Orientações · Falta enviar',
    tom: 'teal',
    faltaEnviar: true,
    podeAbrirDiretoWhatsApp: pendenteValido && Boolean(envio.urlWhatsApp),
  };
}

/**
 * Seleciona o envio principal entre múltiplos candidatos históricos de um mesmo atendimento/procedimento:
 * 1) Mais recente com `ativo === true`
 * 2) Senão, mais recente com `status === 'CONCLUIDO'` (ou `confirmadoEm`)
 * 3) Senão, mais recente com `status === 'EXPIRADO'` ou `status === 'CANCELADO'` (para manter alerta e botão Reenviar)
 */
export function selecionarEnvioPrincipal(candidatos) {
  if (!Array.isArray(candidatos) || candidatos.length === 0) return null;
  const ordenados = [...candidatos].sort((a, b) => timestampEnvio(b) - timestampEnvio(a));

  const ativo = ordenados.find((e) => e?.ativo === true);
  if (ativo) return ativo;

  const concluido = ordenados.find(
    (e) => String(e?.status || '').toUpperCase() === 'CONCLUIDO' || Boolean(e?.confirmadoEm),
  );
  if (concluido) return concluido;

  const historico = ordenados.find((e) => {
    const s = String(e?.status || '').toUpperCase();
    return s === 'EXPIRADO' || s === 'CANCELADO';
  });
  return historico || ordenados[0] || null;
}

/**
 * Encontra o envio vinculado a um procedimento do Prontuário.
 * Casa primariamente por `procedimentoFeitoIds` contendo `proc.id`.
 * Faz fallback por `atendimentoId` somente quando `envio.procedimentoFeitoIds` está vazio
 * e o card representa um retorno (`isRetorno === true`).
 */
export function encontrarEnvioParaProcedimento(envios, proc, { isRetorno = false } = {}) {
  if (!Array.isArray(envios) || envios.length === 0 || !proc) return null;
  const pfId = proc.id != null ? String(proc.id).trim() : '';
  const atendId = proc.atendimentoId != null ? String(proc.atendimentoId).trim() : '';

  const porProc = pfId
    ? envios.filter((e) => toIdSet(e?.procedimentoFeitoIds).has(pfId))
    : [];
  if (porProc.length > 0) {
    return selecionarEnvioPrincipal(porProc);
  }

  if (isRetorno && atendId) {
    const porRetornoAtend = envios.filter((e) => {
      const eAtend = e?.atendimentoId != null ? String(e.atendimentoId).trim() : '';
      const eProcs = toIdSet(e?.procedimentoFeitoIds);
      return Boolean(eAtend) && eAtend === atendId && eProcs.size === 0;
    });
    if (porRetornoAtend.length > 0) {
      return selecionarEnvioPrincipal(porRetornoAtend);
    }
  }

  return null;
}

/**
 * Encontra o envio vinculado a uma Visita em `PlanoVisitasTimeline`.
 * Aceita `Set` ou `Array` em `visita.atendimentoIds` e `visita.procedimentoFeitoIds`.
 */
export function encontrarEnvioParaVisita(envios, visita) {
  if (!Array.isArray(envios) || envios.length === 0 || !visita) return null;

  const atendIds = toIdSet(visita.atendimentoIds);
  if (visita.atendimentoId != null) {
    const s = String(visita.atendimentoId).trim();
    if (s) atendIds.add(s);
  }
  const pfIds = toIdSet(visita.procedimentoFeitoIds);

  if (atendIds.size === 0 && pfIds.size === 0) return null;

  const candidatos = envios.filter((e) => {
    const eAtend = e?.atendimentoId != null ? String(e.atendimentoId).trim() : '';
    if (eAtend && atendIds.has(eAtend)) return true;
    return temIntersecao(toIdSet(e?.procedimentoFeitoIds), pfIds);
  });

  return selecionarEnvioPrincipal(candidatos);
}

/**
 * Encontra o envio vinculado a um card em `PastaAtendimentosAvulsos` (Sem plano).
 * Nunca casa `null === null` (avaliações puras sem IDs retornam `null`).
 */
export function encontrarEnvioParaAvulso(envios, atendimento) {
  if (!Array.isArray(envios) || envios.length === 0 || !atendimento) return null;

  const atendId = atendimento.atendimentoId != null ? String(atendimento.atendimentoId).trim() : '';
  const pfIds = toIdSet(atendimento.procedimentosFeitosIds);
  if (atendimento.procedimentoFeitoId != null) {
    const s = String(atendimento.procedimentoFeitoId).trim();
    if (s) pfIds.add(s);
  }

  if (!atendId && pfIds.size === 0) return null;

  const candidatos = envios.filter((e) => {
    const eAtend = e?.atendimentoId != null ? String(e.atendimentoId).trim() : '';
    if (atendId && eAtend && eAtend === atendId) return true;
    return temIntersecao(toIdSet(e?.procedimentoFeitoIds), pfIds);
  });

  return selecionarEnvioPrincipal(candidatos);
}

/**
 * Retorna apenas os envios que NÃO estão vinculados a nenhum procedimento conhecido
 * no Prontuário (ex.: retornos puros sem card correspondente).
 * Avalia contra TODOS os procedimentos carregados (`todosProcedimentos`, incluindo retornos aninhados)
 * para evitar que procedimentos paginados atrás de "Carregar mais" apareçam como órfãos.
 */
export function enviosOrfaosParaRodape(envios, todosProcedimentos = []) {
  if (!Array.isArray(envios) || envios.length === 0) return [];

  const todosPfIds = new Set();
  const retornosAtendIds = new Set();

  const coletar = (lista, depth = 0) => {
    if (!Array.isArray(lista)) return;
    for (const p of lista) {
      if (!p) continue;
      if (p.id != null) {
        const s = String(p.id).trim();
        if (s) todosPfIds.add(s);
      }
      const isRet = depth > 0 || String(p.tipoProcedimentoCodigo || '').toLowerCase() === 'retorno';
      if (isRet && p.atendimentoId != null) {
        const a = String(p.atendimentoId).trim();
        if (a) retornosAtendIds.add(a);
      }
      if (Array.isArray(p.retornos) && p.retornos.length > 0) {
        coletar(p.retornos, depth + 1);
      }
    }
  };
  coletar(todosProcedimentos, 0);

  return envios.filter((e) => {
    const eProcs = toIdSet(e?.procedimentoFeitoIds);
    if (eProcs.size > 0) {
      return !temIntersecao(eProcs, todosPfIds);
    }
    const eAtend = e?.atendimentoId != null ? String(e.atendimentoId).trim() : '';
    if (eAtend && retornosAtendIds.has(eAtend)) {
      return false;
    }
    return true;
  });
}

/**
 * Converte a resposta legada `OrientacaoDTO[]` (`GET /api/v1/procedimentos/{id}/orientacoes`)
 * para o formato `blocosLegado` esperado por `OrientacaoEnvioCard`.
 */
export function converterLegadoParaBlocos(listaDto, procedimentoNome = 'Procedimento') {
  if (!Array.isArray(listaDto) || listaDto.length === 0) return [];
  const itens = [...listaDto]
    .sort((a, b) => (Number(a?.ordem ?? 0) - Number(b?.ordem ?? 0)))
    .map((o) => String(o?.descricao ?? '').trim())
    .filter(Boolean);
  if (itens.length === 0) return [];
  return [
    {
      procedimentoNome: String(procedimentoNome || 'Procedimento').trim() || 'Procedimento',
      itens,
    },
  ];
}
