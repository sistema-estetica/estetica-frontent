import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { access_token: "tok" } }, error: null })),
      refreshSession: vi.fn(),
    },
  },
}));

import { equipeApi, perfilApi, setOrgId } from "./api";

const ORG = "11111111-2222-3333-4444-555555555555";
const ok = (corpo = { ok: true }) => ({
  status: 200,
  ok: true,
  statusText: "",
  headers: new Headers({ "content-type": "application/json" }),
  json: async () => corpo,
  text: async () => JSON.stringify(corpo),
});

let fetchFalso;
const ultima = () => {
  const [url, init] = fetchFalso.mock.calls.at(-1);
  const u = new URL(url, "http://localhost");
  return { caminho: u.pathname + u.search, init };
};

beforeEach(() => {
  fetchFalso = vi.fn(async () => ok());
  vi.stubGlobal("fetch", fetchFalso);
  setOrgId(ORG);
});
afterEach(() => vi.unstubAllGlobals());

describe("equipeApi", () => {
  it("create: POST /api/v1/equipe com o corpo em JSON", async () => {
    const dados = { usuarioId: "u1", roleId: "r1", perfilAcessoId: "p1" };
    await equipeApi.create(dados);
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/equipe");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(dados);
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(init.headers["X-Org-Id"]).toBe(ORG);
  });

  it("update: PUT /api/v1/equipe/<id> com o corpo em JSON", async () => {
    await equipeApi.update("m-7", { apareceNaAgenda: true });
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/equipe/m-7");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ apareceNaAgenda: true });
  });

  it("list e get seguem GET", async () => {
    await equipeApi.list();
    expect(ultima().caminho).toBe("/api/v1/equipe");
    expect(ultima().init.method).toBeUndefined();
    await equipeApi.get("m-7");
    expect(ultima().caminho).toBe("/api/v1/equipe/m-7");
  });

  it("inativar: POST com o motivo no corpo, nunca na URL", async () => {
    await equipeApi.inativar("7", { motivo: "Saiu" });
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/equipe/7/inativar");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ motivo: "Saiu" });
  });

  it("remove não existe (a desativação usa inativar)", () => {
    expect(equipeApi.remove).toBeUndefined();
    expect(Object.keys(equipeApi).sort()).toEqual([
      "create",
      "get",
      "inativar",
      "list",
      "update",
    ]);
  });
});

describe("perfilApi", () => {
  it("buscar: GET /api/v1/perfil repassando opções (signal)", async () => {
    const ctl = new AbortController();
    await perfilApi.buscar({ signal: ctl.signal });
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/perfil");
    expect(init.signal).toBe(ctl.signal);
    expect(init.method).toBeUndefined();
  });

  it("atualizar: PUT /api/v1/perfil com o corpo", async () => {
    await perfilApi.atualizar({ nomeCompleto: "Ana" });
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/perfil");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ nomeCompleto: "Ana" });
  });

  it("uploadFoto: POST multipart em /api/v1/perfil/foto, campo file, sem Content-Type", async () => {
    const arq = new Blob(["x"], { type: "image/png" });
    await perfilApi.uploadFoto(arq);
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/perfil/foto");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get("file")).toBeInstanceOf(Blob);
    expect(init.headers["Content-Type"]).toBeUndefined();
  });

  it("buscarAssinatura: GET /api/v1/perfil/assinatura", async () => {
    await perfilApi.buscarAssinatura();
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/perfil/assinatura");
    expect(init.method).toBeUndefined();
  });

  it("salvarAssinatura: PUT com {assinaturaPadrao}", async () => {
    await perfilApi.salvarAssinatura("Dra. Ana");
    const { caminho, init } = ultima();
    expect(caminho).toBe("/api/v1/perfil/assinatura");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ assinaturaPadrao: "Dra. Ana" });
  });

  it("quem está em duas clínicas: trocar a clínica muda o X-Org-Id de toda chamada do perfil", async () => {
    const ORG_B = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    setOrgId(ORG_B);
    await perfilApi.buscar();
    await perfilApi.atualizar({ nomeCompleto: "Ana" });
    await perfilApi.uploadFoto(new Blob(["x"], { type: "image/png" }));
    await perfilApi.buscarAssinatura();
    await perfilApi.salvarAssinatura("B");
    await perfilApi.getOrientacoesTemplate("Botox");
    await perfilApi.salvarOrientacoesTemplate("Botox", []);
    expect(fetchFalso.mock.calls.map(([, init]) => init.headers["X-Org-Id"])).toEqual(Array(7).fill(ORG_B));
  });
});
