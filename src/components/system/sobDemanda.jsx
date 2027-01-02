import React, { Suspense, use } from 'react';
import { LimiteDaTela } from './LimiteDaTela.jsx';

/** Espera antes de cada nova tentativa de baixar uma tela (a internet piscou). */
const ESPERAS_MS = [700, 2000];
const registradas = [];

async function baixar(carregar, esperas) {
  for (let i = 0; ; i += 1) {
    try {
      return await carregar();
    } catch (erro) {
      if (i >= esperas.length) throw erro;
      await new Promise((resolve) => setTimeout(resolve, esperas[i]));
    }
  }
}

const CARREGANDO = (
  <div role="status" className="flex flex-1 items-center justify-center py-16">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#00a88e] border-t-transparent" />
    <span className="sr-only">Carregando...</span>
  </div>
);

/**
 * Tela em arquivo próprio, baixada quando é aberta. Cada uma tem o seu limite de erro: se o arquivo não vier ou a
 * tela quebrar, só ela mostra o aviso; o resto do sistema, e o que já foi preenchido, continua como estava.
 *
 * @param {() => Promise<React.ComponentType>} carregar
 * @param {{ sobreposta?: boolean, esperasMs?: number[] }} [opcoes] `sobreposta`: a tela cobre o sistema inteiro
 *   (o aviso também precisa cobrir, e ter como fechar pelo `onClose` da tela).
 */
export function sobDemanda(carregar, { sobreposta = false, esperasMs = ESPERAS_MS } = {}) {
  let Tela = null;
  let promessa = null;
  let falhou = false;

  const obter = () => {
    if (!promessa) {
      falhou = false;
      promessa = baixar(carregar, esperasMs).then(
        (componente) => {
          Tela = componente;
          return componente;
        },
        (erro) => {
          falhou = true;
          throw erro;
        },
      );
      promessa.catch(() => {});
    }
    return promessa;
  };
  /** A falha fica guardada até alguém pedir de novo: sem isso o React tentaria sem parar. */
  const pedirDeNovo = () => {
    if (falhou) promessa = null;
  };

  function Conteudo(props) {
    const Pronta = Tela ?? use(obter());
    // eslint-disable-next-line react-hooks/static-components -- guardado fora do desenho: é sempre o mesmo componente
    return <Pronta {...props} />;
  }

  function TelaSobDemanda(props) {
    return (
      <LimiteDaTela aoTentarDeNovo={pedirDeNovo} sobreposta={sobreposta} aoFechar={props.onClose}>
        <Suspense fallback={sobreposta ? null : CARREGANDO}>
          <Conteudo {...props} />
        </Suspense>
      </LimiteDaTela>
    );
  }

  registradas.push(() => {
    pedirDeNovo();
    return obter();
  });
  return TelaSobDemanda;
}

/** Baixa um arquivo avulso (ex.: gerador de PDF) junto com as telas em `baixarTudo`. */
export function baixarJunto(carregar) {
  registradas.push(carregar);
}

/** Baixa o que falta, uma coisa por vez. Falha aqui não aparece: a tela tenta de novo quando for aberta. */
export async function baixarTudo() {
  for (const baixarUma of registradas) {
    try {
      await baixarUma();
    } catch {
      // sem aviso
    }
  }
}
