import { useEffect } from 'react';
import App from './App.jsx';
import { OrgProvider } from '../contexts/OrgContext.jsx';
import { BackendGate } from './system/BackendGate.jsx';
import { warnDevApiBaseIfMisconfigured } from '../config/apiEnv.js';

function DevApiBaseWarning() {
  useEffect(() => {
    warnDevApiBaseIfMisconfigured();
  }, []);
  return null;
}

/** O sistema da equipe: espera o servidor, abre a clínica e só então mostra as telas. */
export default function SistemaInterno() {
  return (
    <BackendGate>
      <OrgProvider>
        <DevApiBaseWarning />
        <App />
      </OrgProvider>
    </BackendGate>
  );
}
