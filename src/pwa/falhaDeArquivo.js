// Cada navegador diz de um jeito que um arquivo do sistema não veio (Chrome, Firefox, Safari e o CSS do Vite).
const FRASES = [
  'dynamically imported module',
  'Importing a module script failed',
  'Unable to preload CSS',
  'is not a valid JavaScript MIME type',
]

/** `true` se a mensagem é de arquivo que não baixou (internet, ou versão nova que tirou o arquivo antigo do ar). */
export function ehFalhaDeArquivo(mensagem) {
  return FRASES.some((frase) => String(mensagem ?? '').includes(frase))
}
