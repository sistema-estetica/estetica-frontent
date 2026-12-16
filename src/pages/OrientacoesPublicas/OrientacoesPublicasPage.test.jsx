import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrientacoesPublicasPage } from './OrientacoesPublicasPage';

const mocks = vi.hoisted(() => ({
  buscar: vi.fn(),
  validarCpf: vi.fn(),
  confirmar: vi.fn(),
  baixarOrientacoesPdf: vi.fn(),
}));

vi.mock('../../services/api', () => ({
  orientacoesPublicasApi: {
    buscar: mocks.buscar,
    validarCpf: mocks.validarCpf,
    confirmar: mocks.confirmar,
  },
}));

vi.mock('../../utils/pdf/orientacoesPdf', () => ({
  baixarOrientacoesPdf: mocks.baixarOrientacoesPdf,
}));

const CABECALHO_NEUTRO = {
  clinicaNome: 'Clínica Esteli Jardins',
  clinicaTelefone: '11999998888',
  pacienteNomeMascarado: 'M*** S***',
  dataAtendimento: '2026-12-15T14:30:00Z',
  status: 'PENDENTE',
  expirado: false,
  bloqueadoPorTentativas: false,
  fuso: 'America/Sao_Paulo',
};

const RESPOSTA_VALIDAR_CPF = {
  confirmToken: 'hmac-token-123',
  status: 'PENDENTE',
  pacienteNome: 'Maria Silva',
  visualizadoEm: '2026-12-15T15:00:00Z',
  snapshotHash: 'a'.repeat(64),
  fuso: 'America/Sao_Paulo',
  snapshot: {
    clinica: 'Clínica Esteli Jardins',
    clinicaTelefone: '11999998888',
    profissionalNome: 'Dra. Carla Mendes',
    profissionalRegistro: 'CRM-SP 123456',
    data: '2026-12-15T14:30:00Z',
    blocos: [
      {
        procedimentoNome: 'Toxina Botulínica',
        itens: ['Não deitar por 4 horas após a aplicação.', 'Evitar atividade física intensa hoje.'],
      },
      {
        procedimentoNome: 'Preenchimento Labial',
        itens: ['Aplicar compressa fria se houver inchaço.'],
      },
    ],
  },
};

