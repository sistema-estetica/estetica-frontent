import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router';
import { flushSync } from 'react-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

const papel = vi.hoisted(() => ({ atual: {} }));
const api = vi.hoisted(() => ({
  get: vi.fn(), reativar: vi.fn(), inativar: vi.fn(), notasCriar: vi.fn(), notasListar: vi.fn(), procs: vi.fn(), galeria: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock('../../hooks/usePapel', () => ({ usePapel: () => papel.atual }));
vi.mock('../../hooks/usePapel.js', () => ({ usePapel: () => papel.atual }));
const semAlertas = vi.hoisted(() => ({ alertasPerfil: [], alertasAnamnese: [], resumo: null, isLoading: false }));
vi.mock('../../hooks/useAlertasClinicos', () => ({ useAlertasClinicos: () => semAlertas }));
vi.mock('../../hooks/useAlertasClinicos.js', () => ({ useAlertasClinicos: () => semAlertas }));
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => toast }));
vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => ({ orgId: 'org-1' }) }));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ fuso: 'America/Sao_Paulo', hojeIso: '2026-11-07', agoraMs: 0 }),
}));
vi.mock('../../hooks/usePatientProfilePhotoSrc.js', () => ({ usePatientProfilePhotoSrc: () => ({ src: null, loading: false }) }));
vi.mock('../../services/api', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    pacientesApi: { ...real.pacientesApi, get: api.get, reativar: api.reativar, inativar: api.inativar },
    notasApi: { ...real.notasApi, create: api.notasCriar, list: api.notasListar },
    procedimentosApi: { ...real.procedimentosApi, byPaciente: api.procs },
    termoAssinaturaApi: { ...real.termoAssinaturaApi, listarPorPaciente: vi.fn().mockResolvedValue([]) },
    pacientesGaleriaApi: { ...real.pacientesGaleriaApi, list: api.galeria },
    pacienteAlertasManuaisApi: { ...real.pacienteAlertasManuaisApi, list: vi.fn().mockResolvedValue([]) },
  };
});

import { PatientProfileView } from './PatientProfileView.jsx';
import { useRotaAtual } from '../../rotas/useRotaAtual.js';

const TUDO = {
  canEditPacientes: true, canInativarPacientes: true, canReativarPacientes: true, canCreateAgenda: true, canStartAnamnese: true,
  canSeeRespostasAnamnese: true, canCreateNotaPaciente: true, canSeeOrcamentos: true, canSeeDocumentos: true,
};
const ANA = { id: 'p1', nome: 'Ana Souza', cpf: '', notas: [] };
const merge = vi.fn();
const ponte = { trocar: null };

function Perfil({ inicial }) {
  const [paciente, setPaciente] = React.useState(inicial);
  React.useEffect(() => { ponte.trocar = setPaciente; }, []);
  const rota = useRotaAtual();
  return (
    <PatientProfileView
      selectedPatient={paciente}
      patientDetailTab={rota.patientDetailTab ?? 'planos'}
      rota={rota}
      irPara={useNavigate()}
      voltarParaLista={() => {}}
      getPatientInitials={() => 'AS'}
      onStartAttendance={() => {}}
      mergePatientById={merge}
      roleUserId="11111111-1111-1111-1111-111111111111"
    />
  );
}

async function abrir(paciente) {
  const roteador = createMemoryRouter([{ path: '/pacientes/:pacienteId/*', element: <Perfil inicial={paciente} /> }], {
    initialEntries: ['/pacientes/p1/avulsos'],
  });
  render(<RouterProvider router={roteador} flushSync={flushSync} />);
  await screen.findAllByText(paciente.nome);
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
}

beforeEach(() => {
  papel.atual = TUDO;
  Object.values(api).forEach((f) => f.mockReset().mockResolvedValue([]));
  api.get.mockResolvedValue(null);
  merge.mockReset();
  Object.values(toast).forEach((f) => f.mockReset());
});

const ESCRITA = ['Trocar foto do paciente', 'Responsável', 'Adicionar nota rápida', 'Novo alerta manual'];

