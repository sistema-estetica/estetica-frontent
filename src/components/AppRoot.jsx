import React, { Suspense, lazy, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { CAMINHO_REDEFINIR } from './auth/loginRegras.js';
import { carregadorDoPortal } from '../pages/portalDoPaciente.js';

// Internet caiu no meio do download: tela clara em vez de mensagem técnica.
function FalhaAoBaixar() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4 text-center">
      <h1 className="text-xl font-bold text-slate-900">Não foi possível abrir a página</h1>
      <p className="mt-2 max-w-md text-slate-600">Confira sua internet e tente de novo.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 rounded-xl bg-teal-700 px-6 py-3 font-bold text-white transition hover:bg-teal-800"
      >
        Tentar novamente
      </button>
    </div>
  );
}

const paginaSobDemanda = (carregar) =>
  lazy(() => carregar().then((pagina) => ({ default: pagina }), () => ({ default: FalhaAoBaixar })));

// Carregada só quando o link é aberto (não pesa no app nem puxa o cliente Supabase antes da hora).
const RedefinirSenha = paginaSobDemanda(() => import('./auth/RedefinirSenha.jsx').then((m) => m.RedefinirSenha));
const SistemaInterno = paginaSobDemanda(() => import('./SistemaInterno.jsx').then((m) => m.default));

const portais = new Map();
function portalDoEndereco(pathname) {
  const carregar = carregadorDoPortal(pathname);
  if (!carregar) return null;
  if (!portais.has(carregar)) portais.set(carregar, paginaSobDemanda(carregar));
  return portais.get(carregar);
}

function Carregando() {
  return (
    <div className="flex h-screen items-center justify-center bg-gradient-to-br from-[#f0fdfa] to-[#f8fbfb]">
      <div className="text-center">
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-[#00a88e] border-t-transparent" />
        <p className="font-bold text-[#00a88e]">Carregando...</p>
      </div>
    </div>
  );
}

function paginaDoEndereco() {
  const endereco = typeof window === 'undefined' ? '' : window.location.pathname
  // Link do e-mail de redefinir senha: fica fora do App, para a sessão de recuperação não abrir o sistema.
  // Links do paciente: não têm login, então não esperam a checagem de sessão nem baixam o sistema inteiro.
  return endereco.startsWith(CAMINHO_REDEFINIR)
    ? RedefinirSenha
    : portalDoEndereco(endereco) || SistemaInterno
}

function AppRoot() {
  const Limite = ErrorBoundary
  const [Pagina] = useState(paginaDoEndereco)
  return (
    <Limite>
      <Suspense fallback={<Carregando />}>
        <Pagina />
      </Suspense>
    </Limite>
  )
}

export default AppRoot
