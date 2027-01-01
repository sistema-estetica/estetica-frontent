import { supabase } from "../../lib/supabaseClient";
import { erroDeEntrada, erroDeNovaSenha } from "../auth/loginRegras.js";

const SESSAO_VENCIDA =
  "Sua sessão venceu. Saia, entre de novo e tente outra vez.";

/** Em Meu Perfil não existe link: sessão vencida pede entrar de novo. */
function erroAoGravar(erro) {
  const sessaoCaiu =
    erro?.name === "AuthSessionMissingError" ||
    erro?.status === 401 ||
    erro?.status === 403;
  return sessaoCaiu ? SESSAO_VENCIDA : erroDeNovaSenha(erro);
}

/** E-mail de quem está logado nesta aba; vazio sem sessão. */
export async function emailDaSessao() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.user?.email || "";
}

/**
 * Confere a senha atual e grava a nova no Supabase Auth, sem sair do sistema.
 * @returns {Promise<{ campo?: "atual", mensagem: string } | null>} null quando a senha foi trocada
 */
export async function trocarSenha({ atual, nova }) {
  try {
    const email = await emailDaSessao();
    if (!email) return { mensagem: SESSAO_VENCIDA };
    const entrada = await supabase.auth.signInWithPassword({
      email,
      password: atual,
    });
    if (entrada.error) {
      // Só culpa a senha quando a recusa é mesmo dela (não em rede fora ou excesso de tentativas).
      const { error } = entrada;
      if (error.code === "invalid_credentials") {
        return { campo: "atual", mensagem: "A senha atual está incorreta." };
      }
      if (error.status === 429)
        return { mensagem: erroDeEntrada(error).mensagem };
      return { mensagem: erroDeNovaSenha({ name: error.name, status: 0 }) };
    }
    const { error } = await supabase.auth.updateUser({ password: nova });
    return error ? { mensagem: erroAoGravar(error) } : null;
  } catch (erro) {
    return { mensagem: erroAoGravar(erro) };
  }
}
