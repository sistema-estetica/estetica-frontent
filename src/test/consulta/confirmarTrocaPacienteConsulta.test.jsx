/**
 * A4: iniciar atendimento de outro paciente quando já existe consulta `'aberto'` pede confirmação
 * (voltar para a consulta aberta, iniciar também para o novo paciente, ou cancelar).
 * Consulta `'abandonado'` de outro paciente NÃO abre o modal de confirmação.
 */
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { IDS, agendaDto, pacienteDto } from '../encerrar/cenariosEncerrar.js';
import {
  ATENDIMENTO_ID,
  TIMEOUT,
  assentarMuito,
  clicarBotao,
  consultaDto,
  emConsulta,
  escritasDe,
  montarApp,
  resumoDto,
} from './appConsulta.jsx';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('./canalAvisosTeste.jsx')).avisosProviderFalso());

const PACIENTE_A = pacienteDto;
const PACIENTE_B = {
  id: '33333333-3333-4333-8333-333333333399',
  nomeCompleto: 'Carlos Eduardo',
  cpf: '11144477735',
  telefone: '68999991111',
  sexo: 'M',
  dataNascimento: '1988-08-20',
  ativo: true,
};
const PACIENTE_C = {
  id: '44444444-4444-4444-8444-444444444488',
  nomeCompleto: 'Ana Beatriz',
  cpf: '52998224725',
  telefone: '68999992222',
  sexo: 'F',
  dataNascimento: '1992-04-12',
  ativo: true,
};
const ATENDIMENTO_A_ID = ATENDIMENTO_ID;
const ATENDIMENTO_B_ID = 'c0000000-0000-4000-8000-0000000000bb';
const ATENDIMENTO_C_ID = 'c0000000-0000-4000-8000-0000000000cc';

function agendaB() {
  return {
    ...agendaDto({
      id: IDS.AGENDA_2,
      data: '2026-10-06',
      horaInicio: '10:00:00',
      horaFim: '11:00:00',
      catalogoId: IDS.CATALOGO_1,
      catalogoNome: 'Toxina botulínica',
    }),
    pacienteId: PACIENTE_B.id,
    pacienteNome: PACIENTE_B.nomeCompleto,
    pacienteCpf: PACIENTE_B.cpf,
  };
}

function consultaA(overrides = {}) {
  return consultaDto({
    id: ATENDIMENTO_A_ID,
    pacienteId: PACIENTE_A.id,
    pacienteNome: PACIENTE_A.nomeCompleto,
    pacienteCpf: PACIENTE_A.cpf,
    iniciadoEm: '2026-10-06T12:45:00Z',
    ...overrides,
  });
}

function consultaB() {
  return consultaDto({
    id: ATENDIMENTO_B_ID,
    pacienteId: PACIENTE_B.id,
    pacienteNome: PACIENTE_B.nomeCompleto,
    pacienteCpf: PACIENTE_B.cpf,
    agendaPrincipalId: IDS.AGENDA_2,
    iniciadoEm: '2026-10-06T13:00:00Z',
  });
}

function consultaC() {
  return consultaDto({
    id: ATENDIMENTO_C_ID,
    pacienteId: PACIENTE_C.id,
    pacienteNome: PACIENTE_C.nomeCompleto,
    pacienteCpf: PACIENTE_C.cpf,
    iniciadoEm: '2026-10-06T12:10:00Z',
  });
}

