/** Cadastro: CPF inválido mostra o motivo no campo (submit e blur); editar limpa erro; campo vazio não acusa no blur. */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const toastError = vi.fn();

vi.mock('./PatientForm.jsx', () => ({
  PatientForm: ({
    cpf,
    errors,
    onSubmit,
    onNomeChange,
    onCpfChange,
    onCpfBlur,
    clearError,
    cpfErrorText,
    erroBanner,
  }) => (
    <div>
      <button type="button" onClick={() => onNomeChange('Maria')}>Preencher nome</button>
      <button type="button" onClick={() => onCpfChange('111.111.111-12')}>Preencher CPF</button>
      <button type="button" onClick={() => clearError?.('cpf')}>Limpar erro CPF</button>
      <input
        aria-label="CPF"
        value={cpf}
        aria-invalid={Boolean(errors?.cpf || cpfErrorText)}
        onChange={(e) => onCpfChange(e.target.value)}
        onBlur={onCpfBlur}
      />
      <button type="button" onClick={onSubmit}>Salvar paciente</button>
      <p data-testid="campo-cpf" role={cpfErrorText ? 'alert' : undefined}>{cpfErrorText}</p>
      <p data-testid="banner">{erroBanner}</p>
    </div>
  ),
}));
vi.mock('../../hooks/usePapel', () => ({ usePapel: () => ({ isNivel1: false }) }));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({ useAgoraDaClinica: () => ({ fuso: 'America/Sao_Paulo', hojeIso: '2026-11-07' }) }));
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => ({ error: toastError, success: () => {} }) }));
vi.mock('../../services/api', () => ({
  pacientesApi: { create: vi.fn() },
  getPacienteCreateErrorFeedback: () => ({ banner: 'erro' }),
}));
// Só o resto do formulário é simulado: o CPF passa pela validação real.
vi.mock('../../utils/patientFormValidation', async (orig) => {
  const real = await orig();
  return {
    ...real,
    validatePacienteFormBasics: ({ nome, cpf }) => ({
      ...(nome ? {} : { nome: true }),
      ...(cpf && !real.validateCpfField(cpf).ok ? { cpf: true } : {}),
    }),
  };
});

import { PatientCreateView } from './PatientCreateView.jsx';

describe('Cadastro de paciente, CPF', () => {
  beforeEach(() => {
    toastError.mockClear();
  });

  it('CPF inválido sendo o único erro mostra "CPF inválido" no campo e não a mensagem genérica', () => {
    render(<PatientCreateView rota={{ rotaId: 'pacienteNovo' }} voltarParaLista={() => {}} />);
    fireEvent.click(screen.getByText('Preencher nome'));
    fireEvent.click(screen.getByText('Preencher CPF'));
    fireEvent.click(screen.getByText('Salvar paciente'));

    expect(screen.getByTestId('campo-cpf')).toHaveTextContent('CPF inválido');
    expect(screen.getByTestId('banner')).toHaveTextContent('CPF inválido');
    expect(screen.getByTestId('banner')).not.toHaveTextContent('Preencha os campos obrigatórios');
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('CPF inválido'));
  });

  it('nome vazio mostra a mensagem genérica', () => {
    render(<PatientCreateView rota={{ rotaId: 'pacienteNovo' }} voltarParaLista={() => {}} />);
    fireEvent.click(screen.getByText('Salvar paciente'));

    expect(screen.getByTestId('banner')).toHaveTextContent('Preencha os campos obrigatórios.');
    expect(screen.getByTestId('campo-cpf')).toBeEmptyDOMElement();
    expect(toastError).toHaveBeenCalledWith('Preencha todos os campos obrigatórios antes de continuar.');
  });

  it('blur com 11111111111 acusa erro inline sem disparar toast.error duplicado', () => {
    render(<PatientCreateView rota={{ rotaId: 'pacienteNovo' }} voltarParaLista={() => {}} />);
    const cpfInput = screen.getByLabelText('CPF');

    fireEvent.change(cpfInput, { target: { value: '11111111111' } });
    fireEvent.blur(cpfInput);

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('CPF inválido. Verifique os dígitos verificadores.');
    expect(cpfInput).toHaveAttribute('aria-invalid', 'true');
    expect(toastError).not.toHaveBeenCalled();
  });

  it('blur com CPF incompleto (< 11 dígitos) acusa erro inline sem toast.error', () => {
    render(<PatientCreateView rota={{ rotaId: 'pacienteNovo' }} voltarParaLista={() => {}} />);
    const cpfInput = screen.getByLabelText('CPF');

    fireEvent.change(cpfInput, { target: { value: '123456' } });
    fireEvent.blur(cpfInput);

    expect(screen.getByRole('alert')).toHaveTextContent('O CPF deve conter 11 dígitos.');
    expect(cpfInput).toHaveAttribute('aria-invalid', 'true');
    expect(toastError).not.toHaveBeenCalled();
  });

  it('editar CPF ou chamar clearError("cpf") limpa cpfErrorText e erro', () => {
    render(<PatientCreateView rota={{ rotaId: 'pacienteNovo' }} voltarParaLista={() => {}} />);
    const cpfInput = screen.getByLabelText('CPF');

    fireEvent.change(cpfInput, { target: { value: '11111111111' } });
    fireEvent.blur(cpfInput);
    expect(screen.getByTestId('campo-cpf')).toHaveTextContent('CPF inválido');

    fireEvent.change(cpfInput, { target: { value: '529.982.247-25' } });
    expect(screen.getByTestId('campo-cpf')).toBeEmptyDOMElement();
    expect(cpfInput).toHaveAttribute('aria-invalid', 'false');

    fireEvent.change(cpfInput, { target: { value: '111.111.111-11' } });
    fireEvent.blur(cpfInput);
    expect(screen.getByTestId('campo-cpf')).toHaveTextContent('CPF inválido');

    fireEvent.click(screen.getByText('Limpar erro CPF'));
    expect(screen.getByTestId('campo-cpf')).toBeEmptyDOMElement();
    expect(cpfInput).toHaveAttribute('aria-invalid', 'false');
  });

  it('blur com campo vazio ou CPF válido não acusa erro', () => {
    render(<PatientCreateView rota={{ rotaId: 'pacienteNovo' }} voltarParaLista={() => {}} />);
    const cpfInput = screen.getByLabelText('CPF');

    fireEvent.blur(cpfInput);
    expect(screen.getByTestId('campo-cpf')).toBeEmptyDOMElement();
    expect(cpfInput).toHaveAttribute('aria-invalid', 'false');
    expect(toastError).not.toHaveBeenCalled();

    fireEvent.change(cpfInput, { target: { value: '529.982.247-25' } });
    fireEvent.blur(cpfInput);
    expect(screen.getByTestId('campo-cpf')).toBeEmptyDOMElement();
    expect(cpfInput).toHaveAttribute('aria-invalid', 'false');
    expect(toastError).not.toHaveBeenCalled();
  });
});
