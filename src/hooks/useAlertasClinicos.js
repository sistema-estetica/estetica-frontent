import { useCallback, useEffect, useMemo, useState } from 'react';
import { perfilClinicoApi } from '../services/api';
import { getCacheOrgId, onCacheOrgChanged } from '../services/orgCacheBus.js';
import { useChaveDeAviso } from './useChaveDeAviso.js';
import { PREFIXO_AVISO } from '../services/avisos/tiposAviso.js';
import { ROTULO_ALERGIA_OUTRAS, nomeComReacoes, separarAlergias } from '../utils/alergias.js';

export const EMPTY_RESUMO = Object.freeze({
  temVigente: false,
  vigenteEm: null,
  vigenteAssinada: false,
  alergiasAlimentares: [],
  alergiasPrincipioAtivo: [],
  medicamentosEmUso: [],
  condicoesSaude: [],
  declaracoesCriticas: [],
  declaracoesDemais: [],
  historicoFamiliar: [],
  historico: [],
  pendenteAssinaturaId: null,
});

function asList(value) {
  return Array.isArray(value) ? value : [];
}

function valorItem(item) {
  if (!item?.nome) return '';
  const parts = [nomeComReacoes(item)];
  if (item.dose) parts.push(item.dose);
  if (item.frequencia) parts.push(item.frequencia);
  if (item.observacao) parts.push(item.observacao);
  return parts.join(' · ');
}

export function normalizeResumo(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_RESUMO };
  }
  return {
    temVigente: raw.temVigente === true,
    vigenteEm: raw.vigenteEm ?? null,
    vigenteAssinada: raw.vigenteAssinada === true,
    alergiasAlimentares: asList(raw.alergiasAlimentares),
    alergiasPrincipioAtivo: asList(raw.alergiasPrincipioAtivo),
    medicamentosEmUso: asList(raw.medicamentosEmUso),
    condicoesSaude: asList(raw.condicoesSaude),
    declaracoesCriticas: asList(raw.declaracoesCriticas),
    declaracoesDemais: asList(raw.declaracoesDemais),
    historicoFamiliar: asList(raw.historicoFamiliar),
    historico: asList(raw.historico),
    pendenteAssinaturaId: raw.pendenteAssinaturaId ?? null,
  };
}

function chipsPerfil(lista, secao, titulo, keyPrefix) {
  return lista
    .filter((chip) => chip?.nome)
    .map((chip) => ({
      key: `${keyPrefix}-${chip.id ?? chip.nome}`,
      titulo,
      valor: valorItem(chip),
      secao,
      origem: 'perfil',
      nome: chip.nome,
    }));
}

/**
 * Deriva os arrays legados da sidebar/modal a partir do resumo (já filtrado pelo vigente).
 * `criticosCount` = alergias PA com criticidade ALTA — mesmo critério do selo da faixa.
 */
export function mapResumoToLegacy(resumo) {
  const r = normalizeResumo(resumo);
  const { alimentares, outras } = separarAlergias(r.alergiasAlimentares);
  const alertasPerfil = [
    ...chipsPerfil(alimentares, 'alergias', 'Alergia alimentar', 'perfil-alergia'),
    ...chipsPerfil(outras, 'alergiasOutras', ROTULO_ALERGIA_OUTRAS, 'perfil-alergia-outra'),
    ...chipsPerfil(r.alergiasPrincipioAtivo, 'alergiasPrincipioAtivo', 'Alergia a princípio ativo', 'perfil-pa'),
    ...chipsPerfil(r.medicamentosEmUso, 'medicamentos', 'Medicamento em uso', 'perfil-med'),
    ...chipsPerfil(r.condicoesSaude, 'antecedentes', 'Antecedente', 'perfil-ant'),
  ];
  const alertasAnamnese = [
    ...r.declaracoesCriticas.map((texto, idx) => ({
      key: `fato-critica-${idx}`,
      titulo: texto,
      valor: texto,
      origem: 'anamnese',
      severidade: 'critica',
      familiar: false,
    })),
    ...r.declaracoesDemais.map((texto, idx) => ({
      key: `fato-alerta-${idx}`,
      titulo: texto,
      valor: texto,
      origem: 'anamnese',
      severidade: 'alerta',
      familiar: false,
    })),
    ...r.historicoFamiliar.map((texto, idx) => ({
      key: `fato-familiar-${idx}`,
      titulo: `Histórico familiar: ${texto}`,
      valor: `Histórico familiar: ${texto}`,
      origem: 'anamnese',
      severidade: 'alerta',
      familiar: true,
    })),
  ];
  const criticosCount = r.alergiasPrincipioAtivo.filter((item) => item?.criticidade === 'ALTA').length;
  return {
    resumo: r,
    alertasPerfil,
    alertasAnamnese,
    alertasAlergia: [],
    criticosCount,
    temAnamneseVigente: r.temVigente,
    vigenteEm: r.vigenteEm,
    vigenteAssinada: r.vigenteAssinada,
    totalCount: alertasPerfil.length + alertasAnamnese.length,
  };
}
const resumoClinicoCache = new Map();
const chaveResumoCache = (pacienteId) => `${getCacheOrgId()}|${String(pacienteId ?? '')}`;

