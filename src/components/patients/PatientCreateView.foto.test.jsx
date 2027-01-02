import React from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ form: null, converter: vi.fn(), erro: vi.fn() }));
vi.mock('./PatientForm.jsx', () => ({ PatientForm: (p) => { m.form = p; return null; } }));
vi.mock('../../hooks/usePapel', () => ({ usePapel: () => ({ canCreatePacientes: true }) }));
vi.mock('../hooks/useAgoraDaClinica.js', () => ({ useAgoraDaClinica: () => ({ fuso: 'America/Sao_Paulo', hojeIso: '2026-11-27' }) }));
vi.mock('../../contexts/useToast.js', () => ({ useToast: () => ({ error: m.erro, success: () => {} }) }));
vi.mock('../../utils/imageUtils.js', () => ({ convertToWebP: m.converter }));
vi.mock('../../utils/imageUtils', () => ({ convertToWebP: m.converter }));

import { PatientCreateView } from './PatientCreateView.jsx';

const foto = (nome) => ({ target: { value: nome, files: [new File(['x'], nome, { type: 'image/png' })] } });

describe('foto no cadastro do paciente', () => {
  beforeEach(() => {
    m.erro.mockReset();
    m.converter.mockReset();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    render(<PatientCreateView rota={{}} voltarParaLista={() => {}} />);
  });

  it('Salvar espera a foto ficar pronta', async () => {
    let soltar;
    m.converter.mockReturnValue(new Promise((r) => { soltar = r; }));
    await act(async () => { m.form.onFotoChange(foto('a.png')); });
    expect(m.form.preparandoFoto).toBe(true);
    await act(async () => { soltar(new File(['y'], 'a.webp')); });
    expect(m.form.preparandoFoto).toBe(false);
  });

  it('imagem que não converte avisa e sai da prévia', async () => {
    m.converter.mockRejectedValue(new Error('ruim'));
    await act(async () => { m.form.onFotoChange(foto('a.png')); });
    expect(m.erro).toHaveBeenCalledWith('Não foi possível usar esta imagem. Escolha outra foto.');
    expect(m.form.fotoPerfilPreview).toBeNull();
    expect(m.form.preparandoFoto).toBe(false);
  });
});
