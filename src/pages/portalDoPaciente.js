// Links que o paciente abre sem login. Cada página é um arquivo próprio: no 4G baixa só o que vai usar.
const PAGINAS = [
  ['/c/', () => import('../components/agenda/ConfirmacaoPublicaPage.jsx').then((m) => m.ConfirmacaoPublicaPage)],
  ['/anamnese', () => import('./AnamnesePublica/AnamnesePage.jsx').then((m) => m.AnamnesePage)],
  ['/assinar', () => import('./PublicSignature/PublicSignatureFlow.jsx').then((m) => m.PublicSignatureFlow)],
  ['/orientacoes/', () => import('./OrientacoesPublicas/OrientacoesPublicasPage.jsx').then((m) => m.OrientacoesPublicasPage)],
];

/** Função que carrega a página do paciente daquele endereço, ou null se o endereço é do sistema. */
export function carregadorDoPortal(pathname) {
  const achada = PAGINAS.find(([prefixo]) => String(pathname).startsWith(prefixo));
  return achada ? achada[1] : null;
}
