// Meu Perfil: trocar a própria senha sem sair do sistema. Campos e regras são os mesmos
// da tela de redefinir senha; a janela segue a de inativar colaborador.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { useToast } from "../../contexts/useToast.js";
import { Aviso, CampoSenha, RegrasSenha } from "../auth/LoginForm.jsx";
import { regrasDaSenha } from "../auth/loginRegras.js";
import { emailDaSessao, trocarSenha } from "./trocarSenha";
import { useFocoPreso } from "./useFocoPreso";

export default function AlterarSenhaModal({ onClose }) {
  const { success } = useToast();
  const painelRef = useRef(null);
  const [email, setEmail] = useState("");
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetida, setRepetida] = useState("");
  const [visivel, setVisivel] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    emailDaSessao()
      .then((valor) => vivo && setEmail(valor))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  const fechar = () => {
    if (!salvando) onClose();
  };
  useFocoPreso(painelRef, true, fechar);

  const problema = () => {
    if (!atual) return "Digite a sua senha atual.";
    if (!regrasDaSenha(nova, email).every((r) => r.ok))
      return "A nova senha ainda não cumpre as regras abaixo dela.";
    if (nova !== repetida) return "As duas senhas novas não são iguais.";
    if (nova === atual) return "A nova senha precisa ser diferente da atual.";
    return "";
  };

  const salvar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    const impedimento = problema();
    setErro(impedimento);
    if (impedimento) return;
    setSalvando(true);
    const falha = await trocarSenha({ atual, nova });
    setSalvando(false);
    if (falha) {
      if (falha.campo === "atual") setAtual("");
      setErro(falha.mensagem);
      return;
    }
    success("Senha alterada. Use a nova senha na próxima vez que entrar.");
    onClose();
  };

  const campo = (id, rotulo, valor, mudar, resto) => (
    <CampoSenha
      id={id}
      rotulo={rotulo}
      visivel={visivel}
      aoAlternar={() => setVisivel((v) => !v)}
      desabilitado={salvando}
      value={valor}
      onChange={(e) => {
        mudar(e.target.value);
        setErro("");
      }}
      {...resto}
    />
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[160] grid place-items-center bg-slate-900/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <form
        ref={painelRef}
        noValidate
        onSubmit={salvar}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[460px] overflow-auto rounded-[18px] bg-white text-app-ink shadow-[0_24px_60px_rgba(15,23,42,0.25)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="alterar-senha-titulo"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h3 id="alterar-senha-titulo" className="m-0 text-base font-bold">
            Alterar senha
          </h3>
          <button
            type="button"
            className="grid size-9 place-items-center rounded-[10px] border-0 bg-transparent text-slate-500 hover:bg-slate-100"
            aria-label="Fechar"
            disabled={salvando}
            onClick={fechar}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="grid gap-4 px-5 py-4">
          {/* Diz ao gerenciador de senhas do navegador de qual conta é a senha nova. */}
          <input
            type="text"
            autoComplete="username"
            value={email}
            readOnly
            hidden
          />
          {campo("senha-atual", "Senha atual", atual, setAtual, {
            autoComplete: "current-password",
            "data-foco-inicial": "",
          })}
          <div>
            {campo("senha-nova", "Nova senha", nova, setNova, {
              autoComplete: "new-password",
            })}
            <RegrasSenha senha={nova} email={email} />
          </div>
          {campo(
            "senha-repetida",
            "Repita a nova senha",
            repetida,
            setRepetida,
            { autoComplete: "new-password" },
          )}
          {erro && (
            <div className="[&>div]:mb-0">
              <Aviso>{erro}</Aviso>
            </div>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            className="h-10 rounded-[10px] border border-slate-200 bg-white px-4 text-base font-bold text-app-ink max-sm:grow"
            disabled={salvando}
            onClick={fechar}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-[10px] bg-app-accent px-4 text-base font-bold text-white hover:bg-[#00977F] disabled:opacity-60 max-sm:grow"
            disabled={salvando}
          >
            {salvando && (
              <Loader2
                className="mr-1 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            )}
            {salvando ? "Salvando…" : "Salvar nova senha"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
