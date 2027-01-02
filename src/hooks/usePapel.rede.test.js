import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import captura from "../constants/__fixtures__/permissoesCaptura.json";
import { papelDe, PERMISSOES, PERFIS_ACESSO, PESOS_PERFIL } from "./usePapel";

// Rede de caixa-preta: grava o retorno completo de papelDe por papel e permissao.
const ETAPAS = [
  "anamnese",
  "avaliacao",
  "planejamento",
  "termos",
  "procedimento",
  "retorno",
  "retorno-avulso",
  "inexistente",
  "",
];
// Catálogo de ANTES da limpeza dos nomes antigos: as assinaturas abaixo foram gravadas com ele e não
// mudaram, o que prova que cada papel segue podendo exatamente o mesmo.
const ANTIGO = captura.constantes.PERMISSOES.entradas;
const TODAS = Object.values(ANTIGO);
const PAPEIS = [
  ...new Set([
    ...Object.values(PERFIS_ACESSO),
    ...Object.keys(PESOS_PERFIL),
    "CST_X",
    "DESCONHECIDO",
    "",
    undefined,
  ]),
];
const NIVEIS = [...Object.values(PERFIS_ACESSO), "CST_X", undefined];

function normaliza(r) {
  const o = {};
  for (const k of Object.keys(r).sort()) {
    const v = r[k];
    if (typeof v !== "function") o[k] = k === "PERMISSOES" ? ANTIGO : v;
  }
  o.isAtLeast = NIVEIS.map((n) => r.isAtLeast(n));
  o.hasPerm = [...TODAS, "NAO_EXISTE", undefined].map((p) => r.hasPerm(p));
  o.hasAny = [[], ["NAO_EXISTE"], TODAS, TODAS.slice(0, 1)].map((l) =>
    r.hasAnyPerm(l),
  );
  o.hasAll = [[], ["NAO_EXISTE"], TODAS, TODAS.slice(0, 1)].map((l) =>
    r.hasAllPerms(l),
  );
  o.etapas = ETAPAS.map((e) => r.getEstadoEtapaAtendimento(e));
  return o;
}

const sha = (x) =>
  createHash("sha1").update(JSON.stringify(x)).digest("hex").slice(0, 12);

function resumo(papel, permissoes, roleUserId) {
  const r = papelDe({ papel, permissoes, roleUserId });
  const n = normaliza(r);
  return { hash: sha(n) };
}

function unitarias(papel) {
  return sha(TODAS.map((p) => normaliza(papelDe({ papel, permissoes: [p] }))));
}

describe("papelDe: rede do retorno completo", () => {
  it("forma do retorno", () => {
    const r = papelDe({ papel: "DONO", permissoes: ["AGENDA_VER"] });
    expect(Object.keys(r).length).toBe(95);
    expect(r.PERMISSOES).toBe(PERMISSOES);
    expect(r.PERFIS_ACESSO).toBe(PERFIS_ACESSO);
    expect(papelDe()).toMatchObject({
      papel: undefined,
      roleUserId: "",
      permissoes: [],
    });
  });

  it("tabela por papel: vazio, todas, unitarias", () => {
    const tabela = {};
    for (const papel of PAPEIS) {
      tabela[String(papel)] = [
        resumo(papel, [], "").hash,
        resumo(papel, TODAS, "ru").hash,
        unitarias(papel),
      ];
    }
    expect(tabela).toEqual({
      DONO: ["f62bf73f0dab", "0a90173bdfe2", "cb48b462d010"],
      ADMINISTRADOR: ["ce173b3baab1", "5e2e1b751a27", "72172c71d5af"],
      SOCIO: ["9d8f6ee783b4", "54df323531d6", "657d4d223fe5"],
      PROFISSIONAL_CLINICO: ["43a2534eca7a", "e5d9d6da4c6f", "21dd8f259e80"],
      MEDICO: ["9faae84e12aa", "189c96ac0152", "ad093c4b032b"],
      ENFERMEIRO: ["221a1b1ffb52", "2308f936eb1f", "966076497405"],
      BIOMEDICO: ["561c2f6aeca6", "af7fa747f215", "2a0b3953c521"],
      SECRETARIA: ["1a093f580a8a", "975cc2a26ab4", "fab5805d46a1"],
      APOIO: ["2eb43b9777fe", "269ed409d02e", "cbbb4a35b05d"],
      NIVEL_5: ["28092b96ac54", "110c695542d0", "76e57aa72f52"],
      NIVEL_4: ["20b5dc558ab5", "549680086035", "2f7d155b0930"],
      NIVEL_3: ["3205b131114e", "91fa3e0b671e", "885e59480a89"],
      NIVEL_2: ["e3c8d8aafb41", "fa4f4acc18db", "e527e1282d1f"],
      NIVEL_1: ["3c4300ee1257", "365bee16d1c9", "dbda61f60cf4"],
      ADMIN: ["3fa0f9b4ee27", "044f4f99e3a3", "18152e8614c3"],
      PROFISSIONAL: ["bb57664c0fdf", "18aff36d9ab6", "de2b5a263538"],
      CST_X: ["b1f1b4a048c9", "e2f7fb5550ef", "216233204430"],
      DESCONHECIDO: ["f6daa8641e33", "455108fcd9b7", "4b9b5ed1022e"],
      "": ["573152253791", "2aa8964d26b1", "3a01b6cc16f9"],
      undefined: ["39db7f555f47", "9e1464ef7378", "5932bbdc5eb7"],
    });
  });
});
