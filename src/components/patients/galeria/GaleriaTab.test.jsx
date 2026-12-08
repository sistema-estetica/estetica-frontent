import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

vi.mock('./FotoGaleria.jsx', () => ({ FotoGaleria: ({ foto }) => <span data-testid="foto">{foto.id}</span> }));

const { GaleriaTab } = await import('./GaleriaTab.jsx');

const itens = [
  { id: 'a', serverId: 'a', categoria: 'antes', dataReferencia: '2026-11-01', nomeProcedimento: 'Toxina' },
  { id: 'd', serverId: 'd', categoria: 'depois', dataReferencia: '2026-11-20', nomeProcedimento: 'Toxina' },
  { id: 'm', serverId: 'm', categoria: 'mapa', dataReferencia: '2026-11-01', nomeProcedimento: 'Toxina' },
];

const montar = (props = {}) =>
  render(
    <GaleriaTab
      pacienteId="p"
      nomePaciente="Ana"
      itens={itens}
      fuso="America/Sao_Paulo"
      hojeIso="2026-12-08"
      clinica={{ nome: 'Clínica Teste' }}
      {...props}
    />,
  );

describe('GaleriaTab', () => {
  it('mostra todas as fotos e filtra pelo momento', () => {
    montar();
    const naGrade = () => screen.queryAllByRole('button', { name: /· Toxina ·/ }).map((b) => b.textContent);
    expect(naGrade()).toHaveLength(3);
    fireEvent.click(within(screen.getByRole('group', { name: 'Momento da foto' })).getByRole('button', { name: /^Antes/ }));
    expect(naGrade().join()).toContain('a');
    expect(naGrade().join()).not.toContain('d');
  });

  it('sem fotos mostra o vazio', () => {
    montar({ itens: [] });
    expect(screen.queryAllByTestId('foto')).toHaveLength(0);
    expect(screen.getByText(/nenhuma foto/i)).toBeInTheDocument();
  });

  it('abre a foto em tela cheia ao tocar', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Depois · Toxina/ }));
    expect(screen.getByRole('dialog', { name: 'Foto da galeria' })).toBeInTheDocument();
  });
});
