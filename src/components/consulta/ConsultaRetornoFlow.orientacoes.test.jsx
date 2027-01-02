import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConsultaRetornoFlow } from './ConsultaRetornoFlow.jsx';
import { useMapaAplicacaoState } from '../hooks/useMapaAplicacaoState.js';

const CAT_BIOPSIA = '11111111-1111-4111-8111-111111111111';
const CAT_TOXINA = '22222222-2222-4222-8222-222222222222';
const PF_ORIGEM_ID = '33333333-3333-4333-8333-333333333333';
const PACIENTE_ID = '44444444-4444-4444-8444-444444444444';

const mocks = vi.hoisted(() => ({
  byPaciente: vi.fn(),
  getMapaPorProcedimento: vi.fn(),
  listarFotosPorProcedimento: vi.fn(),
  criarEnvio: vi.fn(),
}));

vi.mock('../../services/api.js', () => ({
  procedimentosApi: {
    byPaciente: mocks.byPaciente,
  },
  mapaAplicacaoApi: {
    getByProcedimento: mocks.getMapaPorProcedimento,
  },
  fotosProcedimentoApi: {
    listarPorProcedimento: mocks.listarFotosPorProcedimento,
  },
  mapasApi: {
    buscarPorProcedimento: vi.fn().mockResolvedValue(null),
  },
  orientacoesEnvioApi: {
    criar: mocks.criarEnvio,
  },
  pacientesGaleriaApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../../contexts/OrgContext', async (importOriginal) => {
  const { orgComTodasPermissoes } = await import('../../test/snapshotConsulta.jsx');
  const { PERMISSOES } = await import('../../constants/permissoes.js');
  return orgComTodasPermissoes(await importOriginal(), Object.values(PERMISSOES));
});

const noop = () => {};

function RetornoHarness(props) {
  const mapaRetornoState = useMapaAplicacaoState();
  return (
    <ConsultaRetornoFlow
      pacienteId={PACIENTE_ID}
      procedimentoFeitoOrigemId={PF_ORIGEM_ID}
      catalogoId={null}
      nomeProcedimento="Biópsia de Pele"
      pacienteNome="Paciente Teste QA"
      pacienteCpf="84129375032"
      onOrigemResolved={noop}
      mapaRetornoState={mapaRetornoState}
      setHouveRetoque={noop}
      houveRetoque={false}
      evaluationCapturedPhotos={[]}
      evaluationPhotoMax={100}
      onEvaluationUploadFiles={noop}
      onEvaluationRemovePhoto={noop}
      procedureCapturedPhotos={[]}
      onProcedureUploadFiles={noop}
      onProcedureRemovePhoto={noop}
      onProcedureOpenCamera={noop}
      onConcluirRetorno={noop}
      {...props}
    />
  );
}

describe('ConsultaRetornoFlow — Orientações Pós com protocolo da clínica', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMapaPorProcedimento.mockResolvedValue(null);
    mocks.listarFotosPorProcedimento.mockResolvedValue([]);
    mocks.byPaciente.mockResolvedValue([
      {
        id: PF_ORIGEM_ID,
        catalogoProcedimentoSaudeId: CAT_BIOPSIA,
        nomeProcedimento: 'Biópsia de Pele',
      },
    ]);
  });

  it('carrega os tópicos do protocolo oficial via parentMeta quando catalogoId prop é null', async () => {
    const user = userEvent.setup();
    render(
      <RetornoHarness
        protocolosPorCatalogo={{
          [CAT_BIOPSIA]: [
            'Manter curativo limpo e seco nas primeiras 24 horas.',
            'Evitar exposição solar direta e usar protetor FPS 50+.',
          ],
        }}
      />,
    );

    await waitFor(() => {
      expect(mocks.byPaciente).toHaveBeenCalledWith(PACIENTE_ID);
    });

    await user.click(screen.getByRole('button', { name: /Orientações Pós/i }));

    expect(
      await screen.findByText('Manter curativo limpo e seco nas primeiras 24 horas.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Evitar exposição solar direta e usar protetor FPS 50+.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Sem protocolo padrão cadastrado/i)).not.toBeInTheDocument();
  });

  it('o cartão do original cita todos os procedimentos do retorno', async () => {
    render(
      <RetornoHarness
        procedimentosSessao={[
          { id: 'a', catalogoProcedimentoSaudeId: CAT_BIOPSIA, nomeProcedimento: 'Biópsia de Pele', procedimentoFeitoOrigemId: PF_ORIGEM_ID },
          { id: 'b', catalogoProcedimentoSaudeId: CAT_TOXINA, nomeProcedimento: 'Toxina Botulínica', procedimentoFeitoOrigemId: '55555555-5555-4555-8555-555555555555' },
          { id: 'c', catalogoProcedimentoSaudeId: CAT_TOXINA, nomeProcedimento: 'Peeling novo de hoje' },
        ]}
      />,
    );
    expect(await screen.findByText('Biópsia de Pele + Toxina Botulínica')).toBeInTheDocument();
  });

  it('carrega blocos separados para cada procedimento de procedimentosSessao', async () => {
    const user = userEvent.setup();
    render(
      <RetornoHarness
        procedimentosSessao={[
          {
            id: 'item-1',
            catalogoProcedimentoSaudeId: CAT_BIOPSIA,
            nomeProcedimento: 'Biópsia de Pele',
          },
          {
            id: 'item-2',
            catalogoProcedimentoSaudeId: CAT_TOXINA,
            nomeProcedimento: 'Toxina Botulínica',
          },
        ]}
        protocolosPorCatalogo={{
          [CAT_BIOPSIA]: ['Manter curativo limpo e seco.'],
          [CAT_TOXINA]: ['Não deitar nas primeiras 4 horas.'],
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Orientações Pós/i }));

    expect(await screen.findByText('Manter curativo limpo e seco.')).toBeInTheDocument();
    expect(screen.getByText('Não deitar nas primeiras 4 horas.')).toBeInTheDocument();
  });
});