function rotasBase({ minhas, dtoA = consultaA(), dtoB = consultaB() }) {
  return [
    ['GET', /^\/api\/v1\/atendimentos\/minhas$/, () => minhas],
    ['GET', /^\/api\/v1\/pacientes(\/search)?$/, () => ({
      content: [PACIENTE_A, PACIENTE_B, PACIENTE_C],
      totalElements: 3,
      totalPages: 1,
      number: 0,
      size: 20,
    })],
    ['GET', new RegExp(`^/api/v1/pacientes/${PACIENTE_A.id}$`), () => PACIENTE_A],
    ['GET', new RegExp(`^/api/v1/pacientes/${PACIENTE_B.id}$`), () => PACIENTE_B],
    ['GET', new RegExp(`^/api/v1/pacientes/${PACIENTE_C.id}$`), () => PACIENTE_C],
    ['GET', /^\/api\/v1\/procedimentos\/paciente\/[^/]+$/, () => ({})],
    ['POST', /^\/api\/v1\/atendimentos$/, () => dtoB],
    ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_A_ID}$`), () => dtoA],
    ['GET', new RegExp(`^/api/v1/atendimentos/${ATENDIMENTO_B_ID}$`), () => dtoB],
  ];
}

const abrirDe = (srv) => escritasDe(srv, 'POST', /^\/api\/v1\/atendimentos$/);

describe('A4: confirmação ao iniciar atendimento em outro paciente com consulta aberta', () => {
  afterEach(() => {
    limparAmbienteSnapshot();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('consulta aberto de A → iniciar B abre modal; "Voltar para A" retoma A sem chamar POST /atendimentos', async () => {
    const dtoA = consultaA();
    const srv = await montarApp({
      agendas: [agendaB()],
      view: 'agenda',
      rotas: rotasBase({ minhas: [resumoDto(dtoA)], dtoA }),
    });

    clicarBotao('Iniciar atendimento');
    await assentarMuito(3);

    const dialog = screen.getByRole('dialog', { name: /Consulta em andamento/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.parentElement?.style.zIndex).toBe('235');
    expect(dialog).toHaveTextContent(PACIENTE_A.nomeCompleto);
    expect(dialog).toHaveTextContent(PACIENTE_B.nomeCompleto);
    expect(abrirDe(srv)).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: `Voltar para ${PACIENTE_A.nomeCompleto}` }));
    await assentarMuito(6);

    expect(screen.queryByRole('dialog', { name: /Consulta em andamento/i })).toBeNull();
    expect(abrirDe(srv)).toHaveLength(0);
    expect(emConsulta()).toBe(true);
    expect(srv.leituras.some((l) => l.path === `/api/v1/atendimentos/${ATENDIMENTO_A_ID}`)).toBe(true);
  }, TIMEOUT);

  it('consulta aberto de A → iniciar B → "Iniciar também para B" chama POST /atendimentos para B', async () => {
    const dtoA = consultaA();
    const srv = await montarApp({
      agendas: [agendaB()],
      view: 'agenda',
      rotas: rotasBase({ minhas: [resumoDto(dtoA)], dtoA }),
    });

    clicarBotao('Iniciar atendimento');
    await assentarMuito(3);

    const dialog = screen.getByRole('dialog', { name: /Consulta em andamento/i });
    expect(abrirDe(srv)).toHaveLength(0);

    fireEvent.click(
      within(dialog).getByRole('button', { name: `Iniciar também para ${PACIENTE_B.nomeCompleto}` }),
    );
    await assentarMuito(6);

    expect(screen.queryByRole('dialog', { name: /Consulta em andamento/i })).toBeNull();
    const aberturas = abrirDe(srv);
    expect(aberturas).toHaveLength(1);
    expect(aberturas[0].body.pacienteId).toBe(PACIENTE_B.id);
    expect(emConsulta()).toBe(true);
  }, TIMEOUT);

  it('consulta aberto de A → iniciar B → "Cancelar" fecha modal e não abre atendimento', async () => {
    const dtoA = consultaA();
    const srv = await montarApp({
      agendas: [agendaB()],
      view: 'agenda',
      rotas: rotasBase({ minhas: [resumoDto(dtoA)], dtoA }),
    });

    clicarBotao('Iniciar atendimento');
    await assentarMuito(3);

    const dialog = screen.getByRole('dialog', { name: /Consulta em andamento/i });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await assentarMuito(3);

    expect(screen.queryByRole('dialog', { name: /Consulta em andamento/i })).toBeNull();
    expect(abrirDe(srv)).toHaveLength(0);
    expect(emConsulta()).toBe(false);
  }, TIMEOUT);

  it('múltiplas consultas abertas: exibe a mais recente (A) e indica (+ 1 outra)', async () => {
    const dtoA = consultaA({ iniciadoEm: '2026-10-06T12:50:00Z' });
    const dtoC = consultaC();
    await montarApp({
      agendas: [agendaB()],
      view: 'agenda',
      rotas: rotasBase({ minhas: [resumoDto(dtoC), resumoDto(dtoA)], dtoA }),
    });

    clicarBotao('Iniciar atendimento');
    await assentarMuito(3);

    const dialog = screen.getByRole('dialog', { name: /Consulta em andamento/i });
    expect(dialog).toHaveTextContent(PACIENTE_A.nomeCompleto);
    expect(dialog).toHaveTextContent('(+ 1 outra)');
    expect(within(dialog).getByRole('button', { name: `Voltar para ${PACIENTE_A.nomeCompleto}` })).toBeInTheDocument();
  }, TIMEOUT);

  it('consulta abandonado de A NÃO abre o modal de confirmação ao iniciar atendimento de B', async () => {
    const abandonadaA = consultaA({ status: 'abandonado' });
    const srv = await montarApp({
      agendas: [agendaB()],
      view: 'agenda',
      rotas: rotasBase({ minhas: [resumoDto(abandonadaA)], dtoA: abandonadaA }),
    });

    clicarBotao('Iniciar atendimento');
    await assentarMuito(6);

    expect(screen.queryByRole('dialog', { name: /Consulta em andamento/i })).toBeNull();
    const aberturas = abrirDe(srv);
    expect(aberturas).toHaveLength(1);
    expect(aberturas[0].body.pacienteId).toBe(PACIENTE_B.id);
    expect(emConsulta()).toBe(true);
  }, TIMEOUT);
});
