import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../config/apiEnv.js", () => ({
  resolveApiUrl: (caminho) => caminho,
}));

vi.mock("../services/api.js", () => ({
  authHeadersForFetch: vi.fn(async () => ({ Authorization: "Bearer tok-me" })),
  getOrgId: () => "",
}));

import { fetchAuthMeSnapshot, invalidateAuthMeCache } from "./authMeProbe.js";

function resposta(status, ok, payload = { eu: true, nomeCompleto: "Dra. Ana" }) {
  return { status, ok, json: async () => payload };
}

describe("sonda do /me", () => {
  afterEach(() => {
    invalidateAuthMeCache();
    sessionStorage.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("faz um GET com Authorization Bearer, devolve status, corpo e cacheia quando nomeCompleto existe", async () => {
    const buscar = vi.fn(async () => resposta(200, true));
    vi.stubGlobal("fetch", buscar);
    const primeira = await fetchAuthMeSnapshot();
    const segunda = await fetchAuthMeSnapshot();
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(primeira).toEqual({
      status: 200,
      payload: { eu: true, nomeCompleto: "Dra. Ana" },
      ok: true,
    });
    expect(segunda).toEqual(primeira);
    expect(buscar.mock.calls[0][0]).toBe("/api/auth/me");
    expect(buscar.mock.calls[0][1]).toMatchObject({
      method: "GET",
      credentials: "include",
      headers: { Authorization: "Bearer tok-me" },
    });
  });

  it("nao grava no cache TTL quando nomeCompleto esta ausente (defesa A2)", async () => {
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(resposta(200, true, { eu: true }))
      .mockResolvedValueOnce(resposta(200, true, { eu: true, nomeCompleto: "Dra. Ana" }));
    vi.stubGlobal("fetch", buscar);
    const primeira = await fetchAuthMeSnapshot();
    const segunda = await fetchAuthMeSnapshot();
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(primeira.payload).toEqual({ eu: true });
    expect(segunda.payload).toEqual({ eu: true, nomeCompleto: "Dra. Ana" });
  });

  it("401 e ausencia de sessao e nao lanca nem cacheia", async () => {
    const buscar = vi.fn(async () => resposta(401, false));
    vi.stubGlobal("fetch", buscar);
    const snap = await fetchAuthMeSnapshot();
    expect(snap).toEqual({ status: 401, payload: null, ok: false });
    await fetchAuthMeSnapshot();
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});
