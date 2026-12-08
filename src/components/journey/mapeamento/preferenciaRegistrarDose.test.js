import { describe, it, expect, beforeEach } from 'vitest';
import { lerRegistrarDose, salvarRegistrarDose, MAPA_REGISTRAR_DOSE_KEY } from './preferenciaRegistrarDose.js';
import { normalizarDose, formatQuantidadeEtiqueta } from '../../../constants/mapeamentoMarcador.js';
import { mapLocalPontoToApi } from '../../../utils/procedimentoMapaPayload.js';

describe('preferência "Registrar dose"', () => {
  beforeEach(() => localStorage.clear());

  it('padrão é ligada', () => {
    expect(lerRegistrarDose()).toBe(true);
  });

  it('guarda desligada e ligada no navegador', () => {
    salvarRegistrarDose(false);
    expect(localStorage.getItem(MAPA_REGISTRAR_DOSE_KEY)).toBe('0');
    expect(lerRegistrarDose()).toBe(false);
    salvarRegistrarDose(true);
    expect(lerRegistrarDose()).toBe(true);
  });
});

describe('ponto sem dose', () => {
  it('normalizarDose: vazio, zero e inválido viram null; positivo passa', () => {
    expect(normalizarDose(null)).toBeNull();
    expect(normalizarDose(undefined)).toBeNull();
    expect(normalizarDose('')).toBeNull();
    expect(normalizarDose(0)).toBeNull();
    expect(normalizarDose('abc')).toBeNull();
    expect(normalizarDose('1.5')).toBe(1.5);
  });

  it('etiqueta mostra "sem dose"', () => {
    expect(formatQuantidadeEtiqueta(null, 'ml')).toBe('sem dose');
    expect(formatQuantidadeEtiqueta(2, 'ml')).toBe('2 ml');
  });

  it('payload para o servidor manda quantidade null, não 0', () => {
    expect(mapLocalPontoToApi({ posX: 1, posY: 2, quantidade: null }).quantidade).toBeNull();
    expect(mapLocalPontoToApi({ posX: 1, posY: 2, quantidade: 3 }).quantidade).toBe(3);
  });
});
