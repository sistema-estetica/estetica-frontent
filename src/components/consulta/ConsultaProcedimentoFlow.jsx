import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Step4Procedimento } from '../journey/Step4LGPD.jsx';
import { OrientacoesPosDrawer } from './OrientacoesPosDrawer.jsx';
import { resolverBlocosOrientacoesConsulta } from './orientacoesResumo.js';

/** Fluxo modular: registro do procedimento com prévia de orientações e drawer lateral único. */
export function ConsultaProcedimentoFlow({
  // Step4
  pacienteIdForProcedures,
  nomeProcedimento,
  setNomeProcedimento,
  setNomeProcedimentoCatalogoId,
  setProcedimentoDoCatalogo,
  setProcedimentosLote = () => {},
  procedimentosLote,
  journeyPlanejamentoCtx = null,
  activeProcedimentoIndex = 0,
  setActiveProcedimentoIndex = () => {},
  observacoesExecucao,
  setObservacoesExecucao,
  onObservacaoExecucaoBlur = null,
  procedureCapturedPhotos,
  setProcedureCapturedPhotos: _setProcedureCapturedPhotos,
  updateProcedureByIndex: _updateProcedureByIndex,
  procedurePhotoMax,
  onProcedureUploadFiles,
  onProcedureRemovePhoto,
  step4Errors = {},
  setStep4Errors = () => {},
  fotosAvaliacao,
  onProcedureFotoCategoriaSync,
  onProcedureAnnotatePhoto,
  onProcedureLegendaFoto,
  mapaState = null,
  roleUserId = null,
  procedimentoFeitoId = null,
  catalogoId = null,
  planejamentoItemId = null,
  planejamentoId = null,
  procedimentosComPontos = [],
  sidebarInsetPx = 0,
  pendingMapaCapture = null,
  onMapaCaptureConsumed = () => {},
  onPrepareMapaCapture = () => {},
  onEnsureProcedimento = () => Promise.resolve(null),
  onValidarTermosCatalogo,
  execucaoBloqueadaPorTermos = false,
  termosValidando = false,
  titulosTermosFaltantes = [],
  resolucao = null,
  onIrParaTermosGate,
  consentimentosAguardandoExecucao = [],
  onProcedureOpenCamera,
  onClearMapaCaptureIntent,
  /** F5: `(foto) => url` da reserva (/arquivo); repassada ao Step4Procedimento. */
  urlArquivoReserva = null,
  // Orientações
  itensOrientacoes = [],
  setOrientacoesDoItem = () => {},
  protocolosPorCatalogo = {},
  onOpenOrientacoesDrawer = null,
  pacienteNome = '',
  pacienteCpf = '',
}) {
  const [drawerLocalOpen, setDrawerLocalOpen] = useState(false);

  const itemAtivo = procedimentosLote?.[activeProcedimentoIndex] || procedimentosLote?.[0] || null;

  const blocosOrientacoes = useMemo(
    () =>
      resolverBlocosOrientacoesConsulta({
        itensOrientacoes,
        procedimentosLote,
        protocolosPorCatalogo,
      }),
    [itensOrientacoes, procedimentosLote, protocolosPorCatalogo],
  );

  const totalTopicos = useMemo(
    () => blocosOrientacoes.reduce((acc, b) => acc + b.itens.length, 0),
    [blocosOrientacoes],
  );

  const handleAbrirOrientacoes = () => {
    if (typeof onOpenOrientacoesDrawer === 'function') {
      onOpenOrientacoesDrawer();
    } else {
      setDrawerLocalOpen(true);
    }
  };

  return (
    <>
      <Step4Procedimento
        pacienteIdForProcedures={pacienteIdForProcedures}
        nomeProcedimento={itemAtivo?.procedimentoNome || itemAtivo?.nomeProcedimento || nomeProcedimento}
        setNomeProcedimento={setNomeProcedimento}
        setNomeProcedimentoCatalogoId={setNomeProcedimentoCatalogoId}
        setProcedimentoDoCatalogo={setProcedimentoDoCatalogo}
        procedimentosSessao={procedimentosLote}
        setProcedimentosSessao={setProcedimentosLote}
        activeProcedimentoIndex={activeProcedimentoIndex}
        setActiveProcedimentoIndex={setActiveProcedimentoIndex}
        journeyPlanejamentoCtx={journeyPlanejamentoCtx}
        onValidarTermosCatalogo={onValidarTermosCatalogo}
        execucaoBloqueadaPorTermos={execucaoBloqueadaPorTermos}
        termosValidando={termosValidando}
        titulosTermosFaltantes={titulosTermosFaltantes}
        resolucao={resolucao}
        onIrParaTermosGate={onIrParaTermosGate}
        consentimentosAguardandoExecucao={consentimentosAguardandoExecucao}
        observacoesExecucao={observacoesExecucao}
        setObservacoesExecucao={setObservacoesExecucao}
        onObservacaoExecucaoBlur={onObservacaoExecucaoBlur}
        procedureCapturedPhotos={procedureCapturedPhotos}
        procedurePhotoMax={procedurePhotoMax}
        onProcedureUploadFiles={onProcedureUploadFiles}
        onProcedureRemovePhoto={onProcedureRemovePhoto}
        step4Errors={step4Errors}
        setStep4Errors={setStep4Errors}
        fotosAvaliacao={fotosAvaliacao}
        onProcedureFotoCategoriaSync={onProcedureFotoCategoriaSync}
        onProcedureAnnotatePhoto={onProcedureAnnotatePhoto}
        onProcedureLegendaFoto={onProcedureLegendaFoto}
        mapaState={mapaState}
        roleUserId={roleUserId}
        procedimentoFeitoId={procedimentoFeitoId}
        catalogoId={catalogoId}
        planejamentoItemId={planejamentoItemId}
        planejamentoId={planejamentoId}
        procedimentosComPontos={procedimentosComPontos}
        sidebarInsetPx={sidebarInsetPx}
        pendingMapaCapture={pendingMapaCapture}
        onMapaCaptureConsumed={onMapaCaptureConsumed}
        onPrepareMapaCapture={onPrepareMapaCapture}
        onEnsureProcedimento={onEnsureProcedimento}
        onProcedureOpenCamera={execucaoBloqueadaPorTermos ? undefined : onProcedureOpenCamera}
        onClearMapaCaptureIntent={onClearMapaCaptureIntent}
        urlArquivoReserva={urlArquivoReserva}
        itemId={itemAtivo?.itemId || null}
      />

      {blocosOrientacoes.length > 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="mb-2.5 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#00a88e]" strokeWidth={2.2} aria-hidden />
            <h4 className="text-[13px] font-bold text-[#0f172a]">
              Prévia das orientações pós-procedimento
            </h4>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {blocosOrientacoes.map((bloco) => (
              <div
                key={`${bloco.itemId || bloco.catalogoId || bloco.indice}`}
                className="rounded-lg border border-slate-200/80 bg-white px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-[#0f172a]">
                    {bloco.procedimentoNome}
                  </span>
                  <span className="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    {bloco.itens.length} {bloco.itens.length === 1 ? 'tópico' : 'tópicos'}
                  </span>
                </div>
                {bloco.itens.length > 0 ? (
                  <ul className="mt-1.5 space-y-0.5 text-[12px] text-[#475569]">
                    {bloco.itens.slice(0, 2).map((item, idx) => (
                      <li key={idx} className="truncate">
                        {idx + 1}. {item}
                      </li>
                    ))}
                    {bloco.itens.length > 2 ? (
                      <li className="text-[11.5px] font-medium text-[#00a88e]">
                        + {bloco.itens.length - 2} tópico(s)
                      </li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="mt-1 text-[12px] italic text-slate-400">
                    Sem tópicos configurados ainda
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex justify-end border-t border-app-border pt-6">
        <button
          type="button"
          onClick={handleAbrirOrientacoes}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-5 text-[14px] font-semibold text-teal-900 shadow-2xs transition-colors hover:bg-teal-100"
        >
          <Sparkles className="h-4 w-4 text-[#00a88e]" strokeWidth={2.2} aria-hidden />
          {`Revisar / Editar Orientações (${totalTopicos} ${totalTopicos === 1 ? 'tópico' : 'tópicos'})`}
        </button>
      </div>

      {typeof onOpenOrientacoesDrawer !== 'function' ? (
        <OrientacoesPosDrawer
          open={drawerLocalOpen}
          onClose={() => setDrawerLocalOpen(false)}
          itensOrientacoes={itensOrientacoes}
          procedimentosLote={procedimentosLote}
          protocolosPorCatalogo={protocolosPorCatalogo}
          setOrientacoesDoItem={setOrientacoesDoItem}
          pacienteCpf={pacienteCpf}
          pacienteNome={pacienteNome}
        />
      ) : null}
    </>
  );
}
