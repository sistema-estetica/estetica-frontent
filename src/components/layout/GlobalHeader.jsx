import React from 'react';
import { CalendarPlus, Plus, Search } from 'lucide-react';
import { usePapelExibicao, usePreviaAcesso } from '../../contexts/PreviaAcessoContext';
import { PacienteSearchInput } from '../agenda/PacienteSearchInput.jsx';
import NotificationBell from './NotificationBell.jsx';
import SeloAtualizacao from '../../pwa/SeloAtualizacao.jsx';
import { ClinicaIdentityBlock } from './ClinicaIdentityBlock.jsx';
import { UsuarioIdentityCard } from './UsuarioIdentityCard.jsx';
import { resolveIdentity } from './identityDisplay';
import { useOrg } from '../../contexts/OrgContext';

/**
 * @param {{
 *   activeView: string,
 *   pageSlot?: import('react').ReactNode,
 *   onPatientSelect?: (patient: object) => void,
 *   onNovoPaciente?: () => void,
 *   onAgendamento?: () => void,
 *   onOpenNotificacoes?: () => void,
 *   notificacoesRefreshKey?: number,
 *   patientSearchQuery?: string,
 *   setPatientSearchQuery?: (v: string) => void,
 *   authUser?: object,
 *   clinicaNome?: string,
 *   clinicaLogoUrl?: string,
 *   perfilNomeCompleto?: string,
 *   perfilApelido?: string,
 *   perfilFotoUrl?: string,
 *   onOpenClinicaSettings?: () => void,
 *   onOpenPerfilSettings?: () => void,
 *   onClinicaLogoErro?: () => void,
 *   onPerfilFotoErro?: () => void,
 *   atalhoConsulta?: React.ReactNode,
 * }} props
 */
export function GlobalHeader({
  activeView,
  pageSlot,
  onPatientSelect,
  onNovoPaciente,
  onAgendamento,
  onOpenNotificacoes,
  notificacoesRefreshKey = 0,
  patientSearchQuery = '',
  setPatientSearchQuery,
  authUser,
  clinicaNome,
  clinicaLogoUrl,
  perfilNomeCompleto,
  perfilApelido,
  perfilFotoUrl,
  onOpenClinicaSettings,
  onOpenPerfilSettings,
  onClinicaLogoErro,
  onPerfilFotoErro,
  atalhoConsulta = null,
}) {
  const { canCreatePacientes, canWriteAgenda, isNivel1, canSeeConfig, canSeeNotificacoes } = usePapelExibicao();
  const { ativa: previaAtiva } = usePreviaAcesso();
  const { roleNome, perfilNome } = useOrg();
  const { tituloClinica, clinicaLogoResolved, displayName, shortName, perfilFotoResolved, roleLabel } =
    resolveIdentity({
      clinicaNome,
      clinicaLogoUrl,
      perfilNomeCompleto,
      perfilApelido,
      perfilFotoUrl,
      authUser,
      cargoNome: roleNome,
      perfilNome,
    });

  const isPacientesView = activeView === 'pacientes';
  const showAgendamento = canWriteAgenda && !isNivel1;
  const showNovoPaciente = canCreatePacientes;
  const temSlot = Boolean(pageSlot);

  const searchSlot = isPacientesView ? (
    <div className="relative hidden min-w-[8.5rem] max-w-md flex-1 lg:block xl:min-w-[9.5rem] 2xl:min-w-[12rem]">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]"
        strokeWidth={2.25}
        aria-hidden
      />
      <input
        type="text"
        value={patientSearchQuery ?? ''}
        onChange={(e) => setPatientSearchQuery?.(e.target.value)}
        placeholder="Buscar por nome, CPF ou telefone…"
        aria-label="Buscar paciente"
        className="h-10 w-full rounded-xl border border-[#e2e8f0] bg-white py-2 pl-9 pr-3 text-[14px] text-[#0f172a] placeholder:text-[#94a3b8] outline-none focus:border-[#00a88e]/50"
        autoComplete="off"
      />
    </div>
  ) : (
    <div className="hidden min-w-[8.5rem] max-w-md flex-1 lg:block xl:min-w-[9.5rem] 2xl:min-w-[12rem]">
      <PacienteSearchInput
        value=""
        onChange={(_id, patient) => {
          const cpf = String(patient?.cpf || '').trim();
          if (cpf) onPatientSelect?.(patient);
        }}
      />
    </div>
  );

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center border-b border-app-border bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:h-auto lg:px-5 lg:py-2.5 xl:px-6 2xl:px-8">
      <div className="flex w-full items-center gap-2.5 2xl:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:flex-initial 2xl:gap-3">
          <ClinicaIdentityBlock
            variant="header"
            tituloClinica={tituloClinica}
            clinicaLogoResolved={clinicaLogoResolved}
            canSeeConfig={canSeeConfig}
            onOpenClinicaSettings={onOpenClinicaSettings}
            onLogoErro={onClinicaLogoErro}
          />
          {temSlot && (
            <>
              <div className="hidden h-4 w-px shrink-0 bg-[#e2e8f0] xl:block" aria-hidden="true" />
              <div className="hidden min-w-0 shrink-0 items-center xl:flex">{pageSlot}</div>
            </>
          )}
        </div>

        {searchSlot}

        <div className="ml-auto flex min-w-0 items-center gap-2">
          {showAgendamento ? (
            <button
              type="button"
              onClick={onAgendamento}
              aria-label="Agendamento"
              title="Agendamento"
              className="hidden h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white text-[13px] font-medium text-ink-700 transition-colors hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vivid-teal-500/40 lg:inline-flex 2xl:w-auto 2xl:px-3.5"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
              <span className="hidden 2xl:inline">Agendamento</span>
            </button>
          ) : null}

          {showNovoPaciente ? (
            <button
              type="button"
              onClick={onNovoPaciente}
              className="hidden h-10 shrink-0 items-center gap-2 rounded-xl bg-[#00a88e] px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-vivid-teal-500/40 lg:inline-flex 2xl:px-3.5"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden />
              Novo Paciente
            </button>
          ) : null}

          {atalhoConsulta ? (
            <div className="shrink-0" data-atalho-consulta>
              {atalhoConsulta}
            </div>
          ) : null}

          <SeloAtualizacao />

          {!previaAtiva || canSeeNotificacoes ? (
            <div className="shrink-0">
              <NotificationBell
                variant="header"
                onVerTodas={onOpenNotificacoes}
                notificacoesRefreshKey={notificacoesRefreshKey}
              />
            </div>
          ) : null}

          <div className="shrink-0">
            <UsuarioIdentityCard
              variant="header"
              displayName={displayName}
              shortName={shortName}
              perfilFotoResolved={perfilFotoResolved}
              roleLabel={roleLabel}
              canSeeConfig={canSeeConfig}
              onOpenPerfilSettings={onOpenPerfilSettings}
              onFotoErro={onPerfilFotoErro}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
