import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HOST_ANTIGO, aoMudarInstalacao, conviteDispensado, esquecerConviteFechado, fecharConvite, fecharFolhaIos,
  folhaIosAberta, iniciarEscutaInstalacao, instalarApp, modoInstalacao, reiniciarInstalacao,
} from '../../pwa/instalarApp.js'
import { avisoDoNavegador, midia, virarIphone } from './apoioInstalar.js'

describe('instalarApp (estado da instalação)', () => {
  beforeAll(() => { iniciarEscutaInstalacao() })
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); reiniciarInstalacao() })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); delete window.navigator.standalone })

  it('sem aviso do navegador e fora do iPhone não oferece nada', async () => {
    expect(modoInstalacao()).toBeNull()
    expect(await instalarApp()).toBe('indisponivel')
  })

  it('aviso do navegador: segura a barrinha dele, vira "nativo" e avisa quem escuta', () => {
    const ouvinte = vi.fn()
    const parar = aoMudarInstalacao(ouvinte)
    const e = avisoDoNavegador()
    window.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    expect(modoInstalacao()).toBe('nativo')
    expect(ouvinte).toHaveBeenCalled()
    parar()
  })

  it('instalar aceito: abre a janela do navegador uma vez e não oferece mais', async () => {
    const e = avisoDoNavegador('accepted')
    window.dispatchEvent(e)
    expect(await instalarApp()).toBe('instalado')
    expect(e.prompt).toHaveBeenCalledTimes(1)
    expect(modoInstalacao()).toBeNull()
    window.dispatchEvent(avisoDoNavegador())
    expect(modoInstalacao()).toBeNull()
  })

  it('instalar recusado: o aviso gasto some, e um aviso novo do navegador volta a oferecer', async () => {
    window.dispatchEvent(avisoDoNavegador('dismissed'))
    expect(await instalarApp()).toBe('recusado')
    expect(modoInstalacao()).toBeNull()
    window.dispatchEvent(avisoDoNavegador())
    expect(modoInstalacao()).toBe('nativo')
  })

  it('a janela do navegador falhou: devolve "indisponivel" sem estourar', async () => {
    const e = avisoDoNavegador()
    e.prompt = vi.fn(() => { throw new Error('gesto exigido') })
    window.dispatchEvent(e)
    expect(await instalarApp()).toBe('indisponivel')
  })

  it('o navegador avisou que instalou (appinstalled): não oferece mais', () => {
    window.dispatchEvent(avisoDoNavegador())
    window.dispatchEvent(new Event('appinstalled'))
    expect(modoInstalacao()).toBeNull()
  })

  it('aberto pelo ícone (standalone) não oferece, nem com aviso do navegador', () => {
    midia(['standalone'])
    window.dispatchEvent(avisoDoNavegador())
    expect(modoInstalacao()).toBeNull()
  })

  it('iPhone aberto pelo ícone (navigator.standalone) não oferece', () => {
    virarIphone()
    window.navigator.standalone = true
    expect(modoInstalacao()).toBeNull()
  })

  it('no endereço antigo não oferece', () => {
    window.dispatchEvent(avisoDoNavegador())
    expect(modoInstalacao(HOST_ANTIGO)).toBeNull()
    expect(modoInstalacao('esteli.com.br')).toBe('nativo')
  })

  it('iPhone: modo "ios"; instalar abre a folha de instruções e fechar a recolhe', async () => {
    virarIphone()
    expect(modoInstalacao()).toBe('ios')
    expect(await instalarApp()).toBe('ios')
    expect(folhaIosAberta()).toBe(true)
    fecharFolhaIos()
    expect(folhaIosAberta()).toBe(false)
    expect(modoInstalacao()).toBe('ios')
  })

  it('fechar sem a caixinha: some neste login e volta no próximo', () => {
    fecharConvite('u1')
    expect(conviteDispensado('u1')).toBe(true)
    reiniciarInstalacao() // F5 no mesmo login: continua fechado
    expect(conviteDispensado('u1')).toBe(true)
    esquecerConviteFechado() // saiu do sistema
    expect(conviteDispensado('u1')).toBe(false)
  })

  it('fechar com a caixinha: não volta nem depois de sair, e vale só para aquela pessoa', () => {
    fecharConvite('u1', { nuncaMais: true })
    esquecerConviteFechado()
    reiniciarInstalacao()
    expect(conviteDispensado('u1')).toBe(true)
    expect(conviteDispensado('u2')).toBe(false)
  })

  it('sem armazenamento no navegador, a escolha vale enquanto a página está aberta', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cheio') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('negado') })
    expect(conviteDispensado('u1')).toBe(false)
    fecharConvite('u1', { nuncaMais: true })
    expect(conviteDispensado('u1')).toBe(true)
  })
})
