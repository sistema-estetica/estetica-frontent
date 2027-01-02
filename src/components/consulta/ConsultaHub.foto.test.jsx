import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { limparAmbienteSnapshot, prepararAmbienteSnapshot } from '../../test/snapshotConsulta.jsx';
import { pacienteFixo } from '../../test/fixtures/consultaFixtures.js';
import { ConsultaHub } from './ConsultaHub.jsx';

vi.mock('../../services/api.js', async (importOriginal) => {
  const { apiVazia } = await import('../../test/snapshotConsulta.jsx');
  return apiVazia(await importOriginal());
});
vi.mock('../../contexts/OrgContext', async (importOriginal) => {
  const { orgComTodasPermissoes } = await import('../../test/snapshotConsulta.jsx');
  const { PERMISSOES } = await import('../../constants/permissoes.js');
  return orgComTodasPermissoes(await importOriginal(), Object.values(PERMISSOES));
});

beforeEach(prepararAmbienteSnapshot);
afterEach(() => {
  cleanup();
  limparAmbienteSnapshot();
});

it('cabeçalho mostra a foto do paciente quando existe', () => {
  const foto = 'data:image/png;base64,AAAA';
  render(<ConsultaHub paciente={{ ...pacienteFixo, fotoPerfilUrl: foto }} onSelectModule={() => {}} />);
  expect(screen.getByRole('img', { name: `Foto de ${pacienteFixo.nome}` }).getAttribute('src')).toBe(foto);
});
