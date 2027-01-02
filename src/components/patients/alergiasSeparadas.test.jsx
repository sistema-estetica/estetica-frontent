import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

const resumoApi = vi.hoisted(() => vi.fn());
vi.mock('../../services/api', async (original) => ({
  ...(await original()),
  perfilClinicoApi: { resumo: resumoApi },
  anamneseApi: {},
  procedimentosApi: {},
}));
vi.mock('../../hooks/usePapel', () => ({ usePapel: () => ({ canSeeRespostasAnamnese: true }) }));
vi.mock('../planos/usePlanosPaciente.js', () => ({
  usePlanosPaciente: () => ({ planos: [], loading: false }),
}));
vi.mock('../../hooks/usePatientProfilePhotoSrc.js', () => ({
  usePatientProfilePhotoSrc: () => ({ src: null, loading: false }),
}));
vi.mock('../hooks/useFusoClinica', () => ({
  useFusoClinica: () => ({ fuso: 'America/Sao_Paulo', pronto: true, recarregarFuso: () => {} }),
}));

const { PatientPreviewPanel } = await import('./PatientsListView.jsx');
const { AlertasClinicosPanel } = await import('./AlertasClinicosPanel.jsx');
const { mapResumoToLegacy, clearResumoClinicoCache } = await import('../../hooks/useAlertasClinicos.js');

const resumo = {
  temVigente: true,
  alergiasAlimentares: [
    { id: '1', nome: 'Ovo', tipoCodigo: 'ALIMENTAR' },
    { id: '2', nome: 'Látex', tipoCodigo: 'LATEX' },
  ],
  alergiasPrincipioAtivo: [
    { id: '3', nome: 'Dipirona', criticidade: 'BAIXA', reacoes: [{ id: 'r', nome: 'Coceira', criticidade: 'BAIXA' }] },
  ],
};

describe('alergia não alimentar fora do rótulo "Alergia alimentar"', () => {
  beforeEach(() => {
    clearResumoClinicoCache();
    resumoApi.mockResolvedValue(resumo);
  });

  it('faixa da consulta: contador próprio, só quando existe', () => {
    const { rerender } = render(<AlertasClinicosPanel variant="hub" resumo={resumo} />);
    expect(screen.getByRole('button', { name: /1 Alergia alimentar/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /1 Alergia ambiental e outras/ }));
    expect(screen.getByText('Látex')).toBeInTheDocument();
    expect(screen.queryByText('Ovo')).not.toBeInTheDocument();

    rerender(<AlertasClinicosPanel variant="hub" resumo={{ ...resumo, alergiasAlimentares: [] }} />);
    expect(screen.queryByRole('button', { name: /Alergia ambiental e outras/ })).not.toBeInTheDocument();
  });

  it('cartão do perfil: fica em "Alergias · não usar", com a reação do princípio ativo', () => {
    const { alertasPerfil, alertasAnamnese } = mapResumoToLegacy(resumo);
    render(
      <AlertasClinicosPanel
        variant="sidebar"
        temAnamneseVigente
        alertasPerfil={alertasPerfil}
        alertasAnamnese={alertasAnamnese}
      />,
    );
    expect(screen.getByText('Alergias · não usar')).toBeInTheDocument();
    expect(screen.queryByText('Saúde e medicamentos')).not.toBeInTheDocument();
    const cartao = screen.getByText('Alergia ambiental e outras').parentElement.parentElement;
    expect(within(cartao).getByText('Látex')).toBeInTheDocument();
    expect(screen.getByText('Dipirona — Coceira (BAIXA)')).toBeInTheDocument();
  });

  it('gaveta da lista de pacientes: a alergia não alimentar continua contando como crítica', async () => {
    render(<PatientPreviewPanel selectedPatient={{ id: 'p1', nome: 'Maria' }} />);
    fireEvent.click(await screen.findByRole('button', { name: /3 alertas críticos/ }));
    expect(screen.getByText('Látex')).toBeInTheDocument();
    expect(screen.getByText('Dipirona — Coceira (BAIXA)')).toBeInTheDocument();
  });
});
