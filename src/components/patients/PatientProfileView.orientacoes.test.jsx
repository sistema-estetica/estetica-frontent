import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { OrientacaoEnvioCard, OrientacaoSecaoRecolhivel } from './OrientacaoEnvioCard.jsx';
import { OrientacaoProvaModal } from './OrientacaoProvaModal.jsx';
import { OrientacaoRetificarModal } from './OrientacaoRetificarModal.jsx';

const ENVIO_CONFIRMADO = {
  orientacaoEnvioId: 'env-1',
  atendimentoId: 'at-1',
  status: 'CONCLUIDO',
  canal: 'WHATSAPP',
  destino: '11999990000',
  ativo: true,
  tokenLink: 'tok-1',
  linkPublico: 'https://app.esteli.com.br/orientacoes/tok-1',
  snapshot: {
    clinica: 'Clínica Esteli',
    clinicaTelefone: '1133334444',
    profissionalNome: 'Dra. Beatriz',
    profissionalRegistro: 'CRM 12345',
    data: '2026-04-10',
    blocos: [
      {
        procedimentoNome: 'Toxina Botulínica',
        itens: ['Não deitar por 4 horas', 'Evitar exercícios por 24h', 'Não massagear o local'],
      },
    ],
  },
  snapshotHash: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
  enviadoEm: '2026-04-10T14:00:00Z',
  expiraEm: '2099-05-10T14:00:00Z',
  visualizadoEm: '2026-04-10T14:10:00Z',
  visualizadoIp: '200.10.20.30',
  confirmadoEm: '2026-04-10T14:12:00Z',
  confirmadoIp: '200.10.20.30',
  tentativasCpf: 0,
  procedimentoFeitoIds: ['pf-1'],
  mensagemWhatsApp: 'Oi Maria! Suas orientações estão aqui: https://app.esteli.com.br/orientacoes/tok-1',
  urlWhatsApp: 'https://wa.me/5511999990000?text=Oi',
  criadoPorNome: 'Dra. Beatriz',
};

