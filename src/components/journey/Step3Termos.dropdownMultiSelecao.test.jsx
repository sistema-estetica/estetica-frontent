import React, { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import {
  assentar,
  limparAmbienteSnapshot,
  prepararAmbienteSnapshot,
} from '../../test/snapshotConsulta.jsx';
import {
  organizacaoApi,
  termoAssinaturaApi,
  termosApi,
} from '../../services/api.js';
import { ROTULO_DROPDOWN_TERMOS } from '../../utils/termoJornadaLista.js';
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

const TERMO_OPT_1 = {
  id: 'opt-1',
  titulo: 'Termo de Imagem',
  conteudo: '<p>Autorizo uso de imagem clínica.</p>',
  ativo: true,
};
const TERMO_OPT_2 = {
  id: 'opt-2',
  titulo: 'Termo LGPD',
  conteudo: '<p>Consentimento de tratamento de dados.</p>',
  ativo: true,
};
const TERMO_OPT_3 = {
  id: 'opt-3',
  titulo: 'Termo de Retorno',
  conteudo: '<p>Orientações de retorno.</p>',
  ativo: true,
};
const TERMO_OBRIG = {
  id: 'obrig-1',
  titulo: 'Termo Toxina Botulínica',
  conteudo: '<p>Consentimento obrigatório de toxina.</p>',
  ativo: true,
};

function Harness({
  pacienteId = 'pac-1',
  pendentesIniciais = [],
  exigirFilaVinculo = false,
  catalogoIds = [],
  onTermoChange = noop,
}) {
  const [assinados, setAssinados] = useState([]);
  const [pendentes, setPendentes] = useState(pendentesIniciais);
  const [patUrl, setPatUrl] = useState('');
  const [profUrl, setProfUrl] = useState('');
  return (
    <Step3Termos
      setTermoLido={noop}
      termoAssinaturaDataUrl={patUrl}
      setTermoAssinaturaDataUrl={setPatUrl}
      setTermoAssinado={noop}
      profissionalAssinaturaDataUrl={profUrl}
      setProfissionalAssinaturaDataUrl={setProfUrl}
      setStep4Errors={noop}
      termosAssinados={assinados}
      setTermosAssinados={setAssinados}
      termosPendentesIds={pendentes}
      setTermosPendentesIds={setPendentes}
      termoTitulo=""
      termoConteudo=""
      onTermoChange={onTermoChange}
      onAssinaturaSalva={noop}
      pacienteId={pacienteId}
      procedimentoFeitoId={null}
      roleUserId="ru-1"
      pacienteCtx={{ nome: 'Ana Maria', cpf: '123', telefone: '11999998888' }}
      clinicaCtx={{ nome: 'Clínica Sol', cnpj: '1', endereco: 'Rua A, 10', telefone: '113333' }}
      profissionalCtx={{ nome: 'Dra. Ana', cpf: '1', telefone: '119' }}
      onConcluir={noop}
      catalogoIds={catalogoIds}
      exigirFilaVinculo={exigirFilaVinculo}
      atendimentoId="at-1"
      termosDaConsulta={[]}
    />
  );
}

function getDropdownTrigger() {
  return document.querySelector('button[aria-expanded]');
}

describe('Step3Termos — dropdown com multi-seleção e destaque visual (P1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prepararAmbienteSnapshot();
    termosApi.list.mockResolvedValue([TERMO_OPT_1, TERMO_OPT_2, TERMO_OPT_3, TERMO_OBRIG]);
    termosApi.resolver.mockResolvedValue(null);
    organizacaoApi.getMinhas.mockResolvedValue([]);
    termoAssinaturaApi.listarPorPaciente.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    limparAmbienteSnapshot();
  });

  it('marca 2 opcionais mantendo dropdown aberto, exibe checkboxes marcados, destaque Aberto e zero controles aninhados', async () => {
    const onTermoChange = vi.fn();
    render(<Harness onTermoChange={onTermoChange} />);
    await assentar();

    expect(screen.getAllByText(ROTULO_DROPDOWN_TERMOS).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(getDropdownTrigger());

    const opt1 = screen.getByRole('checkbox', { name: /Termo de Imagem/i });
    const opt2 = screen.getByRole('checkbox', { name: /Termo LGPD/i });

    expect(opt1).toHaveAttribute('aria-checked', 'false');
    expect(opt2).toHaveAttribute('aria-checked', 'false');
    // Zero <button> ou <input> aninhado dentro do botão da linha
    expect(opt1.querySelector('button, input')).toBeNull();
    expect(opt2.querySelector('button, input')).toBeNull();

    // Marca o 1º opcional -> entra na fila, abre prévia e mantém dropdown aberto
    fireEvent.click(opt1);
    await assentar();

    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Concluir seleção' })).toBeInTheDocument();
    expect(opt1).toHaveAttribute('aria-checked', 'true');
    expect(opt1).toHaveClass('bg-teal-50/70', 'border-teal-300');
    expect(within(opt1).getByText('Aberto')).toBeInTheDocument();
    expect(document.querySelector('article.termo-folha h1')).toHaveTextContent('Termo de Imagem');
    expect(onTermoChange).toHaveBeenLastCalledWith('opt-1');

    // Marca o 2º opcional -> entra na fila mantendo dropdown aberto e mantendo o 1º aberto
    fireEvent.click(opt2);
    await assentar();

    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'true');
    expect(opt1).toHaveAttribute('aria-checked', 'true');
    expect(opt2).toHaveAttribute('aria-checked', 'true');
    expect(within(opt1).getByText('Aberto')).toBeInTheDocument();
    expect(within(opt2).queryByText('Aberto')).toBeNull();
    expect(screen.getByText('2 termo(s) selecionado(s)')).toBeInTheDocument();
  });

  it('desmarcar o termo aberto avança para o 2º; desmarcar o último limpa termoSelecionado sem card fantasma', async () => {
    const onTermoChange = vi.fn();
    render(<Harness onTermoChange={onTermoChange} />);
    await assentar();

    fireEvent.click(getDropdownTrigger());

    const opt1 = screen.getByRole('checkbox', { name: /Termo de Imagem/i });
    const opt2 = screen.getByRole('checkbox', { name: /Termo LGPD/i });

    fireEvent.click(opt1);
    fireEvent.click(opt2);
    await assentar();
    expect(document.querySelector('article.termo-folha h1')).toHaveTextContent('Termo de Imagem');

    // Desmarca o 1º (que está aberto) -> avança automaticamente para o 2º mantendo menu aberto
    fireEvent.click(opt1);
    await assentar();

    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'true');
    expect(opt1).toHaveAttribute('aria-checked', 'false');
    expect(opt2).toHaveAttribute('aria-checked', 'true');
    expect(opt2).toHaveClass('bg-teal-50/70', 'border-teal-300');
    expect(within(opt2).getByText('Aberto')).toBeInTheDocument();
    expect(document.querySelector('article.termo-folha h1')).toHaveTextContent('Termo LGPD');
    expect(onTermoChange).toHaveBeenLastCalledWith('opt-2');

    // Desmarca o último restante -> limpa termoSelecionado e remove prévia/card fantasma
    fireEvent.click(opt2);
    await assentar();

    expect(opt2).toHaveAttribute('aria-checked', 'false');
    expect(within(opt2).queryByText('Aberto')).toBeNull();
    expect(document.querySelector('article.termo-folha')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Termos aguardando assinatura' })).toBeNull();
    expect(onTermoChange).toHaveBeenLastCalledWith(null);
  });

  it('termo obrigatório permanece marcado na fila ao clicar e abre sua prévia com destaque Aberto', async () => {
    termosApi.resolver.mockResolvedValue({
      faltantes: [{ termoId: 'obrig-1' }],
    });
    const onTermoChange = vi.fn();
    render(
      <Harness
        exigirFilaVinculo
        catalogoIds={['cat-toxina']}
        onTermoChange={onTermoChange}
      />,
    );
    await assentar();

    fireEvent.click(getDropdownTrigger());

    const obrig = screen.getByRole('checkbox', { name: /Termo Toxina Botulínica/i });
    expect(obrig).toHaveAttribute('aria-checked', 'true');
    expect(within(obrig).getByText('Obrigatório')).toBeInTheDocument();

    // Clicar no obrigatório não desmarca e abre a prévia dele
    fireEvent.click(obrig);
    await assentar();

    expect(obrig).toHaveAttribute('aria-checked', 'true');
    expect(obrig).toHaveClass('bg-teal-50/70', 'border-teal-300');
    expect(within(obrig).getByText('Aberto')).toBeInTheDocument();
    expect(document.querySelector('article.termo-folha h1')).toHaveTextContent(
      'Termo Toxina Botulínica',
    );
    expect(onTermoChange).toHaveBeenLastCalledWith('obrig-1');

    // Clicar novamente continua marcado (travado) e não fecha nem remove da fila
    fireEvent.click(obrig);
    await assentar();

    expect(obrig).toHaveAttribute('aria-checked', 'true');
    expect(document.querySelector('article.termo-folha h1')).toHaveTextContent(
      'Termo Toxina Botulínica',
    );
  });

  it('Escape e botão Concluir seleção fecham o dropdown e limpam a busca', async () => {
    render(<Harness />);
    await assentar();

    // Fecha via Escape
    fireEvent.click(getDropdownTrigger());
    const busca = screen.getByPlaceholderText('Buscar termo...');
    fireEvent.change(busca, { target: { value: 'LGPD' } });
    expect(screen.queryByRole('checkbox', { name: /Termo de Imagem/i })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Termo LGPD/i })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Concluir seleção' })).toBeNull();

    // Reabre e verifica que a busca foi limpa; depois fecha via "Concluir seleção"
    fireEvent.click(getDropdownTrigger());
    expect(screen.getByPlaceholderText('Buscar termo...')).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: /Termo de Imagem/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Concluir seleção' }));
    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Concluir seleção' })).toBeNull();
  });

  it('troca de pacienteId reseta menu aberto, busca e termo selecionado (sem card stale)', async () => {
    const onTermoChange = vi.fn();
    const { rerender } = render(
      <Harness pacienteId="pac-1" onTermoChange={onTermoChange} />,
    );
    await assentar();

    fireEvent.click(getDropdownTrigger());
    fireEvent.change(screen.getByPlaceholderText('Buscar termo...'), {
      target: { value: 'Imagem' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Termo de Imagem/i }));
    await assentar();

    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('article.termo-folha h1')).toHaveTextContent('Termo de Imagem');

    // Troca de paciente
    rerender(<Harness pacienteId="pac-2" onTermoChange={onTermoChange} />);
    await assentar();

    expect(getDropdownTrigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Concluir seleção' })).toBeNull();
    expect(document.querySelector('article.termo-folha')).toBeNull();
    expect(onTermoChange).toHaveBeenLastCalledWith(null);

    // Reabre para confirmar que busca foi zerada
    fireEvent.click(getDropdownTrigger());
    expect(screen.getByPlaceholderText('Buscar termo...')).toHaveValue('');
  });
});
