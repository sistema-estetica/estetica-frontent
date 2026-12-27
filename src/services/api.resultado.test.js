import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ token: "tok-novo" }));

vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: {
          session: { access_token: estado.token, refresh_token: "refresh" },
        },
        error: null,
      })),
      refreshSession: vi.fn(),
    },
  },
}));

import { agendasApi, confirmacaoPublicaApi, pacientesApi, setOrgId } from "./api";

const ORG = "11111111-2222-3333-4444-555555555555";

function resposta(status, body = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    statusText: "",
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe("api.js pedidos reescritos", () => {
  beforeEach(() => {
    estado.token = "tok-novo";
    setOrgId(ORG);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => resposta(200, { content: [], totalElements: 0 })),
    );
  });

  it("lista com semAgendamentoFuturo manda esse filtro na query", async () => {
    await pacientesApi.list({ semAgendamentoFuturo: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    const pedido = new URL(url, "http://localhost");
    expect(pedido.pathname).toBe("/api/v1/pacientes");
    expect(pedido.searchParams.get("semAgendamentoFuturo")).toBe("true");
    expect(init.method ?? "GET").toBe("GET");
    expect(init.headers["X-Org-Id"]).toBe(ORG);
    expect(init.headers.Authorization).toBe("Bearer tok-novo");
  });

  it("lista lê a página atual do campo `page` que o servidor manda (PageResponse)", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      resposta(200, {
        content: [{ id: "p21" }],
        page: 1,
        size: 20,
        totalElements: 136,
        totalPages: 7,
        first: false,
        last: false,
      }),
    );
    const pagina = await pacientesApi.list({ page: 1, size: 20 });
    expect(pagina).toMatchObject({ number: 1, totalPages: 7, totalElements: 136, first: false, last: false });
  });

  it("lista continua aceitando a página atual em `number` (Page cru do Spring)", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(resposta(200, { content: [], number: 3, totalPages: 7 }));
    expect((await pacientesApi.list({ page: 3 })).number).toBe(3);
  });

  it("resposta pública sai em POST com os dois cabeçalhos, sem corpo", async () => {
    await confirmacaoPublicaApi.responder("tok-publico", "confirmado");
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    const pedido = new URL(url, "http://localhost");
    expect(pedido.pathname).toBe("/c/tok-publico/responder");
    expect(pedido.searchParams.get("resposta")).toBe("confirmado");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.headers["X-Requested-With"]).toBe("XMLHttpRequest");
    expect(init.body ?? null).toBeNull();
    expect(init.credentials).toBe("omit");
  });

  it("pacientesApi.kpis consulta GET /api/v1/pacientes/kpis com X-Org-Id e Bearer", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      resposta(200, { totalAtivos: 12, totalSemPlano: 3, semPlanoTop5: [], aniversariantesTop5: [], agendamentosHoje: [] }),
    );
    const dados = await pacientesApi.kpis();
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(new URL(url, "http://localhost").pathname).toBe("/api/v1/pacientes/kpis");
    expect(init.method ?? "GET").toBe("GET");
    expect(init.headers["X-Org-Id"]).toBe(ORG);
    expect(init.headers.Authorization).toBe("Bearer tok-novo");
    expect(dados.totalAtivos).toBe(12);
  });

  it("dedupe in-flight em GET sem signal compartilha 1 fetch e clona o resultado entre assinantes", async () => {
    let resolver;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolver = () => res(resposta(200, { totalAtivos: 5, itens: [{ id: 1 }] }));
        }),
    );
    const p1 = pacientesApi.kpis();
    const p2 = pacientesApi.kpis();
    await new Promise((r) => setTimeout(r, 0));
    resolver();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(r2);
    expect(r1).not.toBe(r2);
    r1.itens.push({ id: 2 });
    expect(r2.itens).toHaveLength(1);
  });

  it("GET com AbortSignal nao entra no dedupe in-flight (defesa A1)", async () => {
    const c1 = new AbortController();
    const c2 = new AbortController();
    let resolver1;
    let resolver2;
    vi.mocked(fetch)
      .mockImplementationOnce(() => new Promise((res) => { resolver1 = () => res(resposta(200, [])); }))
      .mockImplementationOnce(() => new Promise((res) => { resolver2 = () => res(resposta(200, [])); }));
    const p1 = agendasApi.byRange("2026-10-01", "2026-10-01", { signal: c1.signal });
    const p2 = agendasApi.byRange("2026-10-01", "2026-10-01", { signal: c2.signal });
    await new Promise((r) => setTimeout(r, 0));
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
    resolver1();
    resolver2();
    await Promise.all([p1, p2]);
  });

  it("GET de entidade mutável (paciente) nao entra no dedupe in-flight", async () => {
    let resolver1;
    let resolver2;
    vi.mocked(fetch)
      .mockImplementationOnce(() => new Promise((res) => { resolver1 = () => res(resposta(200, { id: "p1", nome: "Antigo" })); }))
      .mockImplementationOnce(() => new Promise((res) => { resolver2 = () => res(resposta(200, { id: "p1", nome: "Novo" })); }));
    const p1 = pacientesApi.get("p1");
    const p2 = pacientesApi.get("p1");
    await new Promise((r) => setTimeout(r, 0));
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
    resolver1();
    resolver2();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.nome).toBe("Antigo");
    expect(r2.nome).toBe("Novo");
  });
});
