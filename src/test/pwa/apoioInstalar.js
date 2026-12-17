import { vi } from 'vitest'

/** Aviso do navegador de que dá para instalar (Chrome, Edge, Samsung). */
export function avisoDoNavegador(outcome = 'accepted') {
  const e = new Event('beforeinstallprompt', { cancelable: true })
  e.prompt = vi.fn()
  e.userChoice = Promise.resolve({ outcome })
  return e
}

export const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1'
export const virarIphone = () => vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(UA_IPHONE)
export const midia = (verdadeiras) => vi.stubGlobal('matchMedia', (q) => ({ matches: verdadeiras.some((v) => q.includes(v)), addEventListener() {}, removeEventListener() {} }))
