import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { Aviso, CampoSenha, PainelMarca, RegrasSenha } from './LoginForm.jsx';
import { erroDeNovaSenha, erroNoEndereco, regrasDaSenha } from './loginRegras.js';
import { CLASSE_ENVIAR, CLASSE_LINK } from './loginClasses.js';
import { caminhos } from '../../rotas/caminhos.js';

/**
 * Página pública do link "redefinir senha" (e-mail do Supabase Auth, entregue pelo Resend).
 * Montada pelo AppRoot ANTES do App: assim a sessão de recuperação que vem no link nunca abre o sistema.
 * O supabase-js (flowType implícito, detectSessionInUrl) lê o token do endereço sozinho; aqui só
 * esperamos a sessão, gravamos a nova senha e encerramos a sessão.
 */
export function RedefinirSenha() {
  // carregando | pronto | invalido | salvo
  const [estado, setEstado] = useState('carregando');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [visivel, setVisivel] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    if (erroNoEndereco(window.location.hash, window.location.search)) {
      setEstado('invalido');
      return undefined;
    }
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!vivo) return;
        const sessao = data?.session;
        if (sessao?.user) {
          setEmail(sessao.user.email || '');
          setEstado('pronto');
        } else {
          setEstado('invalido');
        }
      })
      .catch(() => {
        if (vivo) setEstado('invalido');
      });
    return () => {
      vivo = false;
    };
  }, []);

  const irParaEntrar = async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // sair é melhor-esforço; a página seguinte começa do login de qualquer jeito
    }
    window.location.assign(caminhos.entrar());
  };

  const salvar = async (e) => {
    e.preventDefault();
    setErro('');
    if (!regrasDaSenha(senha, email).every((r) => r.ok)) {
      setErro('A senha ainda não cumpre as regras abaixo dela.');
      return;
    }
    if (senha !== confirmar) {
      setErro('As duas senhas não são iguais.');
      return;
    }
    setSalvando(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: senha });
      if (error) {
        setErro(erroDeNovaSenha(error));
        return;
      }
      setSenha('');
      setConfirmar('');
      try {
        // Derruba as outras sessões abertas com a senha antiga.
        await supabase.auth.signOut({ scope: 'global' });
      } catch {
        // a senha já foi trocada; sair é melhor-esforço
      }
      setEstado('salvo');
    } catch (err) {
      setErro(erroDeNovaSenha(err));
    } finally {
      setSalvando(false);
    }
  };

  let corpo;
  if (estado === 'carregando') {
    corpo = (
      <div className="flex items-center gap-2 text-[15px] text-[#475569]" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        Conferindo o link…
      </div>
    );
  } else if (estado === 'invalido') {
    corpo = (
      <>
        <h1 className="mb-1.5 text-[28px] font-bold leading-tight tracking-tight text-[#0f172a]">Link vencido</h1>
        <p className="mb-6 text-[15px] text-[#475569]">
          Este link já foi usado ou passou dos 30 minutos. Peça um novo na tela de entrar, em “Esqueci minha senha”.
        </p>
        <button type="button" onClick={irParaEntrar} className={CLASSE_ENVIAR}>
          Pedir novo link
        </button>
      </>
    );
  } else if (estado === 'salvo') {
    corpo = (
      <>
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e6f7f5] text-[#0f766e]">
          <Check className="h-7 w-7" strokeWidth={2.5} aria-hidden />
        </div>
        <h1 className="mb-1.5 text-[28px] font-bold leading-tight tracking-tight text-[#0f172a]">Senha alterada</h1>
        <p className="mb-6 text-[15px] text-[#475569]">Entre com o seu e-mail e a nova senha.</p>
        <button type="button" onClick={irParaEntrar} className={CLASSE_ENVIAR}>
          Entrar
        </button>
      </>
    );
  } else {
    corpo = (
      <>
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e6f7f5] text-[#0f766e]">
          <KeyRound className="h-7 w-7" strokeWidth={2} aria-hidden />
        </div>
        <h1 className="mb-1.5 text-[28px] font-bold leading-tight tracking-tight text-[#0f172a]">Crie uma nova senha</h1>
        <p className="mb-6 text-[15px] text-[#475569]">
          Para a conta <b className="break-all text-[#0f172a]">{email}</b>.
        </p>
        {erro ? <Aviso>{erro}</Aviso> : null}
        <form onSubmit={salvar} className="space-y-4" noValidate>
          <div>
            <CampoSenha
              id="nova-senha"
              rotulo="Nova senha"
              visivel={visivel}
              aoAlternar={() => setVisivel((v) => !v)}
              desabilitado={salvando}
              autoComplete="new-password"
              value={senha}
              onChange={(ev) => setSenha(ev.target.value)}
            />
            <RegrasSenha senha={senha} email={email} />
          </div>
          <CampoSenha
            id="confirmar-senha"
            rotulo="Repita a nova senha"
            visivel={visivel}
            aoAlternar={() => setVisivel((v) => !v)}
            desabilitado={salvando}
            autoComplete="new-password"
            value={confirmar}
            onChange={(ev) => setConfirmar(ev.target.value)}
          />
          <button type="submit" disabled={salvando} className={CLASSE_ENVIAR}>
            {salvando ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
            {salvando ? 'Salvando…' : 'Salvar nova senha'}
          </button>
        </form>
        <button type="button" onClick={irParaEntrar} disabled={salvando} className={`mt-6 flex items-center gap-1.5 text-[14px] ${CLASSE_LINK}`}>
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} aria-hidden />
          Voltar para entrar
        </button>
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-[44fr_56fr]">
      <PainelMarca />
      <main className="flex flex-1 flex-col px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col sm:justify-center">{corpo}</div>
      </main>
    </div>
  );
}
