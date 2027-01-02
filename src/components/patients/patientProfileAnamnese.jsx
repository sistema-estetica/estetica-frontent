import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ClipboardList, Clock, Loader2 } from "lucide-react";
import { anamneseApi } from "../../services/api";
import {
  historicoTimestamp,
  isPreenchimentoEmBrancoDoPaciente,
  resolveStatusCodigo,
  semPreenchimentosEmBranco,
} from "../journey/step2Vigente.js";
import { useToast } from "../../contexts/useToast.js";
import { useAviso } from "../../contexts/useAviso.js";
import { AvisoFalhaCarga } from "../shared/AvisoFalhaCarga.jsx";
import { PREFIXO_AVISO } from "../../services/avisos/tiposAviso.js";
import { formatarInstante } from "../../utils/datasClinica.js";
import { caminhos } from "../../rotas/caminhos.js";
import NaoEncontrado from "../../rotas/NaoEncontrado.jsx";
import { useFusoClinica } from "../hooks/useFusoClinica.js";
import { AnamneseDocumentoView } from "../anamnese/AnamneseDocumentoAssinadoView.jsx";
import { DynamicQuestion } from "../anamnese/DynamicQuestion.jsx";
import {
  buildPerguntaTipoById,
  buildRespostaApiRows,
  groupItensByCategoria,
  isFullWidthItem,
  isRespostaPreenchida,
  mergeApiRespostasToMap,
  sortFichaItens,
} from "../anamnese/anamneseFichaUtils.js";
import {
  aplicarMudancaResposta,
  perguntaFilhaVisivel,
} from "../anamnese/anamneseCondicional.js";
import { searchCatalogoHub } from "../anamnese/anamneseCatalogoSearch.js";

/** Espera dos avisos do canal no perfil: avisos juntos dentro dela viram uma rebusca só. */
export const DEBOUNCE_AVISO_PERFIL_MS = 400;

const TEXTO_SEM_TEMPLATE =
  "Não foi possível carregar o template da ficha. O botão Editar ficará indisponível.";

/** Id do template da ficha, procurado no detalhe e depois na linha da lista. */
function idDoTemplate(detalhe, linha) {
  const achado =
    detalhe?.anamneseId ??
    detalhe?.fichaId ??
    detalhe?.anamneseFichaId ??
    linha?.anamneseId ??
    linha?.fichaId ??
    linha?.anamneseFichaId;
  return achado != null && achado !== "" ? String(achado) : null;
}

/** Pedido em branco já cancelado, recusado ou vencido: não há o que esperar do paciente. */
const ehPedidoCancelado = (linha) =>
  isPreenchimentoEmBrancoDoPaciente(linha) &&
  resolveStatusCodigo(linha).toLowerCase() === "cancelada";

function Carregando({ texto }) {
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="w-6 h-6 animate-spin text-[#00a88e]" />
      <span className="ml-2 text-[#64748b] text-[13px]">{texto}</span>
    </div>
  );
}

/** Banner informativo de solicitação pendente em branco (derivado da lista já carregada, sem botão morto). */
function BannerPedidosEmBranco({ pedidos, fuso }) {
  if (!Array.isArray(pedidos) || pedidos.length === 0) return null;
  const ordenados = [...pedidos].sort(
    (a, b) => historicoTimestamp(b) - historicoTimestamp(a),
  );
  const maisRecente = ordenados[0];
  const dataFormatada = maisRecente?.dataHora
    ? formatarInstante(maisRecente.dataHora, fuso, "dataHora")
    : "";
  const mensagem =
    pedidos.length > 1
      ? `${pedidos.length} solicitações de anamnese enviadas${dataFormatada ? ` (última em ${dataFormatada})` : ""} — aguardando paciente responder.`
      : `Solicitação enviada${dataFormatada ? ` em ${dataFormatada}` : ""} — aguardando paciente responder.`;
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900"
    >
      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div className="min-w-0">
        <p className="font-semibold text-amber-950">{mensagem}</p>
        <p className="mt-0.5 text-[12px] text-amber-800">
          Esta solicitação ainda não tem respostas e não substitui a ficha anterior.
        </p>
      </div>
    </div>
  );
}

