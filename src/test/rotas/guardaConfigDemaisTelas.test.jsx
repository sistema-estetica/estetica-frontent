/** Card 28: as demais telas de Configurações que salvam também perguntam antes de jogar fora o digitado. */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { limparAmbienteSnapshot } from '../snapshotConsulta.jsx';
import { assentarMuito, montarApp, TIMEOUT } from '../consulta/appConsulta.jsx';
import { ultimoRoteador } from './montarComRoteador.jsx';
import { estaTravado } from '../../pwa/travaAtualizacao.js';

vi.mock('../../lib/supabaseClient.js', async () => (await import('../encerrar/servidorEncerrarFalso.js')).supabaseFalso());
vi.mock('../../contexts/AvisosProvider.jsx', async () => (await import('../consulta/canalAvisosTeste.jsx')).avisosProviderFalso());

const termo = { id: 7, titulo: 'Termo Sete', conteudo: '<p>texto &amp; mais</p><ul><li>a</li></ul>', naturezaCodigo: 'INSTITUCIONAL', ativo: true };
const apagados = [];
const rotas = [
  ['GET', /^\/api\/v1\/termos$/, () => [termo]],
  ['GET', /^\/api\/v1\/templates-mensagem$/, () => [{ tipo: 'confirmacao', texto: 'Oi {paciente_nome}' }]],
  ['PUT', /^\/api\/v1\/templates-mensagem/, () => ({})],
  ['POST', /^\/api\/v1\/templates-mensagem/, () => ({})],
  ['GET', /^\/api\/v1\/configuracoes\/acesso-publico$/, () => ({ slug: 'clinica', validadeAnamneseDias: 180, anamnesePadraoId: '', notificarNovaFicha: true, notificarVencimento: true })],
  ['GET', /^\/api\/v1\/clinica\/procedimentos$/, () => [{ id: 'cat-a', catalogoProcedimentoSaudeId: 'cat-a', nomeProcedimento: 'Botox' }]],
  ['GET', /^\/api\/v1\/clinica\/orientacoes-templates$/, () => [{ catalogoProcedimentoSaudeId: 'cat-a', itens: ['Evitar sol'] }]],
  ['DELETE', /^\/api\/v1\/clinica\/orientacoes-templates\/cat-a$/, () => { apagados.push('cat-a'); return {}; }],
];

const caminho = () => ultimoRoteador().state.location.pathname;
const aviso = () => screen.queryByRole('heading', { name: 'Alterações não salvas' });
const digitar = (campo, value) => fireEvent.change(campo, { target: { value } });
const clicar = async (nome) => {
  fireEvent.click(screen.getAllByRole('button', { name: nome })[0]);
  await assentarMuito();
};
const fecharAba = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

const TELAS = [
  ['Dados da Clínica', 'clinica', async () => digitar(await screen.findByDisplayValue('Clínica Teste'), 'Outro nome')],
  ['Modelos de mensagem', 'mensagens', async () => digitar(await screen.findByDisplayValue('Oi {paciente_nome}'), 'Olá')],
  ['Métodos de assinatura', 'metodos-de-assinatura', async () => fireEvent.click(await screen.findByRole('checkbox', { name: /Tablet/ }))],
  ['Portal da anamnese', 'anamnese-publica', async () => fireEvent.click(await screen.findByRole('button', { name: '1 mês' }))],
  ['Protocolos', 'protocolos-orientacoes', async () => digitar(await screen.findByPlaceholderText(/Digite um cuidado/), 'Não deitar')],
  ['Termo de consentimento', 'termos/7', async () => digitar(await screen.findByDisplayValue('Termo Sete'), 'Termo mudado')],
];

window.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });

afterEach(() => {
  cleanup();
  limparAmbienteSnapshot();
  sessionStorage.clear();
  localStorage.clear();
  apagados.length = 0;
});

describe('sair de uma configuração com alteração não salva', () => {
  it.each(TELAS)('%s: sem mexer sai direto; mexida, pergunta; Continuar fica, Sair sem salvar sai', async (_nome, slug, mexer) => {
    await montarApp({ caminho: `/configuracoes/${slug}`, rotas });
    await assentarMuito();
    expect(fecharAba()).toBe(false);
    await clicar('Abrir perfil do profissional');
    await waitFor(() => expect(caminho()).toBe('/configuracoes/meu-perfil'));
    expect(aviso()).toBeNull();
    act(() => { ultimoRoteador().navigate(-1); });
    await assentarMuito();

    await mexer();
    await assentarMuito();
    expect(fecharAba()).toBe(true);
    expect(estaTravado()).toBe(true);
    await clicar('Abrir perfil do profissional');
    await waitFor(() => expect(aviso()).not.toBeNull());
    expect(caminho()).toBe(`/configuracoes/${slug}`);
    await clicar('Continuar editando');
    await waitFor(() => expect(aviso()).toBeNull());

    // Voltar do navegador passa pela mesma pergunta
    act(() => { ultimoRoteador().navigate(1); });
    await assentarMuito();
    await waitFor(() => expect(aviso()).not.toBeNull());
    await clicar('Sair sem salvar');
    await waitFor(() => expect(caminho()).toBe('/configuracoes/meu-perfil'));
    await waitFor(() => expect(aviso()).toBeNull());
    expect(fecharAba()).toBe(false);
    expect(estaTravado()).toBe(false);
  }, TIMEOUT);

  it('desfazer a mudança ou salvar tira o aviso', async () => {
    await montarApp({ caminho: '/configuracoes/mensagens', rotas });
    const campo = await screen.findByDisplayValue('Oi {paciente_nome}');
    digitar(campo, 'Olá');
    await assentarMuito();
    expect(fecharAba()).toBe(true);
    digitar(campo, 'Oi {paciente_nome}');
    await assentarMuito();
    expect(fecharAba()).toBe(false);
    digitar(campo, 'Olá');
    await clicar(/^Salvar$/);
    await waitFor(() => expect(fecharAba()).toBe(false));
  }, TIMEOUT);
});

describe('termo de consentimento: Voltar e Cancelar do editor', () => {
  it.each(['Voltar', 'Cancelar'])('%s pergunta antes de descartar', async (botao) => {
    await montarApp({ caminho: '/configuracoes/termos/7', rotas });
    digitar(await screen.findByDisplayValue('Termo Sete'), 'Termo mudado');
    await assentarMuito();
    await clicar(botao);
    await waitFor(() => expect(aviso()).not.toBeNull());
    await clicar('Continuar editando');
    await waitFor(() => expect(aviso()).toBeNull());
    expect(screen.getByDisplayValue('Termo mudado')).toBeTruthy();
    await clicar(botao);
    await clicar('Sair sem salvar');
    await waitFor(() => expect(caminho()).toBe('/configuracoes/termos'));
    expect(await screen.findByText('Termo Sete')).toBeTruthy();
  }, TIMEOUT);
});

describe('Limpar protocolo', () => {
  it('só apaga depois de confirmar', async () => {
    await montarApp({ caminho: '/configuracoes/protocolos-orientacoes', rotas });
    await screen.findByText('Evitar sol');
    await clicar('Limpar protocolo');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(apagados).toEqual([]);
    expect(screen.getByText('Evitar sol')).toBeTruthy();

    await clicar('Limpar protocolo');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Limpar protocolo' }));
    await waitFor(() => expect(apagados).toEqual(['cat-a']));
    await waitFor(() => expect(screen.queryByText('Evitar sol')).toBeNull());
  }, TIMEOUT);
});
