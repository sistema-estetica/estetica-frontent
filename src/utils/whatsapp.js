export const AVISO_WHATSAPP_BLOQUEADO =
  'O navegador não deixou abrir o WhatsApp. Toque em enviar de novo ou libere os pop-ups deste site.';

/** App instalado no iPhone/iPad: lá o `window.open` não devolve a janela, mesmo quando abre. */
const appNoIphone = () => typeof navigator !== 'undefined' && navigator.standalone === true;

/**
 * Abre o link do WhatsApp. Chamar direto do toque; depois de uma espera, usar `reservarWhatsApp`.
 * @param {string} url link wa.me completo
 * @returns {boolean} `false` quando o navegador bloqueou: nada foi aberto e nada pode ser dado como enviado.
 */
export function abrirWhatsApp(url) {
  if (!url || typeof url !== 'string') {
    throw new Error('URL do WhatsApp inválida');
  }
  if (appNoIphone()) {
    if (navigator.userActivation?.isActive === false) return false;
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  // sem "noopener": com ele o navegador devolve sempre null e o bloqueio fica invisível
  const janela = window.open(url, '_blank');
  if (!janela) return false;
  soltar(janela);
  return true;
}

/**
 * Para quando o link ainda vai ser pedido ao servidor: abre a aba no toque (depois da espera o
 * navegador bloqueia) e leva ao WhatsApp quando o link chegar.
 * @returns {{ abrir: (url: string) => boolean, desistir: () => void }}
 */
export function reservarWhatsApp() {
  if (appNoIphone()) return { abrir: abrirWhatsApp, desistir: () => {} };
  const janela = window.open('', '_blank');
  if (janela) {
    soltar(janela);
    try {
      janela.document.body.textContent = 'Abrindo o WhatsApp…';
    } catch {
      /* só um recado enquanto espera */
    }
  }
  return {
    abrir(url) {
      if (!janela || janela.closed || !url) return false;
      janela.location.replace(url);
      return true;
    },
    desistir() {
      janela?.close();
    },
  };
}

function soltar(janela) {
  try {
    janela.opener = null;
  } catch {
    /* a aba já saiu do nosso domínio */
  }
}
