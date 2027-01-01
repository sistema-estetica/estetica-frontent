import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ProfileHero } from './ProfileHero.jsx';

vi.mock('../../hooks/usePatientProfilePhotoSrc.js', () => ({
  usePatientProfilePhotoSrc: () => ({ src: null, loading: false }),
}));
vi.mock('../hooks/useFusoClinica', () => ({
  useFusoClinica: () => ({ fuso: 'America/Sao_Paulo', pronto: true, recarregarFuso: () => {} }),
}));

it.each([[true, 1], [false, 0]])('podeAgendar=%s mostra %i botão Agendar', (podeAgendar, total) => {
  render(
    <ProfileHero
      patient={{ id: 'p1', nome: 'Maria Teste' }}
      getPatientInitials={() => 'MT'}
      isPerfilAtivo
      podeAgendar={podeAgendar}
    />,
  );
  expect(screen.queryAllByRole('button', { name: 'Agendar' })).toHaveLength(total);
});