onCacheOrgChanged(() => {
  resumoClinicoCache.clear();
});

export function clearResumoClinicoCache(pacienteId) {
  if (pacienteId) {
    const sufixo = `|${String(pacienteId)}`;
    for (const k of Array.from(resumoClinicoCache.keys())) {
      if (k.endsWith(sufixo)) resumoClinicoCache.delete(k);
    }
  } else {
    resumoClinicoCache.clear();
  }
}

/**
 * Fonte única da faixa clínica: GET /resumo-clinico (só o declarado no vigente).
 * Utiliza cache SWR em memória (escopado por organização) para exibição instantânea (0ms).
 *
 * `erro` = a busca falhou e não há resumo deste paciente para mostrar. Nesse caso o resumo
 * devolvido é o vazio, mas NÃO quer dizer "sem alergia": a tela tem de avisar a falha.
 */
export function useAlertasClinicos(pacienteId, { refreshKey } = {}) {
  const pid = pacienteId ? String(pacienteId) : '';
  const cached = pid ? resumoClinicoCache.get(chaveResumoCache(pid)) : null;
  // o estado guarda de quem e o resumo: trocar de paciente nao herda o do anterior
  const [estado, setEstado] = useState({ chave: pid, dto: cached ?? null, falhou: false });
  const [isLoading, setIsLoading] = useState(Boolean(pid && !cached));
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const chave = pacienteId ? String(pacienteId) : '';
    const cacheKey = chave ? chaveResumoCache(chave) : '';
    const guardado = cacheKey ? resumoClinicoCache.get(cacheKey) : null;
    const reaproveita = Boolean(guardado) && !refreshKey;
    // cache e fim de carga valem ja nesta passada, sem esperar a rede
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (reaproveita) setEstado({ chave, dto: guardado, falhou: false });
    setIsLoading(Boolean(chave) && !reaproveita);
    if (!chave) return undefined;

    let ativo = true;
    const buscar = async () => perfilClinicoApi.resumo(pacienteId);
    buscar()
      .then((dto) => {
        if (!ativo) return;
        resumoClinicoCache.set(cacheKey, dto);
        setEstado({ chave, dto, falhou: false });
      })
      .catch(() => {
        if (!ativo) return;
        // falhou: fica o ultimo resumo conhecido DESTE paciente; sem ele, marca a falha
        // (resumo vazio aqui e "nao sei", nunca "paciente sem alergia")
        setEstado((anterior) => {
          if (anterior.chave === chave && anterior.dto) return anterior;
          const conhecido = resumoClinicoCache.get(cacheKey) ?? null;
          return { chave, dto: conhecido, falhou: !conhecido };
        });
      })
      .finally(() => {
        if (ativo) setIsLoading(false);
      });
    return () => {
      ativo = false;
    };
  }, [pacienteId, refreshKey, tentativa]);

  // paciente respondeu ou assinou (aviso ao vivo): rebusca em silencio, sem piscar "carregando"
  const chaveAviso = useChaveDeAviso(PREFIXO_AVISO.ANAMNESE);
  useEffect(() => {
    if (!chaveAviso || !pacienteId) return undefined;
    let ativo = true;
    const cacheKey = chaveResumoCache(pacienteId);
    perfilClinicoApi
      .resumo(pacienteId)
      .then((dto) => {
        if (!ativo) return;
        resumoClinicoCache.set(cacheKey, dto);
        setEstado({ chave: String(pacienteId), dto, falhou: false });
      })
      .catch(() => {}); // falhou: fica o que ja esta na tela
    return () => {
      ativo = false;
    };
  }, [chaveAviso, pacienteId]);

  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);

  const doPaciente = estado?.chave === pid;
  const resumoRaw = doPaciente ? estado.dto : null;
  const mapped = useMemo(() => mapResumoToLegacy(resumoRaw), [resumoRaw]);
  // estado de outro paciente = a resposta deste ainda nao chegou: e carga, nao "vazio"
  const carregando = isLoading || (Boolean(pid) && !doPaciente);
  const erro = Boolean(pid) && doPaciente && estado.falhou === true && !carregando;

  return { ...mapped, isLoading: carregando, erro, recarregar };
}
