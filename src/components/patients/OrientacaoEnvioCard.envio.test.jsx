import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OrientacaoEnvioCard, OrientacaoSecaoRecolhivel } from './OrientacaoEnvioCard.jsx';
import { OrientacaoRetificarModal } from './OrientacaoRetificarModal.jsx';
import { OrientacoesEnvioPosModal } from '../consulta/OrientacoesEnvioPosModal.jsx';

const PENDENTE = {
  orientacaoEnvioId: 'e1',
  status: 'PENDENTE',
  ativo: true,
  tentativasCpf: 0,
  expiraEm: '2099-01-01T00:00:00Z',
  snapshot: { blocos: [{ procedimentoNome: 'Toxina', itens: ['Não deitar'] }] },
  mensagemWhatsApp: 'Oi Maria!',
  urlWhatsApp: 'https://wa.me/5511999990000?text=Oi',
};
const EXPIRADO = { ...PENDENTE, status: 'EXPIRADO', ativo: false };
const NOVO = { ...PENDENTE, orientacaoEnvioId: 'e2', urlWhatsApp: 'https://wa.me/5511999990000?text=Novo' };

let open;
let toast;
let onMarcarEnviado;
const aba = () => ({ document: { body: {} }, location: { replace: vi.fn() }, close: vi.fn(), closed: false });
const clicar = (nome) => fireEvent.click(screen.getByRole('button', { name: nome }));

beforeEach(() => {
  toast = { success: vi.fn(), error: vi.fn() };
  onMarcarEnviado = vi.fn();
  open = vi.spyOn(window, 'open').mockReturnValue(null);
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
});
afterEach(() => vi.restoreAllMocks());

const TELAS = [
  ['cartão', (p) => <OrientacaoEnvioCard {...p} />, /Enviar no WhatsApp/],
  ['seção recolhida', (p) => <OrientacaoSecaoRecolhivel {...p} />, /Enviar WhatsApp/],
  ['janela do fim da consulta', (p) => <OrientacoesEnvioPosModal open {...p} />, /Enviar no WhatsApp agora/],
];

describe.each(TELAS)('%s', (_nome, tela, botao) => {
  it('navegador bloqueou: avisa e NÃO marca como enviada', () => {
    render(tela({ envio: PENDENTE, toast, onMarcarEnviado }));
    clicar(botao);
    expect(open).toHaveBeenCalledTimes(1);
    expect(onMarcarEnviado).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('abriu: marca como enviada', () => {
    open.mockReturnValue(aba());
    render(tela({ envio: PENDENTE, toast, onMarcarEnviado }));
    clicar(botao);
    expect(onMarcarEnviado).toHaveBeenCalledWith(PENDENTE);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe.each([TELAS[0], TELAS[2]])('copiar · %s', (_nome, tela) => {
  it('navegador não deixou copiar: avisa, não diz "copiada" e NÃO marca', async () => {
    render(tela({ envio: PENDENTE, toast, onMarcarEnviado }));
    clicar(/Copiar mensagem/);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(onMarcarEnviado).not.toHaveBeenCalled();
    expect(screen.queryByText(/copiad[oa]!/i)).toBeNull();
  });
});

describe('reenviar um link vencido', () => {
  const montar = (onReenviar) =>
    render(<OrientacaoEnvioCard envio={EXPIRADO} toast={toast} onReenviar={onReenviar} onMarcarEnviado={onMarcarEnviado} />);

  it('a aba abre no toque, antes da resposta, e vai para o link novo', async () => {
    const janela = aba();
    open.mockReturnValue(janela);
    let responder;
    montar(() => new Promise((r) => { responder = r; }));
    clicar(/Reenviar no WhatsApp/);
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(onMarcarEnviado).not.toHaveBeenCalled();
    responder(NOVO);
    await waitFor(() => expect(janela.location.replace).toHaveBeenCalledWith(NOVO.urlWhatsApp));
    expect(onMarcarEnviado).toHaveBeenCalledWith(NOVO);
  });

  it('bloqueada: avisa e não marca', async () => {
    montar(() => Promise.resolve(NOVO));
    clicar(/Reenviar no WhatsApp/);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(onMarcarEnviado).not.toHaveBeenCalled();
  });

  it.each([
    ['o reenvio falhou', null, 0],
    ['o paciente está sem telefone', { ...NOVO, urlWhatsApp: null }, 1],
  ])('%s: fecha a aba, não abre o link velho e não marca', async (_n, resposta, avisos) => {
    const janela = aba();
    open.mockReturnValue(janela);
    montar(() => Promise.resolve(resposta));
    clicar(/Reenviar no WhatsApp/);
    await waitFor(() => expect(janela.close).toHaveBeenCalled());
    expect(janela.location.replace).not.toHaveBeenCalled();
    expect(onMarcarEnviado).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(avisos);
  });
});

describe('retificar orientações', () => {
  const digitar = (texto) =>
    fireEvent.change(screen.getByPlaceholderText(/Adicionar novo cuidado/), { target: { value: texto } });

  it('tópico digitado e não adicionado entra na versão nova', () => {
    const onConfirmar = vi.fn();
    render(<OrientacaoRetificarModal open blocosIniciais={PENDENTE.snapshot.blocos} onConfirmar={onConfirmar} />);
    digitar('  Evitar sol ');
    clicar('Gerar nova versão');
    expect(onConfirmar).toHaveBeenCalledWith([{ procedimentoNome: 'Toxina', itens: ['Não deitar', 'Evitar sol'] }]);
  });

  it('só com texto digitado o botão já libera', () => {
    render(<OrientacaoRetificarModal open blocosIniciais={[]} onConfirmar={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Gerar nova versão' })).toBeDisabled();
    digitar('Evitar sol');
    expect(screen.getByRole('button', { name: 'Gerar nova versão' })).toBeEnabled();
  });
});
