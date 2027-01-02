import { useEffect, useRef, useState } from 'react';
import { ConfigSidebarFlat } from './ConfigSidebarFlat';
import { ConfigBreadcrumb } from './ConfigBreadcrumb';
import { CATEGORY_DEFS, categoriaDaSecao, itensDoMenu, secaoEfetiva } from './configHubDefs';

// Painéis de conteúdo
import { AnamneseConfigPublicaPanel, AnamneseFichasHome } from '../anamnese';
import { TermosManager } from '../termos/TermosManager';
import { MetodosAssinaturaPanel } from './MetodosAssinaturaPanel';
import { DadosClinicaPanel } from './DadosClinicaPanel';
import { HorarioClinicaPanel } from './HorarioClinicaPanel';
import { FeriadosPanel } from './FeriadosPanel';
import { TemplatesMensagemPanel } from './TemplatesMensagemPanel';
import { PacientesInativadosPanel } from './PacientesInativadosPanel';
import { BancoProcedimentosPanel } from './BancoProcedimentosPanel';
import { ProtocolosOrientacaoPanel } from './ProtocolosOrientacaoPanel';
import { MeuPerfilConfigPanel } from './MeuPerfilConfigPanel';
import { authHeadersForFetch } from '../../services/api';

/**
 * Visão de detalhe do Settings Hub.
 * Mostra sidebar flat (só os itens do card aberto; card de um item só fica sem ela) + painel do item ativo + breadcrumb.
 * A troca de painel é animada com fade; a sidebar permanece imóvel.
 *
 * @param {object} props
 * @param {string}  props.categoryKey — card de entrada; só serve de fallback quando a seção não é visível
 * @param {string}  props.configSection
 * @param {(s: string | null) => void} props.irParaSecao
 * @param {() => void} props.onBackToHub
 * @param {boolean} props.canSeeAnamnese
 * @param {boolean} props.canSeeProcedimentos
 * @param {boolean} props.canSeeTermos
 * @param {boolean} props.canSeePerfil
 * @param {boolean} props.canSeeClinica
 * @param {boolean} props.canSeeAgendaConfig
 * @param {boolean} props.canSeeEquipe
 * @param {(nome: string, logoUrl?: string) => void} [props.onClinicaAtualizada]
 * @param {(data: { nomeCompleto?: string, apelido?: string, fotoUrl?: string }) => void} [props.onPerfilAtualizado]
 * @param {() => void} [props.onPacientesCatalogRefresh]
 * @param {(opts?) => void} [props.onDisponibilidadeInvalidate]
 * @param {(isDirty: boolean) => void} [props.onDirtyHorariosChange]
 * @param {(isDirty: boolean) => void} [props.onDirtyFichaChange]
 * @param {(isDirty: boolean) => void} [props.onDirtyConfigChange] — as demais telas que salvam
 * @param {React.MutableRefObject<((id: string) => void) | null>} [props.sectionGuardRef]
 */
export function ConfigDetailView({
  categoryKey,
  configSection,
  irParaSecao,
  onBackToHub,
  onNavigateAgenda,
  onSelectPatient,
  onEquipeInvalidate,
  canSeeAnamnese,
  canSeeProcedimentos,
  canSeeTermos,
  canSeePerfil,
  canSeeClinica,
  canSeeAgendaConfig,
  canSeeEquipe,
  onClinicaAtualizada,
  onPerfilAtualizado,
  onPacientesCatalogRefresh,
  onDisponibilidadeInvalidate,
  onDirtyHorariosChange,
  onDirtyFichaChange,
  onDirtyConfigChange,
  sectionGuardRef,
}) {
  const flags = { canSeeAnamnese, canSeeProcedimentos, canSeeTermos, canSeePerfil, canSeeClinica, canSeeAgendaConfig, canSeeEquipe };
  const repasseDoPerfil = {
    onBackToHub,
    onDisponibilidadeInvalidate,
    onPerfilAtualizado,
    onNavigateAgenda,
    onSelectPatient,
    // as três navegações e o retorno do perfil viajam juntos
    onEquipeInvalidate,
  };

  const effectiveSection = secaoEfetiva(configSection, categoryKey, flags);
  const categoryDef = categoriaDaSecao(effectiveSection) ?? CATEGORY_DEFS.find((c) => c.key === categoryKey);

  // O aviso de alteração não salva é o do App (useBlocker); aqui só repassamos o "sujo".
  const [fichaDetailLabel, setFichaDetailLabel] = useState(null);
  const fichasHomeRef = useRef(null);

  const handleSetConfigSection = (id) => {
    // Fichas: clicar na seção atual também passa pela guarda do App (ficha aberta/nova suja); o resto fica em irParaSecao.
    if (id !== configSection || id === 'fichas') irParaSecao(id);
  };
  const handleBackToHub = () => onBackToHub();

  useEffect(() => {
    if (!sectionGuardRef) return undefined;
    sectionGuardRef.current = handleSetConfigSection;
    return () => {
      sectionGuardRef.current = null;
    };
  });

  // Meu Perfil traz a própria trilha (a da ficha da pessoa); a daqui sairia repetida.
  const ehPerfil = effectiveSection === 'perfil';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!ehPerfil && (
        <div className="mb-4">
          <ConfigBreadcrumb
            categoryLabel={categoryDef?.label}
            detailLabel={effectiveSection === 'fichas' ? fichaDetailLabel : null}
            onBackToHub={handleBackToHub}
          />
        </div>
      )}

      {/* Layout sidebar + conteúdo */}
      <div className="flex min-h-[min(70dvh,720px)] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#e2e8f0] bg-white md:flex-row">
        {/* O menu lateral lista só o card aberto; card de um item só (Meu Perfil, Dados da Clínica...) fica sem ele. */}
        <ConfigSidebarFlat
          items={itensDoMenu(effectiveSection, flags)}
          activeSection={effectiveSection}
          onSelect={handleSetConfigSection}
        />

        {/* Painel com rise; a key remonta só o painel ao trocar de seção */}
        <div
          key={effectiveSection}
          className="animate-agenda-rise min-h-0 min-w-0 flex-1 overflow-y-auto [-webkit-overflow-scrolling:touch] px-3 py-4 sm:px-5 sm:py-6 md:px-6 md:py-8"
        >
          <PainelAtivo
            configSection={effectiveSection}
            canSeeAnamnese={canSeeAnamnese}
            canSeeProcedimentos={canSeeProcedimentos}
            canSeeTermos={canSeeTermos}
            canSeePerfil={canSeePerfil}
            canSeeClinica={canSeeClinica}
            canSeeAgendaConfig={canSeeAgendaConfig}
            canSeeEquipe={canSeeEquipe}
            onClinicaAtualizada={onClinicaAtualizada}
            onPerfilAtualizado={onPerfilAtualizado}
            onPacientesCatalogRefresh={onPacientesCatalogRefresh}
            onSelectPatient={onSelectPatient}
            onDisponibilidadeInvalidate={onDisponibilidadeInvalidate}
            onDirtyHorariosChange={onDirtyHorariosChange}
            onDirtyFichaChange={onDirtyFichaChange}
            onDirtyConfigChange={onDirtyConfigChange}
            onFichaDetailLabelChange={setFichaDetailLabel}
            fichasHomeRef={fichasHomeRef}
            repasseDoPerfil={repasseDoPerfil}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Renderização condicional dos painéis.
 * Guards de permissão duplicados aqui como segunda linha de defesa.
 */
