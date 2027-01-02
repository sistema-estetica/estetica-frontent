import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { PatientPreviewPanel } from './PatientsListView.jsx';

const alertas = vi.hoisted(() => ({ atual: null }));

vi.mock('../../hooks/usePapel', () => ({
  usePapel: () => ({
    isNivel1: false,
    canSeeProntuario: false,
    canSeeRespostasAnamnese: true,
    canStartAnamnese: false,
    canDeleteAgenda: false,
  }),
}));
vi.mock('../../hooks/useAlertasClinicos.js', () => ({
  useAlertasClinicos: () => alertas.atual,
}));
vi.mock('../planos/usePlanosPaciente.js', () => ({
  usePlanosPaciente: () => ({ planos: [], loading: false }),
}));
vi.mock('../../hooks/usePatientProfilePhotoSrc.js', () => ({
  usePatientProfilePhotoSrc: () => ({ src: null, loading: false }),
}));
vi.mock('../../services/api', () => ({ anamneseApi: {}, procedimentosApi: {} }));
vi.mock('../hooks/useFusoClinica', () => ({
  useFusoClinica: () => ({ fuso: 'America/Sao_Paulo', pronto: true, recarregarFuso: () => {} }),
}));

const VAZIO = { alertasPerfil: [], alertasAnamnese: [], resumo: null, isLoading: false };

function renderPanel() {
  return render(
    <PatientPreviewPanel
      selectedPatient={{ id: 'p1', nome: 'Maria Teste', cpf: '00000000000' }}
      detailTitleId="detail-title"
      closeDetail={vi.fn()}
      getPatientInitials={() => 'MT'}
      irPara={vi.fn()}
    />,
  );
}

// card "Erro ao carregar mostra o paciente como sem alergia"
describe('gaveta da lista de pacientes · alertas clínicos com falha na carga', () => {
  beforeEach(() => {
    alertas.atual = { ...VAZIO };
  });

  it('falha na carga avisa e não afirma que não há anamnese nem alergia', async () => {
    const recarregar = vi.fn();
    alertas.atual = { ...VAZIO, erro: true, recarregar };
    renderPanel();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Não foi possível verificar os alertas clínicos/,
    );
    expect(screen.queryByText('Nenhuma anamnese preenchida ainda')).toBeNull();
    expect(screen.queryByText('Sem restrições ou alergias anotadas')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('sem falha e sem anamnese continua dizendo que não há anamnese', () => {
    renderPanel();
    expect(screen.getByText('Nenhuma anamnese preenchida ainda')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('gaveta da lista · falha na carga com alergia no cadastro do paciente', () => {
  it('avisa a falha e continua mostrando a alergia do cadastro', () => {
    alertas.atual = { ...VAZIO, erro: true, recarregar: vi.fn() };
    render(
      <PatientPreviewPanel
        selectedPatient={{ id: 'p1', nome: 'Maria Teste', cpf: '00000000000', alergias: 'Dipirona' }}
        detailTitleId="detail-title"
        closeDetail={vi.fn()}
        getPatientInitials={() => 'MT'}
        irPara={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Não foi possível verificar os alertas clínicos/,
    );
    expect(screen.getByText('1 alerta crítico')).toBeInTheDocument();
  });
});