describe('ficha de paciente inativo', () => {
  it('ativo mostra as ações e não mostra a faixa', async () => {
    papel.atual = { ...TUDO, canSeeProntuario: true };
    await abrir(ANA);
    for (const nome of ESCRITA) expect(screen.getByRole('button', { name: nome })).toBeInTheDocument();
    expect(screen.queryByText('Paciente inativo · só leitura')).toBeNull();
  });

  it('inativo só lê: sem escrever, iniciar, agendar nem editar o cadastro', async () => {
    await abrir({ ...ANA, status: 'inativo' });
    expect(screen.getByText('Paciente inativo · só leitura')).toBeInTheDocument();
    for (const nome of ESCRITA) expect(screen.queryByRole('button', { name: nome })).toBeNull();
    expect(screen.getByRole('button', { name: 'Iniciar atendimento' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Agendar' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastro' }));
    expect(await screen.findByText('Visualização dos dados cadastrais')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
  });

  it('Reativar pede a senha e devolve a ficha ao normal', async () => {
    await abrir({ ...ANA, status: 'inativo' });
    fireEvent.click(screen.getByRole('button', { name: 'Reativar' }));
    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(merge).toHaveBeenCalledWith('p1', { status: 'ativo' }));
    expect(api.reativar).toHaveBeenCalledWith('p1', { senha: 'segredo' });
  });

  it('sem permissão de reativar, a faixa aparece sem o botão', async () => {
    papel.atual = { ...TUDO, canReativarPacientes: false };
    await abrir({ ...ANA, status: 'inativo' });
    expect(screen.getByText('Paciente inativo · só leitura')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reativar' })).toBeNull();
  });
});

describe('inativar: o que é senha e o que não é', () => {
  async function tentarInativar(erro) {
    api.inativar.mockRejectedValue(erro);
    await abrir(ANA);
    fireEvent.click(screen.getAllByRole('button', { name: 'Inativar paciente' })[0]);
    fireEvent.change(screen.getByLabelText(/Sua senha/), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar inativação' }));
    await waitFor(() => expect(api.inativar).toHaveBeenCalled());
  }
  const erro = (status, detail) => Object.assign(new Error(detail), { status, body: { detail } });

  it('401 fica no campo da senha', async () => {
    await tentarInativar(erro(401, 'Credenciais inválidas'));
    expect(await screen.findByText('Credenciais inválidas')).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalledWith('Credenciais inválidas');
  });

  it.each([
    [403, 'Acesso negado'],
    [409, 'Este paciente está com uma consulta aberta. Encerre a consulta antes de inativar.'],
  ])('%i vira aviso, não "senha errada"', async (status, detalhe) => {
    await tentarInativar(erro(status, detalhe));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detalhe));
  });
});

describe('falha de carga não parece vazio', () => {
  it('avisa o que falhou e tenta de novo', async () => {
    api.notasListar.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 500 }));
    api.galeria.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 500 }));
    await abrir(ANA);
    expect(screen.getByText('Não foi possível carregar: notas, fotos.')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma nota registrada')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.queryByText(/Não foi possível carregar/)).toBeNull());
    expect(screen.getByText('Nenhuma nota registrada')).toBeInTheDocument();
  });

  it('sem permissão (403) não é falha', async () => {
    api.notasListar.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));
    await abrir(ANA);
    expect(screen.queryByText(/Não foi possível carregar/)).toBeNull();
  });
});

describe('troca de paciente no meio de uma gravação', () => {
  it('a nota salva em um paciente não aparece no outro', async () => {
    papel.atual = { ...TUDO, canSeeProntuario: true };
    let soltar;
    api.notasListar.mockImplementation((id) => Promise.resolve(id === 'p1' ? [{ id: 'n1', conteudo: 'nota da Ana' }] : []));
    api.notasCriar.mockReturnValue(new Promise((r) => { soltar = r; }));
    await abrir(ANA);
    fireEvent.change(screen.getByPlaceholderText('Escreva uma nota rápida...'), { target: { value: 'oi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar nota rápida' }));
    await act(async () => { ponte.trocar({ id: 'p2', nome: 'Bia Lima', cpf: '', notas: [] }); });
    expect(screen.getByPlaceholderText('Escreva uma nota rápida...')).toHaveValue('');
    await act(async () => { soltar({}); await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByText('nota da Ana')).toBeNull();
  });
});
