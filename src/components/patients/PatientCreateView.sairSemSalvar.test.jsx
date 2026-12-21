import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

const formProps = vi.hoisted(() => ({ ultimo: null }));

vi.mock('./PatientForm.jsx', () => ({
  PatientForm: (props) => {
    formProps.ultimo = props;
    return <p>formulario</p>;
  },
}));
vi.mock('../../hooks/usePapel', () => ({ usePapel: () => ({ isNivel1: false }) }));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ fuso: 'America/Sao_Paulo', hojeIso: '2026-11-27' }),
}));
vi.mock('../../contexts/useToast.js', () => ({
  useToast: () => ({ error: () => {}, success: () => {} }),
}));
vi.mock('../../services/api', () => ({
  pacientesApi: { create: vi.fn() },
  getPacienteCreateErrorFeedback: () => ({ banner: 'erro' }),
}));

import { PatientCreateView } from './PatientCreateView.jsx';

beforeEach(() => {
  formProps.ultimo = null;
  document.body.style.overflow = '';
});
afterEach(cleanup);

const digitaNome = () => act(() => formProps.ultimo.onNomeChange('Maria'));
const pergunta = () => screen.queryByRole('heading', { name: 'Sair sem salvar?' });

describe('cadastro do paciente (janela): não fecha sem querer', () => {
  it('toque no fundo não fecha, com ou sem nada digitado', () => {
    const fechar = vi.fn();
    render(<PatientCreateView variant="modal" onClose={fechar} />);
    // só o X tem nome "Fechar": o fundo deixou de ser botão
    expect(screen.getAllByRole('button', { name: 'Fechar' })).toHaveLength(1);
    const fundo = document.querySelector('[role="presentation"] > [aria-hidden="true"]');
    expect(fundo).not.toBeNull();
    fireEvent.click(fundo);
    digitaNome();
    fireEvent.click(fundo);
    expect(fechar).not.toHaveBeenCalled();
    expect(pergunta()).toBeNull();
  });

  it('vazio: X, Cancelar e Esc fecham direto, sem pergunta', () => {
    const fechar = vi.fn();
    render(<PatientCreateView variant="modal" onClose={fechar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    act(() => formProps.ultimo.onCancel());
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(fechar).toHaveBeenCalledTimes(3);
    expect(pergunta()).toBeNull();
  });

  it('com algo digitado: X pergunta; "Continuar editando" mantém; "Sair sem salvar" fecha', () => {
    const fechar = vi.fn();
    render(<PatientCreateView variant="modal" zIndex={240} onClose={fechar} />);
    digitaNome();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(pergunta()).toBeVisible();
    expect(fechar).not.toHaveBeenCalled();
    // a pergunta abre por cima da janela do cadastro
    expect(pergunta().closest('.fixed').style.zIndex).toBe('250');

    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(fechar).not.toHaveBeenCalled();
    expect(screen.getByText('formulario')).toBeInTheDocument();

    act(() => formProps.ultimo.onCancel());
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    expect(fechar).toHaveBeenCalledTimes(1);
  });

  it('com algo digitado: Esc pergunta e o segundo Esc só fecha a pergunta', () => {
    const fechar = vi.fn();
    render(<PatientCreateView variant="modal" onClose={fechar} />);
    digitaNome();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Sair sem salvar' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(fechar).not.toHaveBeenCalled();
    expect(screen.getByText('formulario')).toBeInTheDocument();
  });

  it('sair sem salvar devolve a rolagem da página', () => {
    function Hospedeiro() {
      const [aberto, setAberto] = useState(true);
      return aberto ? <PatientCreateView variant="modal" onClose={() => setAberto(false)} /> : <p>lista</p>;
    }
    render(<Hospedeiro />);
    expect(document.body.style.overflow).toBe('hidden');
    digitaNome();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    expect(screen.getByText('lista')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('cadastro do paciente (página)', () => {
  it('Voltar com algo digitado pergunta antes de sair', () => {
    const voltar = vi.fn();
    render(<PatientCreateView rota={{}} voltarParaLista={voltar} />);
    digitaNome();
    fireEvent.click(screen.getByRole('button', { name: /Voltar para Pacientes/ }));
    expect(voltar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    expect(voltar).toHaveBeenCalledTimes(1);
  });
});