describe('OrientacaoEnvioCard, OrientacaoProvaModal e OrientacaoRetificarModal', () => {
  it('exibe prévia dos 2 primeiros tópicos + contador, badge Confirmada com IP/SHA-256 e ações', async () => {
    const user = userEvent.setup();
    const onVerProva = vi.fn();
    const onRetificar = vi.fn();
    const toast = { success: vi.fn(), error: vi.fn() };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <OrientacaoEnvioCard
        envio={ENVIO_CONFIRMADO}
        pacienteNome="Maria Silva"
        fuso="America/Sao_Paulo"
        onVerProva={onVerProva}
        onRetificar={onRetificar}
        toast={toast}
      />,
    );

    expect(screen.getByText('Confirmada')).toBeInTheDocument();
    expect(screen.getByText(/1\. Não deitar por 4 horas/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Evitar exercícios por 24h/i)).toBeInTheDocument();
    expect(screen.getByText('+ 1 tópico')).toBeInTheDocument();
    expect(screen.getByText(/200\.10\.20\.30/)).toBeInTheDocument();
    expect(screen.getByText(/SHA-256 abcdef012345/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Copiar mensagem/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(ENVIO_CONFIRMADO.mensagemWhatsApp));
    expect(toast.success).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Ver tudo e prova jurídica/i }));
    expect(onVerProva).toHaveBeenCalledWith(ENVIO_CONFIRMADO);

    await user.click(screen.getByRole('button', { name: /Retificar orientações/i }));
    expect(onRetificar).toHaveBeenCalledWith(ENVIO_CONFIRMADO);
  });

  it('exibe selo Sem CPF · Não enviada para registro legado sem CPF', () => {
    render(
      <OrientacaoEnvioCard
        envio={null}
        blocosLegado={[{ procedimentoNome: 'Peeling', itens: ['Usar protetor'] }]}
        semCpf
        onGerarLinkLegado={vi.fn()}
      />,
    );
    expect(screen.getByText('Sem CPF · Não enviada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gerar e enviar link/i })).toBeDisabled();
  });

  it('exibe badge Retorno quando procedimentoFeitoIds é vazio (retorno puro)', () => {
    render(
      <OrientacaoEnvioCard
        envio={{ ...ENVIO_CONFIRMADO, status: 'PENDENTE', confirmadoEm: null, visualizadoEm: null, procedimentoFeitoIds: [] }}
        fuso="America/Sao_Paulo"
      />,
    );
    expect(screen.getByText('Retorno')).toBeInTheDocument();
    expect(screen.getByText('Link gerado · Falta enviar')).toBeInTheDocument();
  });

  it('exibe status Enviada · Aguardando paciente quando disparadoWhatsappEm está preenchido', () => {
    render(
      <OrientacaoEnvioCard
        envio={{
          ...ENVIO_CONFIRMADO,
          status: 'PENDENTE',
          ativo: true,
          confirmadoEm: null,
          visualizadoEm: null,
          disparadoWhatsappEm: '2026-12-16T11:03:00Z',
        }}
        fuso="America/Sao_Paulo"
      />,
    );
    expect(screen.getByText('Enviada · Aguardando paciente')).toBeInTheDocument();
    expect(screen.getByText(/Enviada via WhatsApp em/i)).toBeInTheDocument();
  });

  it('abre WhatsApp sincronamente e dispara onMarcarEnviado sem chamar onReenviar quando pendente válido', async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const onMarcarEnviado = vi.fn();
    const onReenviar = vi.fn();
    const envioPendente = {
      ...ENVIO_CONFIRMADO,
      status: 'PENDENTE',
      ativo: true,
      confirmadoEm: null,
      visualizadoEm: null,
      disparadoWhatsappEm: null,
      expiraEm: new Date(Date.now() + 86400_000).toISOString(),
    };
    render(
      <OrientacaoEnvioCard
        envio={envioPendente}
        fuso="America/Sao_Paulo"
        onMarcarEnviado={onMarcarEnviado}
        onReenviar={onReenviar}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Enviar no WhatsApp/i }));
    expect(openSpy).toHaveBeenCalledWith(envioPendente.urlWhatsApp, '_blank', 'noopener,noreferrer');
    expect(onMarcarEnviado).toHaveBeenCalledWith(envioPendente);
    expect(onReenviar).not.toHaveBeenCalled();
    openSpy.mockRestore();
  });

  it('OrientacaoSecaoRecolhivel mostra botão rápido Enviar WhatsApp quando recolhida e pendente', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onMarcarEnviado = vi.fn();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const envioPendente = {
      ...ENVIO_CONFIRMADO,
      status: 'PENDENTE',
      ativo: true,
      confirmadoEm: null,
      visualizadoEm: null,
      disparadoWhatsappEm: null,
      expiraEm: new Date(Date.now() + 86400_000).toISOString(),
    };

    render(
      <OrientacaoSecaoRecolhivel
        envio={envioPendente}
        titulo="Orientações pós desta visita"
        expanded={false}
        onToggle={onToggle}
        onMarcarEnviado={onMarcarEnviado}
      />,
    );

    expect(screen.getByText('Orientações pós desta visita')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Enviar WhatsApp/i }));
    expect(openSpy).toHaveBeenCalledWith(envioPendente.urlWhatsApp, '_blank', 'noopener,noreferrer');
    expect(onMarcarEnviado).toHaveBeenCalledWith(envioPendente);
    await user.click(screen.getByRole('button', { name: /Ver orientações/i }));
    expect(onToggle).toHaveBeenCalled();
    openSpy.mockRestore();
  });

  it('OrientacaoProvaModal mostra todos os tópicos, IP e SHA-256 completo', () => {
    render(
      <OrientacaoProvaModal
        open
        envio={ENVIO_CONFIRMADO}
        pacienteNome="Maria Silva"
        fuso="America/Sao_Paulo"
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Não massagear o local')).toBeInTheDocument();
    expect(screen.getByText(ENVIO_CONFIRMADO.snapshotHash)).toBeInTheDocument();
  });

  it('OrientacaoRetificarModal permite adicionar tópico e confirmar nova versão', async () => {
    const user = userEvent.setup();
    const onConfirmar = vi.fn();
    render(
      <OrientacaoRetificarModal
        open
        blocosIniciais={ENVIO_CONFIRMADO.snapshot.blocos}
        pacienteNome="Maria Silva"
        onClose={vi.fn()}
        onConfirmar={onConfirmar}
      />,
    );

    const input = screen.getByPlaceholderText(/Adicionar novo cuidado/i);
    await user.type(input, 'Evitar exposição solar intensa');
    await user.click(screen.getByRole('button', { name: /Adicionar/i }));
    await user.click(screen.getByRole('button', { name: /Gerar nova versão/i }));

    expect(onConfirmar).toHaveBeenCalledWith([
      {
        procedimentoNome: 'Toxina Botulínica',
        itens: [
          'Não deitar por 4 horas',
          'Evitar exercícios por 24h',
          'Não massagear o local',
          'Evitar exposição solar intensa',
        ],
      },
    ]);
  });
});
