import React from "react";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlanosTab } from "./PlanosTab.jsx";

const h = vi.hoisted(() => ({ modalProps: [], toast: null }));

vi.mock("../../services/api.js", () => ({
  planejamentosApi: {
    listarPorPaciente: vi.fn(),
    detalhe: vi.fn(),
    atualizarItem: vi.fn(),
    adicionarItem: vi.fn(),
    removerItem: vi.fn(),
    alterarStatus: vi.fn(),
    criar: vi.fn(),
    salvar: vi.fn(),
  },
  procedimentosApi: { byPaciente: vi.fn().mockResolvedValue([]) },
  pacientesGaleriaApi: { list: vi.fn().mockResolvedValue([]) },
  pacientesApi: {
    get: vi.fn().mockResolvedValue({ id: "pac-1", nome: "Paciente Teste" }),
  },
  termosApi: { resolver: vi.fn().mockResolvedValue({ faltantes: [] }) },
  getApiErrorDetail: (e) => e?.detalheApi || "",
}));

vi.mock("../../hooks/useProcedimentosOptions.js", () => ({
  useProcedimentosOptions: () => ({
    options: [
      { id: "cat-1", nomeProcedimento: "Botox Testa", valorPadrao: 1200 },
      {
        id: "cat-2",
        nomeProcedimento: "Preenchimento Labial",
        valorPadrao: 1800,
      },
    ],
    loading: false,
  }),
}));

vi.mock("../../hooks/usePapel.js", () => ({
  usePapel: () => ({ canSeeOrcamentos: true, canEditPrecosOrcados: true }),
}));

vi.mock("../hooks/useFusoClinica.js", () => ({
  useFusoClinica: () => ({ fuso: "America/Sao_Paulo" }),
}));

vi.mock("../../contexts/useToast.js", () => ({ useToast: () => h.toast }));

vi.mock("./PlanoItemEditModal.jsx", () => ({
  PlanoItemEditModal: (props) => {
    h.modalProps.push(props);
    return null;
  },
}));
const { planejamentosApi } = await import("../../services/api.js");

// Id de outro banco (local/homologação): o id do status é gen_random_uuid(), só o código é estável.
const FINALIZADO = "99999999-9999-4999-8999-999999999999";
const ID_PLANO = "00000000-0000-0000-0000-000000000001";
const ID_A = "11111111-1111-1111-1111-111111111111";
const ID_B = "22222222-2222-2222-2222-222222222222";
const AG_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const AG_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

const sessaoB = { agendaId: AG_B, dataAgendamento: "2026-12-01", horaInicio: "09:00:00", statusCodigo: "realizado", tipoProcedimentoCodigo: "procedimento" };

// Formato da LISTA (PlanejamentoItemResumoDTO): leva statusProcedimentoCodigo.
const lista = (dataA) => [{
  planejamentoId: ID_PLANO, statusCodigo: "ativo", statusNome: "Ativo", observacao: "", valorTotal: 0,
  itens: [
    { planejamentoItemId: ID_A, catalogoProcedimentoSaudeId: "cat-1", tipo: "manual", valorOrcado: 1200, dataPlanejada: dataA, statusProcedimentoId: null, statusProcedimentoCodigo: null, sessoes: [] },
    { planejamentoItemId: ID_B, catalogoProcedimentoSaudeId: "cat-2", tipo: "manual", valorOrcado: 1800, dataPlanejada: "2026-12-01", statusProcedimentoId: FINALIZADO, statusProcedimentoCodigo: "finalizado", sessoes: [sessaoB] },
  ],
}];
// Formato do DETALHE (PlanejamentoItemDetalheDTO): id + código do status.
const detalhe = (dataA) => ({
  planejamentoId: ID_PLANO, statusCodigo: "ativo", statusNome: "Ativo", observacao: "",
  itens: [
    { planejamentoItemId: ID_A, catalogoProcedimentoSaudeId: "cat-1", tipo: "manual", valorOrcado: 1200, dataPlanejada: dataA, statusProcedimentoId: null, sessoes: [] },
    { planejamentoItemId: ID_B, catalogoProcedimentoSaudeId: "cat-2", tipo: "manual", valorOrcado: 1800, dataPlanejada: "2026-12-01", statusProcedimentoId: FINALIZADO, statusProcedimentoCodigo: CODIGO_DETALHE, sessoes: [sessaoB] },
  ],
});

const CODIGO_DETALHE = "finalizado";

async function esperar(ms = 60) {
  await act(async () => { await new Promise((r) => setTimeout(r, ms)); });
}

describe("consulta: mudar a data de um item não muda o status do vizinho realizado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.modalProps.length = 0;
    h.toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    let dataA = "2026-12-20";
    planejamentosApi.listarPorPaciente.mockImplementation(async () => lista(dataA));
    planejamentosApi.detalhe.mockImplementation(async () => detalhe(dataA));
    planejamentosApi.atualizarItem.mockImplementation(async (_p, _i, body) => { dataA = body.dataPlanejada; return {}; });
    planejamentosApi.salvar.mockImplementation(async () => detalhe(dataA));
    window.matchMedia ||= vi.fn().mockImplementation((q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  });

  it("lápis: o vizinho continua Realizado", async () => {
    render(<PlanosTab variant="consulta" pacienteId="pac-1" paciente={{ id: "pac-1", nome: "P" }} roleUserId="ru-1" onAgendarItem={() => {}} />);
    await esperar();
    const antes = screen.getAllByText(/Realizado/).length;
    expect(antes).toBeGreaterThan(0);
    const editar = screen.getAllByTitle(/Editar/i);
    fireEvent.click(editar[0]);
    await esperar();
    const props = h.modalProps.at(-1);
    await act(async () => { await props.onSave({ ...props.item, dataPlanejada: "2026-12-22" }); });
    await esperar();
    expect(planejamentosApi.atualizarItem).toHaveBeenCalled();
    expect({ realizado: screen.queryAllByText(/Realizado/).length }).toEqual({ realizado: antes });
  });

  it("Mudar data (menu de agendar): o vizinho continua Realizado depois de reler o detalhe", async () => {
    const onAgendarItem = vi.fn((_item, onSaved) => onSaved?.());
    render(<PlanosTab variant="consulta" pacienteId="pac-1" paciente={{ id: "pac-1", nome: "P" }} roleUserId="ru-1" onAgendarItem={onAgendarItem} />);
    await esperar();
    const antes = screen.getAllByText(/Realizado/).length;
    expect(antes).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByTitle(/Mudar data planejada|Agendar procedimento/)[0]);
    fireEvent.click(screen.getByText("Amanhã"));
    await esperar(120);
    expect(onAgendarItem).toHaveBeenCalled();
    expect(planejamentosApi.detalhe).toHaveBeenCalled();
    expect({ realizado: screen.queryAllByText(/Realizado/).length }).toEqual({ realizado: antes });
  });
});
