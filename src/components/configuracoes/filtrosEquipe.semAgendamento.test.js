// Atendimento sem agendamento nunca gera agenda. A consulta fechada assim chega do servidor numa lista à parte
// (`semAgendamento`) e tem de contar como atendimento do mês da profissional, sem dobrar o que tem agenda.
import { describe, expect, it } from "vitest";
import {
  calcularStats,
  filtrarEOrdenarEquipe,
  realizadosNoMes,
} from "./filtrosEquipe";

const HOJE = "2026-10-20";
const ana = { id: "ana", nomeCompleto: "Ana", ativo: true, apareceNaAgenda: true };
const bia = { id: "bia", nomeCompleto: "Bia", ativo: true, apareceNaAgenda: true };

const agendaRealizada = (id, profissional, dia) => ({
  id,
  profissionalRoleUserId: profissional,
  pacienteId: `pac-${id}`,
  dataAgendamento: dia,
  statusCodigo: "realizado",
});
const consultaSemAgendamento = (id, profissional, dia) => ({
  ...agendaRealizada(id, profissional, dia),
  atendimentoId: id,
  semAgendamento: true,
});

describe("Equipe: atendimento sem agendamento conta no mês", () => {
  const agenda = [agendaRealizada("a1", "ana", "2026-10-05")];
  const semAgendamento = [
    consultaSemAgendamento("c1", "ana", "2026-10-06"),
    consultaSemAgendamento("c2", "bia", "2026-10-07"),
    consultaSemAgendamento("c3", "bia", "2026-09-30"), // mês passado: fora
  ];

  it("realizadosNoMes soma as consultas sem agendamento da pessoa às agendas realizadas", () => {
    expect(realizadosNoMes(agenda, ana, HOJE, semAgendamento).map((a) => a.id)).toEqual(["a1", "c1"]);
    expect(realizadosNoMes(agenda, bia, HOJE, semAgendamento).map((a) => a.id)).toEqual(["c2"]);
  });

  it("sem a lista nova, a conta é a de sempre (só a agenda)", () => {
    expect(realizadosNoMes(agenda, ana, HOJE)).toHaveLength(1);
    expect(realizadosNoMes(agenda, bia, HOJE)).toHaveLength(0);
  });

  it("agenda ainda não carregada continua sem número, mesmo com consultas sem agendamento", () => {
    expect(realizadosNoMes(null, ana, HOJE, semAgendamento)).toEqual([]);
    expect(calcularStats([ana, bia], null, HOJE, semAgendamento).mes).toBe(0);
  });

  it("o cartão do mês soma as duas listas; o de hoje continua só com a agenda", () => {
    const stats = calcularStats(
      [ana, bia],
      agenda,
      HOJE,
      [...semAgendamento, consultaSemAgendamento("c4", "ana", HOJE)],
    );
    expect(stats.mes).toBe(4); // a1 + c1 + c2 + c4
    expect(stats.hoje).toBe(0);
  });

  it('o filtro "com atendimento no mês" e a ordem "mais atendimentos" enxergam quem só atendeu sem agendar', () => {
    const base = { agenda, hojeIso: HOJE, semAgendamento };
    const comAtendimento = filtrarEOrdenarEquipe([ana, bia], {
      ...base,
      selectedAtendimentoFilters: ["mes"],
      sortOption: "az",
    });
    expect(comAtendimento.map((u) => u.id)).toEqual(["ana", "bia"]);

    const ordenados = filtrarEOrdenarEquipe([bia, ana], { ...base, sortOption: "atendimentos" });
    expect(ordenados.map((u) => u.id)).toEqual(["ana", "bia"]); // Ana 2, Bia 1
  });
});
