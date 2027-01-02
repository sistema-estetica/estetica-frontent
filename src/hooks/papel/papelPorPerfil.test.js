import { describe, expect, it } from "vitest";
import { papelDe } from "../usePapel";
import perfis from "./__fixtures__/perfisDeProducao.json";

// O que a tela libera para cada perfil, com as funções que os perfis têm em produção (mesmos conjuntos do
// servidor: acesso-por-perfil/perfis.txt). O retrato foi gravado com o código de ANTES da limpeza dos nomes
// antigos; mudar aqui é mudar o acesso de alguém.
const ETAPAS = [
  "anamnese",
  "avaliacao",
  "planejamento",
  "termos",
  "procedimento",
  "retorno",
];

describe("o que cada perfil vê e faz na tela", () => {
  it.each(Object.entries(perfis))("%s", (variacao, permissoes) => {
    const papel = variacao.replace(/_?#?\d+$/, "");
    const r = papelDe({ papel, permissoes, roleUserId: "ru" });
    const libera = Object.keys(r)
      .filter((k) => r[k] === true)
      .sort();
    const etapas = ETAPAS.map((e) => `${e}: ${r.getEstadoEtapaAtendimento(e)}`);
    expect({ papel, libera, etapas }).toMatchSnapshot();
  });
});
