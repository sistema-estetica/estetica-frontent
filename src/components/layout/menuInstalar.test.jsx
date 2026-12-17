import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { Sidebar } from './Sidebar.jsx';
import { MobileNavigation } from './MobileNavigation.jsx';
import { iniciarEscutaInstalacao, reiniciarInstalacao } from '../../pwa/instalarApp.js';
import { avisoDoNavegador } from '../../test/pwa/apoioInstalar.js';

const media = vi.hoisted(() => ({ mode: 'desktop' }));
vi.mock('../../hooks/usePapel', async (orig) => ({
  ...(await orig()),
  usePapel: () => ({ canSeeConfig: true, canSeeConfigEquipe: true, canSeeConfigAuditoria: true }),
}));
vi.mock('../../hooks/useMediaQuery', () => ({
  useMediaQuery: (query) => (media.mode === 'desktop'
    ? query === '(min-width: 1024px)'
    : query === '(min-width: 768px) and (max-width: 1023px)'),
}));

const chegar = () => { const e = avisoDoNavegador(); act(() => { window.dispatchEvent(e); }); return e; };
// "Instalar o app" vem logo antes do "Sair do Sistema", no mesmo bloco.
const logoAntesDoSair = (instalar, sair) => instalar.nextElementSibling === sair && instalar.parentElement === sair.parentElement;

describe('Menu: item "Instalar o app"', () => {
  beforeAll(() => { iniciarEscutaInstalacao(); });
  beforeEach(() => { localStorage.clear(); reiniciarInstalacao(); media.mode = 'desktop'; });

  it('menu lateral aberto: sem aviso do navegador não existe; com aviso, fica acima do Sair', () => {
    render(<Sidebar activeView="pacientes" irParaTela={() => {}} handleLogout={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Instalar o app' })).toBeNull();
    chegar();
    const instalar = screen.getByRole('button', { name: 'Instalar o app' });
    expect(logoAntesDoSair(instalar, screen.getByRole('button', { name: 'Sair do Sistema' }))).toBe(true);
  });

  it('menu lateral recolhido (tablet): ícone acima do Sair', () => {
    media.mode = 'tablet';
    render(<Sidebar activeView="pacientes" irParaTela={() => {}} handleLogout={() => {}} />);
    chegar();
    const instalar = screen.getByRole('button', { name: 'Instalar o app' });
    expect(logoAntesDoSair(instalar, screen.getByTitle('Sair do Sistema'))).toBe(true);
  });

  it('celular: o item fica na gaveta do Menu, acima do Sair, e tocar abre a instalação e fecha a gaveta', async () => {
    render(<MobileNavigation activeView="pacientes" irParaTela={() => {}} onLogout={() => {}} />);
    const e = chegar();
    fireEvent.click(await screen.findByRole('button', { name: 'Menu' }));
    const gaveta = await screen.findByRole('dialog');
    const instalar = within(gaveta).getByRole('button', { name: 'Instalar o app' });
    expect(logoAntesDoSair(instalar, within(gaveta).getByRole('button', { name: 'Sair do Sistema' }))).toBe(true);
    await act(async () => { fireEvent.click(instalar); });
    expect(e.prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
