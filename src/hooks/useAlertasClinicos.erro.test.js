import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  EMPTY_RESUMO,
  clearResumoClinicoCache,
  useAlertasClinicos,
} from "./useAlertasClinicos.js";

vi.mock("../services/api", () => ({
  perfilClinicoApi: { resumo: vi.fn() },
}));

import { perfilClinicoApi } from "../services/api";

const comAlergia = {
  temVigente: true,
  alergiasPrincipioAtivo: [{ id: "x", nome: "Dipirona", criticidade: "ALTA" }],
};

const montar = (inicial) =>
  renderHook(({ id, refreshKey }) => useAlertasClinicos(id, { refreshKey }), {
    initialProps: inicial,
  });

// card "Erro ao carregar mostra o paciente como sem alergia"
describe("useAlertasClinicos: falha na busca nao e 'sem alergia'", () => {
  beforeEach(() => {
    clearResumoClinicoCache();
    perfilClinicoApi.resumo.mockReset();
  });

  it("busca que deu certo nao marca erro", async () => {
    perfilClinicoApi.resumo.mockResolvedValue(comAlergia);
    const h = montar({ id: "a" });
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    expect(h.result.current.erro).toBe(false);
    expect(h.result.current.criticosCount).toBe(1);
  });

  it("falha sem nada guardado marca erro (o resumo vazio nao e resposta)", async () => {
    perfilClinicoApi.resumo.mockRejectedValue(new Error("500"));
    const h = montar({ id: "a" });
    expect(h.result.current.erro).toBe(false);
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    expect(h.result.current.erro).toBe(true);
    expect(h.result.current.resumo).toEqual(EMPTY_RESUMO);
  });

  it("recarregar busca de novo e, dando certo, limpa o erro e mostra a alergia", async () => {
    perfilClinicoApi.resumo
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(comAlergia);
    const h = montar({ id: "a" });
    await waitFor(() => expect(h.result.current.erro).toBe(true));
    act(() => h.result.current.recarregar());
    expect(h.result.current.isLoading).toBe(true);
    expect(h.result.current.erro).toBe(false);
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    expect(h.result.current.erro).toBe(false);
    expect(h.result.current.criticosCount).toBe(1);
    expect(perfilClinicoApi.resumo).toHaveBeenCalledTimes(2);
  });

  it("recarregar que falha de novo continua em erro", async () => {
    perfilClinicoApi.resumo.mockRejectedValue(new Error("500"));
    const h = montar({ id: "a" });
    await waitFor(() => expect(h.result.current.erro).toBe(true));
    act(() => h.result.current.recarregar());
    await waitFor(() => expect(perfilClinicoApi.resumo).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    expect(h.result.current.erro).toBe(true);
  });

  it("falha ao atualizar quem ja tinha resumo guardado mantem a alergia, sem erro", async () => {
    perfilClinicoApi.resumo
      .mockResolvedValueOnce(comAlergia)
      .mockRejectedValueOnce(new Error("rede"));
    const h = montar({ id: "a", refreshKey: 0 });
    await waitFor(() => expect(h.result.current.criticosCount).toBe(1));
    h.rerender({ id: "a", refreshKey: 1 });
    await waitFor(() => expect(perfilClinicoApi.resumo).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    expect(h.result.current.erro).toBe(false);
    expect(h.result.current.criticosCount).toBe(1);
  });

  // antes: voltar ao paciente com refreshKey != 0 e a busca falhando mostrava vazio, mesmo havendo cache
  it("voltar a um paciente guardado com a busca falhando mostra o resumo dele, nao vazio", async () => {
    perfilClinicoApi.resumo
      .mockResolvedValueOnce(comAlergia)
      .mockResolvedValueOnce({ temVigente: false });
    const h = montar({ id: "a", refreshKey: 1 });
    await waitFor(() => expect(h.result.current.criticosCount).toBe(1));
    h.rerender({ id: "b", refreshKey: 1 });
    await waitFor(() => expect(perfilClinicoApi.resumo).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    perfilClinicoApi.resumo.mockRejectedValueOnce(new Error("rede"));
    h.rerender({ id: "a", refreshKey: 1 });
    await waitFor(() => expect(perfilClinicoApi.resumo).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(h.result.current.isLoading).toBe(false));
    expect(h.result.current.erro).toBe(false);
    expect(h.result.current.criticosCount).toBe(1);
  });

  it("o erro de um paciente nao passa para o seguinte", async () => {
    perfilClinicoApi.resumo.mockRejectedValueOnce(new Error("500"));
    const h = montar({ id: "a" });
    await waitFor(() => expect(h.result.current.erro).toBe(true));
    perfilClinicoApi.resumo.mockReturnValueOnce(new Promise(() => {}));
    h.rerender({ id: "b" });
    expect(h.result.current.erro).toBe(false);
    expect(h.result.current.isLoading).toBe(true);
  });

  it("sem paciente nao ha erro nem carga", () => {
    const h = montar({ id: null });
    expect(h.result.current.erro).toBe(false);
    expect(h.result.current.isLoading).toBe(false);
  });
});
