import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { limparAmbienteSnapshot, prepararAmbienteSnapshot, assentar } from '../../test/snapshotConsulta.jsx';
import { termosApi, termoAssinaturaApi, organizacaoApi, perfilApi } from '../../services/api.js';
import { Step3Termos } from './Step4LGPD.jsx';

vi.mock('../../services/api.js', async (importOriginal) => {
  const { apiVazia } = await import('../../test/snapshotConsulta.jsx');
  return apiVazia(await importOriginal());
});
vi.mock('../../contexts/OrgContext', async (importOriginal) => {
  const { orgComTodasPermissoes } = await import('../../test/snapshotConsulta.jsx');
  const { PERMISSOES } = await import('../../constants/permissoes.js');
  return orgComTodasPermissoes(await importOriginal(), Object.values(PERMISSOES));
});

const noop = () => {};
const termo = {
  id: 't1',
  titulo: 'Termo de Toxina',
  conteudo: 'Declaro que fui informada.',
  ativo: true,
  autoAssinarProfissional: true,
};
const assinado = {
  termoId: 't9',
  termoTitulo: 'Termo de Peeling',
  backendAssinaturaId: 'a9',
  resultadoCompleto: { id: 'a9', statusCodigo: 'ASSINADO' },
};

function Tela({ somenteLeitura, paciente = '', ...extra }) {
  const [pendentes, setPendentes] = useState(['t1']);
  const [prof, setProf] = useState(paciente ? 'data:image/png;base64,PROF' : '');
  return (
    <Step3Termos
      somenteLeitura={somenteLeitura}
      setTermoLido={noop}
      termoAssinaturaDataUrl={paciente}
      setTermoAssinaturaDataUrl={noop}
      setTermoAssinado={noop}
      profissionalAssinaturaDataUrl={prof}
      setProfissionalAssinaturaDataUrl={paciente ? noop : setProf}
      termosAssinados={[assinado]}
      termosPendentesIds={pendentes}
      setTermosPendentesIds={setPendentes}
      onTermoChange={noop}
      onConcluir={noop}
      pacienteId="pac-1"
      exigirFilaVinculo={false}
      atendimentoId="at-1"
      {...extra}
    />
  );
}

describe('Step3Termos para quem só pode ver termos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prepararAmbienteSnapshot();
    termosApi.list.mockResolvedValue([termo]);
    termosApi.resolver.mockResolvedValue(null);
    organizacaoApi.getMinhas.mockResolvedValue([]);
    termoAssinaturaApi.listarPorPaciente.mockResolvedValue([]);
    perfilApi.buscarAssinatura.mockResolvedValue({ assinaturaPadrao: 'data:image/png;base64,PADRAO' });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    limparAmbienteSnapshot();
  });

  it('lê o termo e o PDF do assinado, sem nenhum botão de escolher, assinar ou recusar', async () => {
    const gravarEstadoTermos = vi.fn();
    const setTermoLido = vi.fn();
    render(<Tela somenteLeitura {...{ gravarEstadoTermos, setTermoLido }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ler termo' }));
    await assentar();

    expect(screen.getByText(/Declaro que fui informada/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver PDF' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('não coletar assinaturas');
    expect(screen.queryByRole('button', { name: /assinar|assinatura|recusar|selecion/i })).toBeNull();
    expect(screen.queryByText(/Assinatura do (Profissional|Paciente)/)).toBeNull();
    // Ler não conta como "lido" do paciente nem aplica a assinatura automática do profissional.
    expect(setTermoLido).not.toHaveBeenCalled();
    expect(gravarEstadoTermos).not.toHaveBeenCalled();
    expect(perfilApi.buscarAssinatura).not.toHaveBeenCalled();
  });

  it('sai direto, sem perguntar se quer sair sem assinar', async () => {
    const onConcluir = vi.fn();
    render(<Tela somenteLeitura onConcluir={onConcluir} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
    expect(onConcluir).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Sair sem assinar?')).toBeNull();
  });

  it('assinaturas que sobraram na tela não são enviadas', async () => {
    render(<Tela somenteLeitura paciente="data:image/png;base64,PAC" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ler termo' }));
    await assentar();
    expect(termoAssinaturaApi.criar).not.toHaveBeenCalled();
  });

  it('quem coleta continua com os botões de assinar', async () => {
    render(<Tela />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ler e Assinar' }));
    await assentar();
    expect(await screen.findByText('1. Assinatura do Profissional')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Solicitar Assinatura' })).toBeInTheDocument();
    expect(screen.queryByText('Somente leitura')).toBeNull();
  });
});
