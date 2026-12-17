let selo = null
const ouvintes = new Set()
export function definirSelo(fn) { selo = fn; ouvintes.forEach((cb) => cb()) }
export function lerSelo() { return selo }
export function aoMudarSelo(cb) { ouvintes.add(cb); return () => { ouvintes.delete(cb) } }

// A faixa de atualização está na tela? O convite de instalar espera ela sair.
let faixa = false
const ouvintesFaixa = new Set()
export function definirFaixaAtualizacao(v) { if (faixa !== v) { faixa = v; ouvintesFaixa.forEach((cb) => cb()) } }
export function lerFaixaAtualizacao() { return faixa }
export function aoMudarFaixaAtualizacao(cb) { ouvintesFaixa.add(cb); return () => { ouvintesFaixa.delete(cb) } }
