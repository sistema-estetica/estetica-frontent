import React, { Suspense, lazy, useEffect } from 'react';
import App from './App.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { OrgProvider } from '../contexts/OrgContext.jsx';
import { BackendGate } from './system/BackendGate.jsx';
import { warnDevApiBaseIfMisconfigured } from '../config/apiEnv.js';
import { CAMINHO_REDEFINIR } from './auth/loginRegras.js';

// Carregada só quando o link é aberto (não pesa no app nem puxa o cliente Supabase antes da hora).
const RedefinirSenha = lazy(() =>
  import('./auth/RedefinirSenha.jsx').then((m) => ({ default: m.RedefinirSenha })),
);

function DevApiBaseWarning() {
  useEffect(() => {
    warnDevApiBaseIfMisconfigured();
  }, []);
  return null;
}
function AppRoot() {
  const Limite = ErrorBoundary
  // Link do e-mail de redefinir senha: fica fora do App, para a sessão de recuperação não abrir o sistema.
  if (typeof window !== 'undefined' && window.location.pathname.startsWith(CAMINHO_REDEFINIR)) {
    return (
      <Limite>
        <Suspense fallback={null}>
          <RedefinirSenha />
        </Suspense>
      </Limite>
    )
  }
  return (
    <Limite>
      <BackendGate>
        <OrgProvider>
          <DevApiBaseWarning />
          <App />
        </OrgProvider>
      </BackendGate>
    </Limite>
  )
}

export default AppRoot
