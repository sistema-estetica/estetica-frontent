import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../hooks/useAgoraDaClinica.js', () => ({
  useAgoraDaClinica: () => ({ agoraMs: Date.parse('2026-12-08T12:00:00Z'), fuso: 'America/Sao_Paulo' }),
}));

import { PlanoProtocoloResumo } from './PlanoProtocoloResumo.jsx';

const ret = (statusCodigo, agendaId, dataAgendamento = '2026-12-15') => ({
  agendaId,
  statusCodigo,
  dataAgendamento,
  horaInicio: '06:00',
  tipoProcedimentoCodigo: 'retorno',
});

function contagem(rotulo) {
  const el = screen.getByText(rotulo, { exact: false, selector: 'span, div, p' });
  return Number(el.querySelector('b')?.textContent ?? el.textContent.match(/\d+/)?.[0]);
}

describe('PlanoProtocoloResumo · retornos contam na barra do plano', () => {
  it('caso do Johnn: Toxina feita + Labial agendado com retorno agendado = 1 realizado, 2 agendados', () => {
    render(
      <PlanoProtocoloResumo
        plano={{ statusCodigo: 'ativo', criadoEm: '2026-10-26T12:00:00Z' }}
        itens={[
          { id: 'a', statusItem: 'finalizado', sessoes: [] },
          {
            id: 'b',
            statusItem: 'agendado',
            sessaoAtiva: { dataAgendamento: '2026-12-10' },
            sessoes: [ret('pendente', 'r1')],
          },
        ]}
      />,
    );
    expect(contagem('realizados')).toBe(1);
    expect(contagem('agendados')).toBe(2);
    expect(contagem('sem data')).toBe(0);
  });

  it('retorno realizado conta como realizado; cancelado/reagendado/falta ficam fora', () => {
    render(
      <PlanoProtocoloResumo
        plano={{ statusCodigo: 'ativo' }}
        itens={[
          {
            id: 'a',
            statusItem: 'finalizado',
            sessoes: [ret('realizado', 'r1'), ret('cancelado', 'r2'), ret('reagendado', 'r3'), ret('falta', 'r4')],
          },
        ]}
      />,
    );
    expect(contagem('realizados')).toBe(2);
    expect(contagem('agendados')).toBe(0);
  });
});
