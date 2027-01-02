// Telas do sistema em arquivos separados: quem entra baixa só o que abriu, e o resto vem depois, em segundo plano.
import { baixarJunto, baixarTudo, sobDemanda } from './system/sobDemanda.jsx';

const ESPERA_PARA_ADIANTAR_MS = 3000;
let adiantando = false;
/**
 * Depois da primeira tela pronta, baixa as outras. Assim, se sair uma versão nova com o sistema aberto, os arquivos
 * desta versão (que o site deixa de ter) já estão no aparelho.
 */
function adiantar() {
  if (adiantando || !import.meta.env.PROD) return;
  adiantando = true;
  setTimeout(() => void baixarTudo(), ESPERA_PARA_ADIANTAR_MS);
}
const tela = (importar, nome, opcoes) =>
  sobDemanda(async () => {
    const modulo = await importar();
    adiantar();
    return modulo[nome];
  }, opcoes);

export const PatientsView = tela(() => import('./patients/PatientsView.jsx'), 'PatientsView');
export const AgendaDashboard = tela(() => import('./agenda/AgendaDashboard'), 'AgendaDashboard');
export const ConfiguracoesView = tela(() => import('./configuracoes/ConfiguracoesView'), 'ConfiguracoesView');
export const GestaoUsuariosView = tela(() => import('./configuracoes/GestaoUsuariosView'), 'GestaoUsuariosView');
export const AuditoriaView = tela(() => import('./configuracoes/AuditoriaView'), 'AuditoriaView');
export const NotificacoesView = tela(() => import('./notificacoes/NotificacoesView.jsx'), 'default');

export const ConsultaHub = tela(() => import('./consulta/ConsultaHub.jsx'), 'ConsultaHub');
export const Step2Anamnese = tela(() => import('./journey/Step2Anamnese'), 'Step2Anamnese');
export const Step3Evaluation = tela(() => import('./journey/Step3Evaluation'), 'Step3Evaluation');
export const Step3Termos = tela(() => import('./journey/Step4LGPD'), 'Step3Termos');
export const Step4Procedimento = tela(() => import('./journey/Step4LGPD'), 'Step4Procedimento');
export const Step5Finalization = tela(() => import('./journey/Step5Finalization'), 'Step5Finalization');
export const ConsultaAvaliacaoFlow = tela(() => import('./consulta/ConsultaAvaliacaoFlow.jsx'), 'ConsultaAvaliacaoFlow');
export const ConsultaProcedimentoFlow = tela(() => import('./consulta/ConsultaProcedimentoFlow.jsx'), 'ConsultaProcedimentoFlow');
export const ConsultaRetornoFlow = tela(() => import('./consulta/ConsultaRetornoFlow.jsx'), 'ConsultaRetornoFlow');
export const PlanosTab = tela(() => import('./planos/PlanosTab.jsx'), 'PlanosTab');
export const PerfilDoPainel = tela(() => import('./patients/PatientProfileView.jsx'), 'PatientProfileView');
export const MapeamentoFullscreenOverlay = tela(
  () => import('./journey/mapeamento/MapeamentoFullscreenOverlay.jsx'),
  'MapeamentoFullscreenOverlay',
  { sobreposta: true },
);

baixarJunto(() => import('../utils/pdfGenerator'));
baixarJunto(() => import('../utils/pdf/orientacoesPdf.js'));
baixarJunto(() => import('jspdf-autotable'));

export { baixarTudo };
