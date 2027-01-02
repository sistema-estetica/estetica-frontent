import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { AnamneseDocumentoView } from './AnamneseDocumentoAssinadoView.jsx';

vi.mock('../../services/api', () => ({
  anamneseApi: {
    getDocumento: vi.fn(),
    verificarGravada: vi.fn(),
  },
  anamneseEnvioApi: {
    status: vi.fn(),
  },
  getOrgId: () => null,
  setOrgId: vi.fn(),
}));

vi.mock('./AnamneseAssinaturaActions.jsx', () => ({
  AnamneseAssinaturaActions: ({ assinada, envioAtivo }) => {
    if (assinada) return <span>Assinada mock</span>;
    if (envioAtivo?.status === 'PENDENTE') {
      return <span>Aguardando resposta do paciente</span>;
    }
    return (
      <button type="button">
        Solicitar assinatura do paciente
      </button>
    );
  },
}));

import { anamneseApi } from '../../services/api';

const baseDoc = {
  preenchimentoId: 'p1',
  anamneseNome: 'Odontologia',
  pacienteNome: 'Marina Alves',
  pacienteCpf: '41288790633',
  pacienteIdade: 42,
  preenchidoPorNome: 'Dra. Ana',
  fatosCriticos: [{ texto: 'Dipirona sódica', icone: 'item' }],
  fatosAlerta: [],
  prontuarioPerguntaIds: [],
  envioAtivo: null,
  conteudoJsonb: {
    anamnese_nome: 'Odontologia',
    texto_declaracao: 'Declaro verdadeiras as informações.',
    itens: [
      {
        pergunta_id: 'q1',
        categoria: 'História médica',
        pergunta: 'É hipertenso?',
        prioridade: 'CRITICA',
        ordem: 1,
        resposta: { trivalente: 'SIM' },
      },
    ],
  },
};

