import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrirWhatsApp, reservarWhatsApp } from './whatsapp.js';
import { copiarTexto } from './copiarTexto.js';

const URL_WA = 'https://wa.me/5511988887777?text=oi';
const navegador = (chave, value) => Object.defineProperty(navigator, chave, { value, configurable: true });

afterEach(() => {
  vi.restoreAllMocks();
  delete navigator.standalone;
  delete navigator.userActivation;
  delete navigator.clipboard;
  delete document.execCommand;
});

describe('abrirWhatsApp', () => {
  it('devolve false quando o navegador bloqueia e true quando abre, sem deixar a aba mexer na nossa', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(abrirWhatsApp(URL_WA)).toBe(false);
    const aba = { opener: window };
    open.mockReturnValue(aba);
    expect(abrirWhatsApp(URL_WA)).toBe(true);
    expect(aba.opener).toBeNull();
  });

  it('app instalado no iPhone: o retorno vazio não é bloqueio; sem toque recente, não abre', () => {
    navegador('standalone', true);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(abrirWhatsApp(URL_WA)).toBe(true);
    navegador('userActivation', { isActive: false });
    expect(abrirWhatsApp(URL_WA)).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('reservarWhatsApp', () => {
  it('abre a aba no toque e só depois leva ao WhatsApp', () => {
    const aba = { document: { body: {} }, location: { replace: vi.fn() }, close: vi.fn(), closed: false };
    const open = vi.spyOn(window, 'open').mockReturnValue(aba);
    const reserva = reservarWhatsApp();
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(reserva.abrir(URL_WA)).toBe(true);
    expect(aba.location.replace).toHaveBeenCalledWith(URL_WA);
    reserva.desistir();
    expect(aba.close).toHaveBeenCalled();
  });

  it('bloqueada ou fechada antes da hora: false', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(reservarWhatsApp().abrir(URL_WA)).toBe(false);
    open.mockReturnValue({ document: { body: {} }, closed: true });
    expect(reservarWhatsApp().abrir(URL_WA)).toBe(false);
  });
});

describe('copiarTexto', () => {
  it('sem área de transferência e sem plano B: false', async () => {
    navegador('clipboard', undefined);
    expect(await copiarTexto('oi')).toBe(false);
  });

  it('sem HTTPS usa o plano B e responde o que ele respondeu', async () => {
    navegador('clipboard', undefined);
    document.execCommand = vi.fn(() => true);
    expect(await copiarTexto('oi')).toBe(true);
    document.execCommand = vi.fn(() => false);
    expect(await copiarTexto('oi')).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });
});