function PainelAtivo({
  configSection,
  canSeeProcedimentos,
  canSeeTermos,
  canSeeAnamnese,
  canSeePerfil,
  canSeeClinica,
  canSeeAgendaConfig,
  canSeeEquipe,
  onClinicaAtualizada,
  onPerfilAtualizado,
  onPacientesCatalogRefresh,
  onSelectPatient,
  onDisponibilidadeInvalidate,
  onDirtyHorariosChange,
  onDirtyFichaChange,
  onDirtyConfigChange,
  onFichaDetailLabelChange,
  fichasHomeRef,
  repasseDoPerfil,
}) {
  if (configSection === 'procedimentos' && canSeeProcedimentos) {
    return <BancoProcedimentosPanel />;
  }
  if (configSection === 'protocolos-orientacoes' && canSeeProcedimentos) {
    return <ProtocolosOrientacaoPanel onDirtyChange={onDirtyConfigChange} />;
  }
  if (configSection === 'termos' && canSeeTermos) {
    return <TermosManager onDirtyChange={onDirtyConfigChange} />;
  }
  if (configSection === 'metodos-assinatura' && canSeeTermos) {
    return <MetodosAssinaturaPanel onDirtyChange={onDirtyConfigChange} />;
  }
  if (configSection === 'fichas' && canSeeAnamnese) {
    return (
      <AnamneseFichasHome
        ref={fichasHomeRef}
        onFichaNomeChange={onFichaDetailLabelChange}
        onDirtyFichaChange={onDirtyFichaChange}
      />
    );
  }
  if (configSection === 'anamnese-publica' && canSeeAnamnese) {
    return <AnamneseConfigPublicaPanel onDirtyChange={onDirtyConfigChange} />;
  }
  if (configSection === 'perfil' && canSeePerfil) {
    return <MeuPerfilConfigPanel {...repasseDoPerfil} onPerfilAtualizado={onPerfilAtualizado} />;
  }
  if (configSection === 'clinica' && canSeeClinica) {
    return (
      <DadosClinicaPanel
        getAuthHeaders={() => authHeadersForFetch({ needsOrg: true })}
        onClinicaAtualizada={onClinicaAtualizada}
        onDirtyChange={onDirtyConfigChange}
      />
    );
  }
  if (configSection === 'horarios-funcionamento' && canSeeAgendaConfig) {
    return (
      <HorarioClinicaPanel
        onDisponibilidadeInvalidate={onDisponibilidadeInvalidate}
        onDirtyChange={onDirtyHorariosChange}
      />
    );
  }
  if (configSection === 'agenda-feriados' && canSeeAgendaConfig) {
    return <FeriadosPanel />;
  }
  if (configSection === 'agenda-templates' && canSeeAgendaConfig) {
    return <TemplatesMensagemPanel onDirtyChange={onDirtyConfigChange} />;
  }
  if (configSection === 'pacientes-inativados' && canSeeEquipe) {
    return (
      <PacientesInativadosPanel
        onPacientesCatalogRefresh={onPacientesCatalogRefresh}
        onAbrirPaciente={onSelectPatient}
      />
    );
  }

  return null;
}
