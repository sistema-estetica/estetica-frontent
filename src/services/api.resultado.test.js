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

import { confirmacaoPublicaApi, pacientesApi, setOrgId } from "./api";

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
});
