import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlanoVisitasTimeline } from './PlanoVisitasTimeline.jsx';
import { PlanoItemCard } from './PlanoItemCard.jsx';

vi.mock('../hooks/useFusoClinica.js', () => ({
  useFusoClinica: () => ({ fuso: 'America/Sao_Paulo' }),
}));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ hojeIso: '2026-12-20', fuso: 'America/Sao_Paulo' }),
}));
vi.mock('../patients/galeria/GaleriaMapaThumb.jsx', () => ({
  GaleriaMapaThumb: () => <div data-testid="galeria-mapa-thumb" />,
}));

describe('PlanoVisitasTimeline — contador "Nª vez"', () => {
  it('Biópsia de Pele feita pela 1ª vez exibe "1ª vez" (nunca "2ª vez")', () => {
    const plano = {
      id: 'plano-1',
      titulo: 'Plano Bio',
      statusCodigo: 'ativo',
      itens: [
        {
          id: 'it-bio-1',
          catalogoProcedimentoSaudeId: 'cat-bio',
          catalogoNome: 'Biópsia de Pele',
          statusItem: 'finalizado',
          dataRealizacao: '2026-12-20',
          horaRealizacao: '2026-12-20T17:52:00Z',
          procedimentoFeitoId: 'pf-bio-1',
          valorOrcado: 450,
          sessaoRealizada: {
            procedimentoFeitoId: 'pf-bio-1',
            dataAgendamento: '2026-12-20',
            horaInicio: '2026-12-20T17:52:00Z',
          },
        },
      ],
    };
    const procedimentosFeitos = [
      {
        id: 'pf-bio-1',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Finalizado',
        horaFim: '2026-12-20T17:52:00Z',
      },
    ];

    render(
      <PlanoVisitasTimeline
        plano={plano}
        procedimentosFeitos={procedimentosFeitos}
        fotosDoPlano={[]}
      />,
    );

    expect(screen.getByText('1ª vez')).not.toBeNull();
    expect(screen.queryByText('2ª vez')).toBeNull();
  });

  it('2 execuções exibem "1ª vez" e "2ª vez" e retorno não conta nem exibe "·" / "Nª vez"', () => {
    const plano = {
      id: 'plano-2',
      titulo: 'Plano Completo',
      statusCodigo: 'ativo',
      itens: [
        {
          id: 'it-bio-1',
          catalogoProcedimentoSaudeId: 'cat-bio',
          catalogoNome: 'Biópsia de Pele',
          statusItem: 'finalizado',
          dataRealizacao: '2026-10-01',
          horaRealizacao: '2026-10-01T13:00:00Z',
          procedimentoFeitoId: 'pf-bio-1',
          valorOrcado: 450,
          sessaoRealizada: {
            procedimentoFeitoId: 'pf-bio-1',
            dataAgendamento: '2026-10-01',
            horaInicio: '2026-10-01T13:00:00Z',
          },
          sessaoRetornoAtiva: {
            agendaId: 'ag-ret-1',
            dataAgendamento: '2026-10-15',
            horaInicio: '10:00',
            statusCodigo: 'agendado',
          },
        },
        {
          id: 'it-bio-2',
          catalogoProcedimentoSaudeId: 'cat-bio',
          catalogoNome: 'Biópsia de Pele',
          statusItem: 'finalizado',
          dataRealizacao: '2026-12-20',
          horaRealizacao: '2026-12-20T17:52:00Z',
          procedimentoFeitoId: 'pf-bio-2',
          valorOrcado: 450,
          sessaoRealizada: {
            procedimentoFeitoId: 'pf-bio-2',
            dataAgendamento: '2026-12-20',
            horaInicio: '2026-12-20T17:52:00Z',
          },
        },
      ],
    };
    const procedimentosFeitos = [
      {
        id: 'pf-bio-1',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Finalizado',
        horaFim: '2026-10-01T13:00:00Z',
      },
      {
        id: 'pf-bio-ret',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        isRetoque: true,
        procedimentoFeitoOrigemId: 'pf-bio-1',
        statusNome: 'Finalizado',
        horaFim: '2026-10-15T13:00:00Z',
      },
      {
        id: 'pf-bio-2',
        catalogoProcedimentoSaudeId: 'cat-bio',
        procedimentoNome: 'Biópsia de Pele',
        statusNome: 'Finalizado',
        horaFim: '2026-12-20T17:52:00Z',
      },
    ];

    render(
      <PlanoVisitasTimeline
        plano={plano}
        procedimentosFeitos={procedimentosFeitos}
        fotosDoPlano={[]}
      />,
    );

    expect(screen.getAllByText('1ª vez')).toHaveLength(1);
    expect(screen.getAllByText('2ª vez')).toHaveLength(1);
    expect(screen.queryByText('3ª vez')).toBeNull();
  });

  it('card de retorno com termo pendente não renderiza separador "·" órfão nem "Nª vez"', () => {
    const retornoItem = {
      id: 'it-bio-1_retorno',
      catalogoNome: 'Retorno Clínico · Biópsia de Pele',
      isRetorno: true,
      statusItem: 'agendado',
      sessaoAtiva: { dataAgendamento: '2026-12-22', horaInicio: '10:00' },
    };

    const { container } = render(
      <PlanoItemCard
        item={retornoItem}
        plano={{ id: 'p1', titulo: 'Plano', statusCodigo: 'ativo' }}
        numeroVez={null}
        temTermoPendente={true}
      />,
    );

    expect(screen.queryByText(/vez/)).toBeNull();
    const termo = screen.getByText('termo pendente');
    const metadados = termo.parentElement;
    // Apenas o separador antes de "termo pendente" (sem separador órfão logo após o status)
    const separadores = Array.from(metadados.children).filter((el) => el.textContent === '·');
    expect(separadores).toHaveLength(1);
    expect(container.textContent).not.toContain('· ·');
  });

  it('mantém fallback legado com vezesFeitas quando numeroVez é undefined', () => {
    const { rerender } = render(
      <PlanoItemCard
        item={{ id: 'it-1', catalogoNome: 'Toxina', statusItem: 'pendente' }}
        plano={{ id: 'p1', statusCodigo: 'ativo' }}
        vezesFeitas={0}
      />,
    );
    expect(screen.getByText('1ª vez')).not.toBeNull();

    rerender(
      <PlanoItemCard
        item={{ id: 'it-1', catalogoNome: 'Toxina', statusItem: 'pendente' }}
        plano={{ id: 'p1', statusCodigo: 'ativo' }}
        vezesFeitas={2}
      />,
    );
    expect(screen.getByText('3ª vez')).not.toBeNull();
  });
});