describe('AnamneseDocumentoView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza documento assinado com selo e conferir hash', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      assinaturaPaciente: 'data:image/png;base64,xx',
      pacienteAssinouEm: '2026-08-16T12:24:00Z',
      conteudoHash: 'abc123',
      gravadoEm: '2026-08-16T12:24:00Z',
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);

    expect((await screen.findAllByText('Marina Alves')).length).toBeGreaterThan(0);
    expect(screen.getByText('Assinada mock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conferir' })).toBeInTheDocument();
    expect(screen.getByText(/SHA-256 · abc123/)).toBeInTheDocument();
  });

  it('renderiza botão solicitar assinatura quando sem assinatura e sem envio', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      assinaturaPaciente: null,
      conteudoHash: null,
      gravadoEm: null,
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" onModificar={() => {}} />);

    expect(await screen.findByRole('button', { name: 'Solicitar assinatura do paciente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modificar' })).toBeInTheDocument();
    expect(screen.getByText('Ainda não assinado — é possível modificar as respostas.')).toBeInTheDocument();
  });

  it('com envio ativo esconde Modificar e ajusta rodapé', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      assinaturaPaciente: null,
      conteudoHash: null,
      gravadoEm: null,
      envioAtivo: { id: 'env1', status: 'PENDENTE', expiraEm: '2026-08-16T15:00:00Z' },
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" onModificar={() => {}} />);

    expect(await screen.findByText('Aguardando resposta do paciente')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modificar' })).not.toBeInTheDocument();
    expect(screen.getByText(/Link enviado — edição bloqueada/)).toBeInTheDocument();
  });

  it('F4: mostra o bloco Queixa e Expectativas quando há texto e esconde quando não há', async () => {
    anamneseApi.getDocumento.mockResolvedValue({ ...baseDoc, assinaturaPaciente: null, conteudoHash: null, gravadoEm: null });

    const { unmount } = render(
      <AnamneseDocumentoView
        pacienteId="pac1"
        preenchimentoId="p1"
        queixa="Dor de cabeça forte"
        expectativas="Melhorar a pele"
      />,
    );
    expect(await screen.findByText('Queixa e Expectativas')).toBeInTheDocument();
    expect(screen.getByText('Dor de cabeça forte')).toBeInTheDocument();
    expect(screen.getByText('Melhorar a pele')).toBeInTheDocument();
    unmount();

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" queixa="  " expectativas="" />);
    expect((await screen.findAllByText('Marina Alves')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Queixa e Expectativas')).not.toBeInTheDocument();
  });

  it('não mostra Foi pro prontuário em texto livre mesmo se id vier no DTO', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      prontuarioPerguntaIds: ['q-texto'],
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q-texto',
            tipo_resposta: 'texto',
            categoria: 'Queixa',
            pergunta: 'Qual a sua queixa estética principal?',
            prioridade: 'NORMAL',
            ordem: 1,
            resposta: { texto: 'teste' },
          },
        ],
      },
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);

    expect(await screen.findByText('teste')).toBeInTheDocument();
    const selos = screen.getAllByText('Foi pro prontuário').filter((el) => !el.closest('button'));
    expect(selos).toHaveLength(0);
  });

  it('mostra reação adversa como chip e selo em catalogo_principio_ativo', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      prontuarioPerguntaIds: ['q-pa'],
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q-pa',
            tipo_resposta: 'catalogo_principio_ativo',
            categoria: 'Alergias',
            pergunta: 'A quais princípios ativos?',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { catalogo: { nome: 'Dipirona', tipo: 'principio_ativo', id: 'pa1' } },
          },
          {
            pergunta_id: 'q-reacao',
            tipo_resposta: 'catalogo_reacao',
            categoria: 'Alergias',
            pergunta: 'Qual foi a reacao?',
            prioridade: 'CRITICA',
            ordem: 2,
            resposta: { catalogo: { nome: 'Coceira', tipo: 'reacao', id: 'ra1' } },
          },
        ],
      },
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);

    expect(await screen.findByText('Dipirona')).toBeInTheDocument();
    expect(screen.getByText('Coceira')).toBeInTheDocument();
    expect(screen.getAllByText('Foi pro prontuário').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('não respondeu')).not.toBeInTheDocument();
  });

  it('filtro Só as críticas inclui reação com chip', async () => {
    const user = userEvent.setup();
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q-pa',
            tipo_resposta: 'catalogo_principio_ativo',
            categoria: 'Alergias',
            pergunta: 'A quais princípios ativos?',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { catalogo: { nome: 'Dipirona', tipo: 'principio_ativo', id: 'pa1' } },
          },
          {
            pergunta_id: 'q-reacao',
            tipo_resposta: 'catalogo_reacao',
            categoria: 'Alergias',
            pergunta: 'Qual foi a reacao?',
            prioridade: 'CRITICA',
            ordem: 2,
            resposta: { catalogo: { nome: 'Coceira', tipo: 'reacao', id: 'ra1' } },
          },
        ],
      },
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);
    await screen.findByText('Dipirona');
    await user.click(screen.getByRole('button', { name: /Só as críticas/ }));

    expect(screen.getByText('Dipirona')).toBeInTheDocument();
    expect(screen.getByText('Coceira')).toBeInTheDocument();
  });

  it('pacienteConfirmacao usa documento prop sem fetch e mostra reação sem ações profissionais', async () => {
    const documento = {
      ...baseDoc,
      assinaturaPaciente: null,
      conteudoHash: null,
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q-reacao',
            tipo_resposta: 'catalogo_reacao',
            categoria: 'Alergias',
            pergunta: 'Qual foi a reacao?',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { catalogo: { nome: 'Coceira', tipo: 'reacao', id: 'ra1' } },
          },
        ],
      },
    };

    render(
      <AnamneseDocumentoView
        documento={documento}
        variante="pacienteConfirmacao"
      />,
    );

    expect(await screen.findByText('Coceira')).toBeInTheDocument();
    expect(screen.getByText('Marina Alves')).toBeInTheDocument();
    expect(screen.getByText(/ponto crítico/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ficha completa/ })).toBeInTheDocument();
    expect(anamneseApi.getDocumento).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Solicitar assinatura/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modificar' })).not.toBeInTheDocument();
    expect(screen.queryByText('Aguardando assinatura do paciente')).not.toBeInTheDocument();
  });

  it('documento antigo flat (sem vínculos) ainda lista reação separada', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      prontuarioPerguntaIds: ['q-pa'],
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q-pa',
            tipo_resposta: 'catalogo_principio_ativo',
            categoria: 'Alergias',
            pergunta: 'A quais princípios ativos?',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { catalogo: { nome: 'Dipirona', tipo: 'principio_ativo', id: 'pa1' } },
          },
          {
            pergunta_id: 'q-reacao',
            tipo_resposta: 'catalogo_reacao',
            categoria: 'Alergias',
            pergunta: 'Qual foi a reacao?',
            prioridade: 'CRITICA',
            ordem: 2,
            resposta: { catalogo: { nome: 'Coceira', tipo: 'reacao', id: 'ra1' } },
          },
        ],
      },
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);

    expect(await screen.findByText('Dipirona')).toBeInTheDocument();
    expect(screen.getByText('Coceira')).toBeInTheDocument();
  });

  it('payload projetado (opção A) mostra substância com reação e agrupa produto', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      fatosCriticos: [{ texto: 'dipirona — Falta de ar', icone: 'item' }],
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q-pa',
            tipo_resposta: 'catalogo_principio_ativo',
            categoria: 'Alergias',
            pergunta: 'A quais princípios ativos?',
            prioridade: 'CRITICA',
            ordem: 1,
            grupo_produto: 'Dorflex',
            resposta: {
              catalogo: { nome: 'dipirona — Falta de ar', tipo: 'principio_ativo', id: 'pa1' },
            },
          },
          {
            pergunta_id: 'q-pa-2',
            tipo_resposta: 'catalogo_principio_ativo',
            categoria: 'Alergias',
            pergunta: 'A quais princípios ativos?',
            prioridade: 'CRITICA',
            ordem: 2,
            grupo_produto: 'Dorflex',
            resposta: {
              catalogo: { nome: 'dexametasona — Coceira', tipo: 'principio_ativo', id: 'pa2' },
            },
          },
        ],
      },
    });

    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);

    expect((await screen.findAllByText('dipirona — Falta de ar')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('dexametasona — Coceira')).toBeInTheDocument();
    expect(screen.getAllByText('Dorflex').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Qual foi a reacao?')).not.toBeInTheDocument();
  });

  it('onEnvioAtivoChange recebe o envioAtivo do documento depois de carregar', async () => {
    const envio = { id: 'env1', status: 'PENDENTE', expiraEm: '2026-08-16T15:00:00Z' };
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      assinaturaPaciente: null,
      envioAtivo: envio,
    });
    const onEnvioAtivoChange = vi.fn();

    render(
      <AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" onEnvioAtivoChange={onEnvioAtivoChange} />,
    );

    await waitFor(() => expect(onEnvioAtivoChange).toHaveBeenLastCalledWith(envio));
    expect(onEnvioAtivoChange).not.toHaveBeenCalledWith(undefined);
  });

  it('onEnvioAtivoChange recebe null quando o documento não tem envio', async () => {
    anamneseApi.getDocumento.mockResolvedValue({ ...baseDoc, envioAtivo: null });
    const onEnvioAtivoChange = vi.fn();

    render(
      <AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" onEnvioAtivoChange={onEnvioAtivoChange} />,
    );

    await screen.findAllByText('Marina Alves');
    await waitFor(() => expect(onEnvioAtivoChange).toHaveBeenLastCalledWith(null));
  });

  it('agrupa multipla_escolha em um único card com chips e mantém contadores e filtros isolados', async () => {
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      assinaturaPaciente: 'data:image/png;base64,xx',
      pacienteAssinouEm: '2026-12-21T12:00:00Z',
      conteudoHash: 'hashmulti',
      gravadoEm: '2026-12-21T12:00:00Z',
      conteudoJsonb: {
        anamnese_nome: 'Harmonização Facial',
        texto_declaracao: 'Declaro.',
        itens: [
          {
            pergunta_id: 'q-doencas',
            tipo_resposta: 'multipla_escolha',
            categoria: 'História Médica',
            pergunta: 'Marque se tem ou já teve alguma dessas doenças:',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { opcao: { id: 'o1', texto: 'Anemia' } },
          },
          {
            pergunta_id: 'q-doencas',
            tipo_resposta: 'multipla_escolha',
            categoria: 'História Médica',
            pergunta: 'Marque se tem ou já teve alguma dessas doenças:',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { opcao: { id: 'o2', texto: 'Pressão Alta' } },
          },
          {
            pergunta_id: 'q-doencas',
            tipo_resposta: 'multipla_escolha',
            categoria: 'História Médica',
            pergunta: 'Marque se tem ou já teve alguma dessas doenças:',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { opcao: { id: 'o3', texto: 'Diabetes' } },
          },
          {
            pergunta_id: 'q-doencas',
            tipo_resposta: 'multipla_escolha',
            categoria: 'História Médica',
            pergunta: 'Marque se tem ou já teve alguma dessas doenças:',
            prioridade: 'CRITICA',
            ordem: 1,
            resposta: { opcao: { id: 'o2', texto: 'Pressão Alta' } },
          },
        ],
      },
    });

    const spyErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);

    expect(await screen.findAllByText('Marque se tem ou já teve alguma dessas doenças:')).toHaveLength(1);
    expect(screen.getByText('Anemia')).toBeInTheDocument();
    expect(screen.getByText('Pressão Alta')).toBeInTheDocument();
    expect(screen.getByText('Diabetes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ficha completa\s*1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Só as críticas\s*0/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Foi pro prontuário\s*0/i })).toBeInTheDocument();
    expect(spyErr.mock.calls.flat().join(' ')).not.toMatch(/same key/i);
    spyErr.mockRestore();
  });

  describe('pergunta de catálogo com várias respostas', () => {
    const linha = (resposta, extra = {}) => ({
      pergunta_id: 'q-cat',
      tipo_resposta: 'catalogo_antecedente',
      categoria: 'História Médica',
      pergunta: 'Quais doenças?',
      prioridade: 'CRITICA',
      ordem: 1,
      resposta,
      ...extra,
    });
    const doCatalogo = (id, nome) => ({ catalogo: { id, nome, tipo: 'antecedente' } });
    const abrir = async (itens) => {
      anamneseApi.getDocumento.mockResolvedValue({
        ...baseDoc,
        fatosCriticos: [],
        conteudoJsonb: { ...baseDoc.conteudoJsonb, itens },
      });
      render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);
      await screen.findAllByText('Marina Alves');
    };

    it.each([
      'catalogo_antecedente',
      'catalogo_alergia',
      'catalogo_medicamento',
      'catalogo_principio_ativo',
      'catalogo_reacao',
    ])('%s: mostra a pergunta uma vez, com todas as respostas, e conta uma', async (tipo) => {
      await abrir([
        linha(doCatalogo('a1', 'Lúpus'), { tipo_resposta: tipo }),
        linha(doCatalogo('a2', 'Anemia'), { tipo_resposta: tipo }),
      ]);
      expect(screen.getAllByText('Quais doenças?')).toHaveLength(1);
      expect(screen.getByText('Lúpus')).toBeInTheDocument();
      expect(screen.getByText('Anemia')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ficha completa\s*1/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Só as críticas\s*1/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Foi pro prontuário\s*1/i })).toBeInTheDocument();
    });

    it('junta o texto livre, e a crítica não se perde quando ele vem primeiro', async () => {
      await abrir([linha({ texto: 'Gastrite antiga' }), linha(doCatalogo('a1', 'Lúpus'))]);
      await userEvent.click(screen.getByRole('button', { name: /Só as críticas\s*1/i }));
      expect(screen.getAllByText('Quais doenças?')).toHaveLength(1);
      expect(screen.getByText('Gastrite antiga')).toBeInTheDocument();
      expect(screen.getByText('Foi pro prontuário (menos o texto digitado)')).toBeInTheDocument();
      expect(screen.getByText('Lúpus')).toBeInTheDocument();
    });

    it('cada produto fica só com as próprias respostas', async () => {
      await abrir([
        linha(doCatalogo('p1', 'dipirona — Coceira'), { grupo_produto: 'Dorflex' }),
        linha(doCatalogo('p2', 'penicilina')),
        linha(doCatalogo('p3', 'cafeína — Enjoo'), { grupo_produto: 'Dorflex' }),
      ]);
      expect(screen.getAllByText('Quais doenças?')).toHaveLength(1);
      const grupo = screen.getByText('Dorflex').parentElement;
      expect(grupo).toHaveTextContent('dipirona — Coceira');
      expect(grupo).toHaveTextContent('cafeína — Enjoo');
      expect(grupo).not.toHaveTextContent('penicilina');
      const solta = screen.getByText('penicilina');
      expect(solta.compareDocumentPosition(grupo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('perguntas diferentes e quem não respondeu continuam separados', async () => {
      await abrir([
        linha(doCatalogo('a1', 'Lúpus')),
        linha(doCatalogo('a1', 'Lúpus'), { pergunta_id: 'q-2', pergunta: 'E na família?', ordem: 2 }),
        linha(undefined, { pergunta_id: 'q-3', pergunta: 'Outras?', ordem: 3, declarou_ausencia: true }),
      ]);
      expect(screen.getAllByText('Lúpus')).toHaveLength(2);
      expect(screen.getByText('não respondeu')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ficha completa\s*3/i })).toBeInTheDocument();
    });
  });

  it('reseta filtro e selo de integridade ao trocar preenchimentoId sem desmontar', async () => {
    const user = userEvent.setup();
    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      assinaturaPaciente: 'data:image/png;base64,xx',
      pacienteAssinouEm: '2026-12-21T12:00:00Z',
      conteudoHash: 'hash1',
      gravadoEm: '2026-12-21T12:00:00Z',
    });
    anamneseApi.verificarGravada.mockResolvedValue({ valido: true });

    const { rerender } = render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);
    await screen.findAllByText('Marina Alves');
    await user.click(screen.getByRole('button', { name: /Só as críticas/ }));
    await user.click(screen.getByRole('button', { name: 'Conferir' }));
    await screen.findByText(/Documento íntegro/i);

    anamneseApi.getDocumento.mockResolvedValue({
      ...baseDoc,
      preenchimentoId: 'p2',
      assinaturaPaciente: 'data:image/png;base64,yy',
      pacienteAssinouEm: '2026-12-21T13:00:00Z',
      conteudoHash: 'hash2',
      gravadoEm: '2026-12-21T13:00:00Z',
      conteudoJsonb: {
        ...baseDoc.conteudoJsonb,
        itens: [
          {
            pergunta_id: 'q2',
            categoria: 'Geral',
            pergunta: 'Pratica atividade física?',
            prioridade: 'NORMAL',
            ordem: 1,
            resposta: { boolean: false },
          },
        ],
      },
    });
    rerender(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p2" />);

    expect(await screen.findByText('Pratica atividade física?')).toBeInTheDocument();
    expect(screen.queryByText(/Documento íntegro/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conferir' })).toBeInTheDocument();
  });

  it.each([
    ['sem assinatura: não mostra validade', { assinaturaPaciente: null, conteudoHash: null }, false],
    ['assinada: mostra validade', { assinaturaPaciente: 'data:image/png;base64,yy', conteudoHash: 'h' }, true],
  ])('%s', async (_nome, assinatura, mostra) => {
    anamneseApi.getDocumento.mockResolvedValue({ ...baseDoc, ...assinatura, validadeAte: '2027-07-01T03:00:00Z' });
    render(<AnamneseDocumentoView pacienteId="pac1" preenchimentoId="p1" />);
    await screen.findByText(/Preenchid[ao] por/);
    expect(Boolean(screen.queryByText(/Válida até/))).toBe(mostra);
  });
});
