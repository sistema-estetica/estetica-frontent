import React from 'react';
import { estaTravado } from '../../pwa/travaAtualizacao.js';
import { ehFalhaDeArquivo } from '../../pwa/falhaDeArquivo.js';

const TEXTOS = {
  arquivo: {
    titulo: 'Esta tela não carregou',
    explicacao: 'A internet pode ter caído, ou saiu uma versão nova do sistema. O que você já preencheu continua aqui.',
  },
  erro: {
    titulo: 'Esta tela encontrou um erro',
    explicacao: 'O resto do sistema continua funcionando. Tente abrir de novo.',
  },
};
const BOTAO = 'min-h-[44px] rounded-xl px-4 text-[14px] font-bold transition-colors';

/** Segura o erro de uma tela só. O limite geral (ErrorBoundary) fica para quando o sistema inteiro cai. */
export class LimiteDaTela extends React.Component {
  state = { erro: null, vezes: 0 };

  static getDerivedStateFromError(erro) {
    return { erro: erro ?? new Error('Erro sem detalhe') };
  }

  componentDidCatch(erro) {
    console.error('Erro em uma tela:', erro);
  }

  tentarDeNovo = () => {
    this.props.aoTentarDeNovo?.();
    this.setState((s) => ({ erro: null, vezes: s.vezes + 1 }));
  };

  render() {
    const { erro, vezes } = this.state;
    if (!erro) return this.props.children;
    const { titulo, explicacao } = TEXTOS[ehFalhaDeArquivo(erro?.message) ? 'arquivo' : 'erro'];
    const { sobreposta, aoFechar } = this.props;
    const aviso = (
      <div role="alert" className="mx-auto my-6 w-full max-w-[480px] rounded-2xl border border-app-border bg-white p-6 text-center">
        <h2 className="text-[17px] font-bold text-[#0f172a]">{titulo}</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">{explicacao}</p>
        {vezes > 0 && estaTravado() ? (
          <p className="mt-2 text-[13px] font-semibold text-[#92400e]">
            Há algo aberto que ainda não foi salvo. Salve antes de atualizar a página.
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={this.tentarDeNovo} className={`${BOTAO} bg-[#00a88e] text-white hover:bg-[#00967f]`}>
            Tentar de novo
          </button>
          {vezes > 0 ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={`${BOTAO} border border-app-border bg-white text-[#475569] hover:bg-app-nav-hover`}
            >
              Atualizar a página
            </button>
          ) : null}
          {sobreposta && aoFechar ? (
            <button
              type="button"
              onClick={() => aoFechar()}
              className={`${BOTAO} border border-app-border bg-white text-[#475569] hover:bg-app-nav-hover`}
            >
              Fechar
            </button>
          ) : null}
        </div>
      </div>
    );
    if (!sobreposta) return aviso;
    return <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/50 p-4">{aviso}</div>;
  }
}
