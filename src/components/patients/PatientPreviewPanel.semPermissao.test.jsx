import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const papel = vi.hoisted(() => ({ atual: {} }));
const alertas = vi.hoisted(() => ({ hook: vi.fn() }));
const planos = vi.hoisted(() => ({ hook: vi.fn(), resposta: {} }));
vi.mock('../../hooks/usePapel.js', () => ({ usePapel: () => papel.atual }));
vi.mock('../../hooks/useAlertasClinicos.js', () => ({
  useAlertasClinicos: (id) => {
    alertas.hook(id);
    return { alertasPerfil: [], alertasAnamnese: [], resumo: null, isLoading: false };
  },
}));
vi.mock('../planos/usePlanosPaciente.js', () => ({
  usePlanosPaciente: (opts) => {
    planos.hook(opts);
    return planos.resposta;
  },
}));
vi.mock('../../hooks/usePatientProfilePhotoSrc.js', () => ({
  usePatientProfilePhotoSrc: () => ({ src: null, loading: false }),
}));

import { PatientPreviewPanel } from './PatientsListView.jsx';

const abrir = (extra = {}) =>
  render(
    <PatientPreviewPanel
      selectedPatient={{ id: 'p1', nome: 'Ana Souza', cpf: '', ...extra }}
      detailTitleId="t"
      closeDetail={() => {}}
      getPatientInitials={() => 'A'}
      irPara={() => {}}
      onStartAttendance={() => {}}
      entradasHoje={[]}
      previewProcedures={[]}
    />,
  );

beforeEach(() => {
  vi.clearAllMocks();
  papel.atual = {};
  planos.resposta = { planos: [], loading: false, error: '', refresh: vi.fn() };
});
afterEach(cleanup);

describe('painel do paciente conforme a permissão', () => {
  it('sem permissão não busca nem afirma que não há plano ou anamnese', () => {
    abrir();
    expect(alertas.hook).toHaveBeenLastCalledWith(null);
    expect(planos.hook.mock.lastCall[0].enabled).toBe(false);
    expect(screen.queryByText('Sem plano ativo')).toBeNull();
    expect(screen.queryByText('Nenhuma anamnese preenchida ainda')).toBeNull();
  });

  it('sem permissão ainda mostra a alergia que está no cadastro', () => {
    abrir({ alergias: 'Dipirona' });
    expect(screen.getByText('1 alerta crítico')).toBeTruthy();
  });

  it('com permissão busca os dois e diz que não há plano', () => {
    papel.atual = { canSeeRespostasAnamnese: true, canSeeAtendimentoPlanejamento: true };
    abrir();
    expect(alertas.hook).toHaveBeenLastCalledWith('p1');
    expect(planos.hook.mock.lastCall[0].enabled).toBe(true);
    expect(screen.getByText('Sem plano ativo')).toBeTruthy();
  });

  it('falha ao buscar o plano avisa e deixa tentar de novo', () => {
    papel.atual = { canRealizarAtendimento: true };
    planos.resposta = { ...planos.resposta, error: 'caiu' };
    abrir();
    expect(screen.queryByText('Sem plano ativo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(planos.resposta.refresh).toHaveBeenCalledTimes(1);
  });
});