/** Formulário de edição: cabeçalho, observações, perguntas por categoria e rodapé. */
function FormularioEdicao({
  ficha,
  respostas,
  observacoes,
  faltando,
  salvando,
  sexo,
  aoCancelar,
  aoSalvar,
  aoMudarObservacoes,
  aoResponder,
}) {
  const itens = sortFichaItens(ficha);
  const numeroDe = new Map(itens.map((item, posicao) => [item, posicao + 1]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-[16px] font-bold text-[#0f172a]">
          Modificar anamnese
        </h4>
        <button
          type="button"
          onClick={aoCancelar}
          className="text-[12px] font-semibold text-slate-500 hover:text-slate-700"
        >
          Cancelar
        </button>
      </div>
      <div>
        <label className="text-[12px] font-bold text-slate-700">
          Observações da Anamnese
        </label>
        <textarea
          rows={3}
          value={observacoes}
          onChange={(e) => aoMudarObservacoes(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[13px] outline-none focus:border-[#00a88e] focus:ring-2 focus:ring-[#00a88e]/15"
          placeholder="Observações ou queixa principal..."
        />
      </div>
      {groupItensByCategoria(itens).map(
        ({ categoriaNome, itens: doGrupo }, posicao) => (
          <div
            key={`${categoriaNome}-${posicao}`}
            className={posicao > 0 ? "mt-6" : ""}
          >
            {categoriaNome ? (
              <div className="mb-3 border-b border-slate-100 pb-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {categoriaNome}
                </p>
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
              {doGrupo.map((item) => {
                const { pergunta } = item;
                if (!perguntaFilhaVisivel(pergunta, respostas)) return null;
                const largura = isFullWidthItem(item) ? "md:col-span-2" : "";
                const destaque = faltando.has(pergunta.id)
                  ? "rounded-lg p-2 ring-1 ring-red-300"
                  : "";
                return (
                  <div
                    key={item.id ?? pergunta.id}
                    className={`min-w-0 ${largura} ${destaque}`}
                  >
                    <DynamicQuestion
                      pergunta={pergunta}
                      resposta={respostas[pergunta.id]}
                      onChange={aoResponder}
                      numero={numeroDe.get(item)}
                      obrigatorio={Boolean(item.obrigatorio)}
                      alerta={pergunta.prioridade === "ALERTA"}
                      searchFn={searchCatalogoHub(pergunta.tipoResposta, {
                        sexo,
                        tipoAntecedenteCodigo: pergunta.tipoAntecedenteCodigo,
                      })}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ),
      )}
      <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={aoCancelar}
          disabled={salvando}
          className="rounded-lg px-4 py-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-50 border border-slate-200"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={aoSalvar}
          disabled={salvando}
          className="rounded-lg bg-[#00a88e] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#00967f] disabled:opacity-50"
        >
          {salvando ? "Salvando..." : "Salvar Alterações"}
        </button>
      </div>
    </div>
  );
}

/** Aba Anamnese do perfil: escolha do preenchimento, documento e modo de edição pelo endereço. */
export function AnamneseTab({
  pacienteId,
  pacienteSexo = null,
  pacienteTelefone = "",
  roleUserId,
  rota = null,
  irPara = null,
  /** Paciente inativo: a ficha só pode ser lida. */
  somenteLeitura = false,
}) {
  const toast = useToast();
  const { fuso } = useFusoClinica();
  const [respostasEdicao, setRespostasEdicao] = useState({});
  const [observacoesEdicao, setObservacoesEdicao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [faltando, setFaltando] = useState(() => new Set());
  // Guarda de qual paciente é a lista: trocar pacienteId sem desmontar nunca renderiza 1 frame com dados do anterior.
  const [estadoLista, setEstadoLista] = useState({ pacienteId: null, itens: [] });
  const mesmoPaciente = estadoLista.pacienteId === (pacienteId ?? null);
  const anamneses = useMemo(
    () => (mesmoPaciente ? estadoLista.itens.filter((a) => !ehPedidoCancelado(a)) : []),
    [mesmoPaciente, estadoLista.itens],
  );
  const anamnesesValidas = useMemo(
    () => semPreenchimentosEmBranco(anamneses),
    [anamneses],
  );
  const pedidosEmBranco = useMemo(
    () => anamneses.filter(isPreenchimentoEmBrancoDoPaciente),
    [anamneses],
  );
  const [detalhes, setDetalhes] = useState({});
  const [carregando, setCarregando] = useState(true);
  /** A busca da lista falhou e não há lista deste paciente em mãos: não dá para dizer "nenhuma anamnese". */
  const [falhaLista, setFalhaLista] = useState(false);
  const listaDoPacienteRef = useRef(null);
  const carregandoEfetivo =
    Boolean(pacienteId) && (!mesmoPaciente || carregando);
  // Com rota, o endereço é a fonte (selecionada e modo editar); o estado local só vale sem rota.
  const emRota = !!(rota && irPara);
  const [escolhidaLocal, setEscolhidaLocal] = useState(null);
  const escolhidaId = emRota
    ? (rota.anamneseId ?? anamnesesValidas[0]?.id ?? null)
    : mesmoPaciente
      ? escolhidaLocal
      : null;
  const [fichas, setFichas] = useState({});
  const [editandoLocal, setEditandoLocal] = useState(null);
  const editandoId = somenteLeitura
    ? null
    : emRota
    ? rota.editar
      ? rota.anamneseId
      : null
    : editandoLocal;
  const edicaoIniciadaRef = useRef(null);
  /** Id da anamnese cuja ficha ou detalhe falhou ao carregar (o /editar por endereço não fica em "Carregando" para sempre). */
  const [falhaCargaId, setFalhaCargaId] = useState(null);
  /** Geração da lista de anamneses: resposta de uma busca mais antiga é descartada. */
  const geracaoRef = useRef(0);

  useEffect(() => {
    const geracao = ++geracaoRef.current;
    setEstadoLista((antes) =>
      antes.pacienteId === null && antes.itens.length === 0
        ? antes
        : { pacienteId: null, itens: [] },
    );
    setEscolhidaLocal(null);
    setDetalhes((antes) => (Object.keys(antes).length === 0 ? antes : {}));
    setFichas((antes) => (Object.keys(antes).length === 0 ? antes : {}));
    setEditandoLocal(null);
    setFalhaCargaId(null);
    setFalhaLista(false);
    listaDoPacienteRef.current = null;
    if (!pacienteId) {
      setCarregando(false);
      return () => {
        geracaoRef.current += 1;
      };
    }
    setCarregando(true);
    anamneseApi
      .listPaciente(pacienteId)
      .then((dados) => {
        if (geracao !== geracaoRef.current) return;
        const lista = Array.isArray(dados) ? dados : [];
        const validas = semPreenchimentosEmBranco(lista);
        listaDoPacienteRef.current = pacienteId;
        setEstadoLista({ pacienteId, itens: lista });
        setEscolhidaLocal(validas[0]?.id ?? null);
      })
      .catch((err) => {
        if (geracao === geracaoRef.current) {
          console.warn("Erro ao buscar anamneses:", err.message);
          setFalhaLista(true);
          setEstadoLista({ pacienteId, itens: [] });
        }
      })
      .finally(() => {
        if (geracao === geracaoRef.current) setCarregando(false);
      });
    return () => {
      geracaoRef.current += 1;
    };
  }, [pacienteId]);

  /** Aviso ANAMNESE: rebusca só a lista, sem loading e sem limpar; mantém a anamnese escolhida se ela continuar lá. */
  const rebuscarLista = useCallback(async () => {
    if (!pacienteId) return;
    const geracao = ++geracaoRef.current;
    try {
      const dados = await anamneseApi.listPaciente(pacienteId);
      if (geracao !== geracaoRef.current) return;
      const lista = Array.isArray(dados) ? dados : [];
      const validas = semPreenchimentosEmBranco(lista);
      setFalhaLista(false);
      listaDoPacienteRef.current = pacienteId;
      setEstadoLista({ pacienteId, itens: lista });
      setEscolhidaLocal((atual) =>
        atual != null && validas.some((a) => a.id === atual)
          ? atual
          : (validas[0]?.id ?? null),
      );
    } catch {
      if (geracao === geracaoRef.current) {
        if (listaDoPacienteRef.current !== pacienteId) setFalhaLista(true);
        setEstadoLista((prev) =>
          prev.pacienteId === pacienteId ? prev : { pacienteId, itens: [] },
        );
      }
    } finally {
      if (geracao === geracaoRef.current) setCarregando(false);
    }
  }, [pacienteId]);
  useAviso(PREFIXO_AVISO.ANAMNESE, rebuscarLista, {
    debounceMs: DEBOUNCE_AVISO_PERFIL_MS,
  });

  // Detalhe da anamnese escolhida, uma busca por anamnese.
  useEffect(() => {
    if (!pacienteId || !escolhidaId || escolhidaId in detalhes) return undefined;
    let cancelada = false;
    anamneseApi
      .getPaciente(pacienteId, escolhidaId)
      .then((dados) => {
        if (cancelada) return;
        setDetalhes((antes) => ({ ...antes, [escolhidaId]: dados }));
      })
      .catch((err) => {
        if (cancelada) return;
        console.warn("Erro ao carregar detalhe da anamnese:", err?.message);
        setFalhaCargaId(escolhidaId);
      });
    return () => {
      cancelada = true;
    };
  }, [pacienteId, escolhidaId, detalhes]);

  // Ficha (template) da anamnese escolhida, quando o detalhe ou a lista dizem qual é.
  useEffect(() => {
    if (!escolhidaId || fichas[escolhidaId]) return undefined;
    const templateId = idDoTemplate(
      detalhes[escolhidaId],
      anamneses.find((a) => a.id === escolhidaId),
    );
    if (!templateId) return undefined;
    let cancelada = false;
    anamneseApi
      .getFicha(templateId)
      .then((ficha) => {
        if (cancelada || !ficha) return;
        setFichas((antes) => ({ ...antes, [escolhidaId]: ficha }));
      })
      .catch(() => {
        if (cancelada) return;
        toast.error(TEXTO_SEM_TEMPLATE);
        setFalhaCargaId(escolhidaId);
      });
    return () => {
      cancelada = true;
    };
  }, [escolhidaId, detalhes, anamneses, fichas, toast]);

  const preencherEdicao = useCallback(
    (anamneseId, detalhe) => {
      const tipos = buildPerguntaTipoById(fichas[anamneseId]);
      setRespostasEdicao(mergeApiRespostasToMap(detalhe?.respostas, tipos));
      setObservacoesEdicao(detalhe?.observacoes ?? "");
      setFaltando(new Set());
    },
    [fichas],
  );

  const iniciarEdicao = useCallback(
    (anamneseId, detalhe) => {
      if (!fichas[anamneseId]) return;
      if (emRota) {
        irPara(
          caminhos.pacienteAnamnese(pacienteId, anamneseId, { editar: true }),
        );
        return;
      }
      setEditandoLocal(anamneseId);
      preencherEdicao(anamneseId, detalhe);
    },
    [fichas, emRota, irPara, pacienteId, preencherEdicao],
  );

  // F5 / link direto em .../editar: carrega os campos quando ficha e detalhe chegam.
  useEffect(() => {
    if (!emRota) return;
    if (!rota.editar) {
      edicaoIniciadaRef.current = null;
      return;
    }
    const id = rota.anamneseId;
    if (edicaoIniciadaRef.current === id || !fichas[id] || !detalhes[id])
      return;
    edicaoIniciadaRef.current = id;
    preencherEdicao(id, detalhes[id]);
  }, [
    emRota,
    rota?.editar,
    rota?.anamneseId,
    fichas,
    detalhes,
    preencherEdicao,
  ]);

  // substituir: só quando vem do salvar (o Voltar não reabre o editor); Cancelar empilha. onClick passa o evento, por isso o === true.
  const sairDaEdicao = useCallback(
    (substituir) => {
      if (!emRota) {
        setEditandoLocal(null);
        return;
      }
      const destino =
        rota.anamneseId != null
          ? caminhos.pacienteAnamnese(pacienteId, rota.anamneseId)
          : caminhos.paciente(pacienteId, "anamnese");
      irPara(destino, substituir === true ? { replace: true } : undefined);
    },
    [emRota, irPara, pacienteId, rota?.anamneseId],
  );

  const responder = useCallback(
    (resposta) => {
      const perguntas = (fichas[editandoId]?.itens || [])
        .map((i) => i.pergunta)
        .filter(Boolean);
      setRespostasEdicao((antes) =>
        aplicarMudancaResposta(antes, perguntas, {
          ...resposta,
          perguntaId: resposta.perguntaId,
        }),
      );
      setFaltando((antes) => {
        if (!antes.has(resposta.perguntaId)) return antes;
        const depois = new Set(antes);
        depois.delete(resposta.perguntaId);
        return depois;
      });
    },
    [fichas, editandoId],
  );

  const salvarEdicao = useCallback(async () => {
    const ficha = fichas[editandoId];
    if (!roleUserId || !ficha) {
      toast.error(
        "Não é possível salvar: roleUserId ausente ou ficha não carregada.",
      );
      return;
    }
    // F5 em .../editar: campos ainda não carregados; salvar gravaria respostas vazias.
    if (emRota && edicaoIniciadaRef.current !== editandoId) return;
    const linhas = [];
    const pendentes = new Set();
    for (const item of sortFichaItens(ficha)) {
      if (!perguntaFilhaVisivel(item.pergunta, respostasEdicao)) continue;
      const resposta = respostasEdicao[item.pergunta.id];
      if (item.obrigatorio && !isRespostaPreenchida(item.pergunta, resposta))
        pendentes.add(item.pergunta.id);
      linhas.push(...buildRespostaApiRows(item.pergunta, resposta));
    }
    setFaltando(pendentes);
    if (pendentes.size > 0) {
      toast.error("Preencha todas as perguntas obrigatórias.");
      return;
    }
    setSalvando(true);
    try {
      const salvo = await anamneseApi.editPaciente(
        pacienteId,
        editandoId,
        roleUserId,
        { respostas: linhas, observacoes: observacoesEdicao },
      );
      // O detalhe guardado é o de antes do salvar: a próxima edição tem de partir do que ficou gravado.
      // Sem o detalhe na resposta, a entrada sai e o efeito do detalhe rebusca no servidor.
      setDetalhes(({ [editandoId]: _antigo, ...resto }) =>
        Array.isArray(salvo?.respostas)
          ? { ...resto, [editandoId]: salvo }
          : resto,
      );
      toast.success("Anamnese atualizada com sucesso!");
      sairDaEdicao(true);
    } catch (e) {
      toast.error(e?.message || "Erro ao salvar anamnese.");
    } finally {
      setSalvando(false);
    }
  }, [
    editandoId,
    fichas,
    roleUserId,
    respostasEdicao,
    observacoesEdicao,
    toast,
    sairDaEdicao,
    pacienteId,
    emRota,
  ]);

  const rotulos = useMemo(
    () => (linha) => {
      const quando =
        (linha.dataHora &&
          formatarInstante(linha.dataHora, fuso, "dataHora")) ||
        "sem data";
      const situacao = linha.assinaturaPaciente
        ? "Assinada"
        : "Aguardando assinatura";
      return `${quando} · ${linha.anamneseNome || "Anamnese"} · ${situacao}`;
    },
    [fuso],
  );

  if (carregandoEfetivo) return <Carregando texto="Carregando anamneses..." />;

  if (falhaLista) {
    return (
      <AvisoFalhaCarga
        titulo="Não foi possível carregar as anamneses"
        onTentar={() => {
          setCarregando(true);
          rebuscarLista();
        }}
      />
    );
  }

  if (anamneses.length === 0) {
    return (
      <div className="text-center py-12 text-[#94a3b8]">
        <ClipboardList className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-[14px] font-medium">Nenhuma anamnese preenchida</p>
        <p className="text-[12px] mt-1">
          Preencha uma ficha na jornada do paciente
        </p>
      </div>
    );
  }

  if (
    emRota &&
    rota.anamneseId != null &&
    !anamneses.some((a) => String(a.id) === rota.anamneseId)
  ) {
    return <NaoEncontrado />;
  }

  if (anamnesesValidas.length === 0 && pedidosEmBranco.length > 0) {
    return (
      <div className="space-y-4">
        <BannerPedidosEmBranco pedidos={pedidosEmBranco} fuso={fuso} />
        <div className="text-center py-12 text-[#94a3b8]">
          <ClipboardList className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-[14px] font-medium">
            Aguardando o paciente responder a anamnese enviada
          </p>
          <p className="text-[12px] mt-1">
            As respostas aparecerão aqui assim que o paciente concluir o preenchimento.
          </p>
        </div>
      </div>
    );
  }

  const atual =
    anamnesesValidas.find((a) => String(a.id) === String(escolhidaId)) ||
    anamnesesValidas[0];
  const detalhe = detalhes[atual.id] || atual;

  if (editandoId != null && String(editandoId) === String(atual.id)) {
    if (emRota && edicaoIniciadaRef.current !== editandoId) {
      if (String(falhaCargaId) !== String(atual.id))
        return <Carregando texto="Carregando anamnese..." />;
      return (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-[13px] text-[#64748b]">
          <span>Não foi possível carregar a anamnese.</span>
          <button
            type="button"
            onClick={sairDaEdicao}
            className="font-semibold text-slate-500 hover:text-slate-700"
          >
            Cancelar
          </button>
        </div>
      );
    }
    return (
      <FormularioEdicao
        ficha={fichas[atual.id]}
        respostas={respostasEdicao}
        observacoes={observacoesEdicao}
        faltando={faltando}
        salvando={salvando}
        sexo={pacienteSexo}
        aoCancelar={sairDaEdicao}
        aoSalvar={salvarEdicao}
        aoMudarObservacoes={setObservacoesEdicao}
        aoResponder={responder}
      />
    );
  }

  const trocarPreenchimento = (e) => {
    if (emRota) irPara(caminhos.pacienteAnamnese(pacienteId, e.target.value));
    else setEscolhidaLocal(e.target.value);
  };
  return (
    <div className="space-y-4">
      <BannerPedidosEmBranco pedidos={pedidosEmBranco} fuso={fuso} />
      <label className="block min-w-0">
        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Preenchimentos
        </span>
        <select
          value={atual.id}
          onChange={trocarPreenchimento}
          className="w-full max-w-xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 outline-none focus:border-[#00a88e]"
        >
          {anamnesesValidas.map((an) => (
            <option key={an.id} value={an.id}>
              {rotulos(an)}
            </option>
          ))}
        </select>
      </label>
      <AnamneseDocumentoView
        pacienteId={pacienteId}
        preenchimentoId={atual.id}
        pacienteTelefone={pacienteTelefone}
        somenteLeitura={somenteLeitura}
        anamneseId={idDoTemplate(detalhe, atual)}
        onModificar={
          // Só com o detalhe do servidor em mãos: a linha da lista não traz as respostas.
          !atual.preenchidoPorPaciente && fichas[atual.id] && detalhes[atual.id]
            ? () => iniciarEdicao(atual.id, detalhes[atual.id])
            : undefined
        }
      />
    </div>
  );
}
