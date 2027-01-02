import { supabase } from "../../lib/supabaseClient";

// Confirma quem está na tela: a permissão de inativar ou excluir quem confere é o servidor.
// 'ok' | 'errada' | 'limite' (muitas tentativas) | 'falha' (rede ou serviço de login fora)
// | 'indisponivel' (sem supabase, sem sessão ou sem e-mail). Só 'errada' culpa a senha.
export async function conferirSenha(senha) {
  try {
    if (!supabase?.auth) return "indisponivel";
    const { data } = await supabase.auth.getSession();
    const email = data?.session?.user?.email;
    if (!email) return "indisponivel";
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: senha,
    });
    if (!error) return "ok";
    if (error.code === "invalid_credentials") return "errada";
    return error.status === 429 ? "limite" : "falha";
  } catch {
    return "falha";
  }
}

const FRASES = {
  errada: "Senha incorreta. Verifique e tente novamente.",
  limite:
    "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
  falha:
    "Não foi possível conferir sua senha agora. Verifique a internet e tente de novo.",
  indisponivel:
    "Não foi possível conferir sua senha. Entre de novo e tente outra vez.",
};

/** Frase para a pessoa; vazia quando a senha confere. */
export const erroDaConferencia = (resultado) =>
  resultado === "ok" ? "" : FRASES[resultado] || FRASES.falha;

export async function conferirSenhaAtual(senha) {
  return (await conferirSenha(senha)) === "ok";
}