describe('OrientacoesPublicasPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exibe cabeçalho neutro, inputMode="numeric", auto-máscara e zero dado clínico antes do CPF', async () => {
    mocks.buscar.mockResolvedValueOnce(CABECALHO_NEUTRO);
    const user = userEvent.setup();

    render(<OrientacoesPublicasPage token="tok-123" />);

    expect(await screen.findByText('Clínica Esteli Jardins')).toBeInTheDocument();
    expect(screen.getByText(/Paciente: M\*\*\* S\*\*\*/)).toBeInTheDocument();
    expect(screen.queryByText('Toxina Botulínica')).not.toBeInTheDocument();
    expect(screen.queryByText('Dra. Carla Mendes')).not.toBeInTheDocument();

    const inputCpf = screen.getByLabelText(/CPF/i);
    expect(inputCpf).toHaveAttribute('inputmode', 'numeric');

    const botao = screen.getByRole('button', { name: /Ver orientações/i });
    expect(botao).toBeDisabled();

    await user.type(inputCpf, '12345678901');
    expect(inputCpf).toHaveValue('123.456.789-01');
    expect(botao).toBeEnabled();
  });

  it('mantém CPF digitado e mostra tentativas restantes quando o CPF é inválido', async () => {
    mocks.buscar.mockResolvedValueOnce(CABECALHO_NEUTRO);
    mocks.validarCpf.mockRejectedValueOnce(
      Object.assign(new Error('CPF não confere com o cadastro.'), {
        status: 403,
        tentativasRestantes: 3,
      }),
    );
    const user = userEvent.setup();

    render(<OrientacoesPublicasPage token="tok-123" />);

    const inputCpf = await screen.findByLabelText(/CPF/i);
    await user.type(inputCpf, '11122233344');
    await user.click(screen.getByRole('button', { name: /Ver orientações/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('CPF não confere com o cadastro.');
    expect(screen.getByRole('alert')).toHaveTextContent('Restam 3 tentativas');
    expect(inputCpf).toHaveValue('111.222.333-44');
  });

  it('exibe tela de link expirado (410) orientando consultar PDF ou pedir novo link', async () => {
    mocks.buscar.mockRejectedValueOnce(
      Object.assign(new Error('Link expirado'), { status: 410, code: 'LINK_EXPIRADO' }),
    );

    render(<OrientacoesPublicasPage token="tok-expirado" />);

    expect(await screen.findByText('Este link expirou')).toBeInTheDocument();
    expect(screen.getByText(/30 dias/i)).toBeInTheDocument();
    expect(screen.getByText(/arquivo em PDF/i)).toBeInTheDocument();
  });

  it('exibe tela de link bloqueado (423) por tentativas excessivas', async () => {
    mocks.buscar.mockRejectedValueOnce(
      Object.assign(new Error('Bloqueado'), { status: 423, code: 'BLOQUEADO_TENTATIVAS' }),
    );

    render(<OrientacoesPublicasPage token="tok-bloqueado" />);

    expect(await screen.findByText('Acesso temporariamente bloqueado')).toBeInTheDocument();
    expect(screen.getByText(/tentativas incorretas/i)).toBeInTheDocument();
  });

  it('exibe tela de link substituído quando status é CANCELADO sem bloqueio por CPF', async () => {
    mocks.buscar.mockResolvedValueOnce({
      ...CABECALHO_NEUTRO,
      status: 'CANCELADO',
      bloqueadoPorTentativas: false,
    });

    render(<OrientacoesPublicasPage token="tok-substituido" />);

    expect(await screen.findByText('Este link foi substituído')).toBeInTheDocument();
    expect(screen.getByText(/versão mais recente/i)).toBeInTheDocument();
  });

  it('valida CPF, exibe blocos, baixa PDF, confirma recebimento e exibe selo eletrônico', async () => {
    mocks.buscar.mockResolvedValueOnce(CABECALHO_NEUTRO);
    mocks.validarCpf.mockResolvedValueOnce(RESPOSTA_VALIDAR_CPF);
    mocks.confirmar.mockResolvedValueOnce({
      status: 'CONCLUIDO',
      confirmadoEm: '2026-12-15T15:05:00Z',
      confirmadoIp: '187.44.10.22',
      snapshotHash: 'a'.repeat(64),
    });
    const user = userEvent.setup();

    render(<OrientacoesPublicasPage token="tok-ok" />);

    const inputCpf = await screen.findByLabelText(/CPF/i);
    await user.type(inputCpf, '12345678901');
    await user.click(screen.getByRole('button', { name: /Ver orientações/i }));

    expect(
      await screen.findByText(/Leia os cuidados abaixo e confirme o recebimento ao final da página/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Dra. Carla Mendes')).toBeInTheDocument();
    expect(screen.getByText('(CRM-SP 123456)')).toBeInTheDocument();
    expect(screen.getByText('Toxina Botulínica')).toBeInTheDocument();
    expect(screen.getByText('Preenchimento Labial')).toBeInTheDocument();
    expect(screen.getByText('Em caso de intercorrência')).toBeInTheDocument();
    expect(screen.getByText('(11) 99999-8888')).toBeInTheDocument();

    // Botão PDF funciona antes da confirmação
    await user.click(screen.getByRole('button', { name: /Baixar PDF/i }));
    expect(mocks.baixarOrientacoesPdf).toHaveBeenCalledTimes(1);

    // Botão Confirmar exige checkbox
    const btnConfirmar = screen.getByRole('button', { name: /Confirmar recebimento/i });
    expect(btnConfirmar).toBeDisabled();

    await user.click(screen.getByRole('checkbox'));
    expect(btnConfirmar).toBeEnabled();

    await user.click(btnConfirmar);

    await waitFor(() => {
      expect(mocks.confirmar).toHaveBeenCalledWith('tok-ok', {
        confirmToken: 'hmac-token-123',
        declaracaoAceita: true,
      });
    });

    // Selo eletrônico exibido, leitura e PDF mantidos
    expect(await screen.findByText('Recebimento confirmado eletronicamente')).toBeInTheDocument();
    expect(screen.getByText('187.44.10.22')).toBeInTheDocument();
    expect(screen.getByText('a'.repeat(64))).toBeInTheDocument();
    expect(screen.getByText('Toxina Botulínica')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Baixar PDF/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirmar recebimento/i })).not.toBeInTheDocument();
  });
});
