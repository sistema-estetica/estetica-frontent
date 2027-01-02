import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

const papel = vi.hoisted(() => ({ atual: {} }));
const notas = vi.hoisted(() => ({ remove: vi.fn(), list: vi.fn() }));
const form = vi.hoisted(() => ({ ultimo: null }));
vi.mock('../../hooks/usePapel', () => ({ usePapel: () => papel.atual }));
vi.mock('../../hooks/usePapel.js', () => ({ usePapel: () => papel.atual }));
vi.mock('../../hooks/useAlertasClinicos', () => ({
  useAlertasClinicos: () => ({ alertasPerfil: [], alertasAnamnese: [], resumo: null, isLoading: false }),
}));
vi.mock('../../hooks/useAlertasClinicos.js', () => ({
  useAlertasClinicos: () => ({ alertasPerfil: [], alertasAnamnese: [], resumo: null, isLoading: false }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));
vi.mock('../../contexts/OrgContext', () => ({ useOrg: () => ({ orgId: 'org-1' }) }));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ fuso: 'America/Sao_Paulo', hojeIso: '2026-11-07', agoraMs: 0 }),
}));
vi.mock('../../hooks/usePatientProfilePhotoSrc.js', () => ({ usePatientProfilePhotoSrc: () => ({ src: null, loading: false }) }));
vi.mock('./PatientForm.jsx', () => ({
  PatientForm: (props) => {
    form.ultimo = props;
    return <p>formulario de edicao</p>;
  },
}));
vi.mock('../../services/api', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, notasApi: { ...real.notasApi, remove: notas.remove, list: notas.list } };
});

import { PatientProfileView } from './PatientProfileView.jsx';
import { useRotaAtual } from '../../rotas/useRotaAtual.js';
import { caminhos } from '../../rotas/caminhos.js';

const PACIENTE = { id: 'p1', nome: 'Ana Souza', cpf: '' };
const NOTA = { id: 'n1', conteudo: 'Prefere horário da manhã', autorNome: 'Dra. Lia', criadoEm: '2026-11-01T12:00:00Z' };

function Perfil() {
  const rota = useRotaAtual();
  const navigate = useNavigate();
  return (
    <PatientProfileView
      selectedPatient={PACIENTE}
      patientDetailTab={rota.patientDetailTab ?? 'planos'}
      rota={rota}
      irPara={navigate}
      voltarParaLista={() => navigate(caminhos.pacientes())}
      getPatientInitials={() => 'AS'}
      roleUserId="11111111-1111-1111-1111-111111111111"
    />
  );
}

function abrePerfil() {
  const roteador = createMemoryRouter([{ path: '/pacientes/:pacienteId/*', element: <Perfil /> }], {
    initialEntries: ['/pacientes/p1'],
  });
  render(<RouterProvider router={roteador} flushSync={flushSync} />);
}

beforeEach(() => {
  papel.atual = { canCreateNotaPaciente: true, canSeeProntuario: true, canSeeOrcamentos: true, canSeeDocumentos: true, canEditPacientes: true };
  form.ultimo = null;
  notas.remove.mockReset().mockResolvedValue(undefined);
  notas.list.mockReset().mockResolvedValue([NOTA]);
});
afterEach(cleanup);

describe('nota do perfil: a lixeira pergunta antes de excluir', () => {
  it('"Voltar" mantém a nota; "Excluir" apaga uma vez só', async () => {
    abrePerfil();
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir nota' }));
    expect(screen.getByRole('heading', { name: 'Excluir esta nota?' })).toBeVisible();
    expect(notas.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(notas.remove).not.toHaveBeenCalled();
    expect(screen.getByText('Prefere horário da manhã')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir nota' }));
    const excluir = screen.getByRole('button', { name: 'Excluir' });
    fireEvent.click(excluir);
    fireEvent.click(excluir);
    await waitFor(() => expect(notas.remove).toHaveBeenCalledTimes(1));
    expect(notas.remove).toHaveBeenCalledWith('n1');
  });
});

describe('edição do cadastro no perfil: não fecha sem querer', () => {
  const abreEdicao = async () => {
    abrePerfil();
    fireEvent.click(await screen.findByRole('button', { name: /^Cadastro$/ }));
    expect(screen.getByText('formulario de edicao')).toBeInTheDocument();
  };
  const fundo = () => document.querySelector('[role="presentation"] > [aria-hidden="true"]');

  it('toque no fundo não fecha; sem mudança o X fecha direto', async () => {
    await abreEdicao();
    fireEvent.click(fundo());
    expect(screen.getByText('formulario de edicao')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar cadastro' }));
    expect(screen.queryByText('formulario de edicao')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sair sem salvar' })).toBeNull();
  });

  it('com campo mudado: X e Cancelar perguntam; continuar mantém; sair fecha', async () => {
    await abreEdicao();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    act(() => form.ultimo.onNomeChange('Ana Souza Lima'));
    fireEvent.click(fundo());
    fireEvent.click(screen.getByRole('button', { name: 'Fechar cadastro' }));
    expect(screen.getByRole('heading', { name: 'Sair sem salvar?' })).toBeVisible();
    // a pergunta abre acima da janela de edição (z-245)
    expect(Number(screen.getByRole('heading', { name: 'Sair sem salvar?' }).closest('.fixed').style.zIndex)).toBeGreaterThan(245);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(form.ultimo.nome).toBe('Ana Souza Lima');

    act(() => form.ultimo.onCancel());
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    expect(screen.queryByText('formulario de edicao')).toBeNull();
  });

  it('mudar e desfazer não conta como alteração', async () => {
    await abreEdicao();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    act(() => form.ultimo.onNomeChange('Outra'));
    act(() => form.ultimo.onNomeChange('Ana Souza'));
    act(() => form.ultimo.onTelefoneBlur());
    act(() => form.ultimo.onCancel());
    expect(screen.queryByText('formulario de edicao')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sair sem salvar' })).toBeNull();
  });
});
