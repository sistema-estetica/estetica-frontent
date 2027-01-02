import React, { useEffect, useState, useRef, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, X, Loader2, Smartphone, CheckCircle2, Copy, Check } from 'lucide-react';
import { anamneseApi, anamneseEnvioApi } from '../../services/api';
import { montarUrlWhatsAppAnamnese } from './solicitarAnamneseEnvio.js';
import { useAviso } from '../../contexts/useAviso.js';
import { PREFIXO_AVISO } from '../../services/avisos/tiposAviso.js';
import { useBuscaNoVencimento } from '../hooks/useBuscaNoVencimento.js';

function resolveStatusCodigo(entry) {
  if (!entry) return null;
  const raw = entry.status ?? entry.statusAnamnese ?? entry.statusCodigo;
  if (typeof raw === 'string') return raw.toLowerCase();
  if (raw && typeof raw === 'object' && typeof raw.codigo === 'string') {
    return raw.codigo.toLowerCase();
  }
  return null;
}

/**
 * @param {{ metodoCodigo: string, canalCodigo?: string|null }} escolha
 * @param {{
 *   pacienteId: string,
 *   telefonePaciente?: string,
 *   pacienteNome?: string,
 *   pacienteCpf?: string,
 *   preenchimentoAnamneseId?: string|null,
 *   anamneseId?: string|null,
 * }} payload
 */
export function SolicitarAnamneseModal({
  open,
  onClose,
  escolha,
  payload,
  onConcluido,
  onRecusado,
  onCancelar,
  onEnvioGerado,
  onEnvioExpirado,
  onEnvioCancelado,
}) {
  const [sessaoData, setSessaoData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expirado, setExpirado] = useState(false);
  const [concluido, setConcluido] = useState(false);
  const [recusado, setRecusado] = useState(false);
  /** O paciente respondeu, mas a leitura da ficha falhou: não dá para dizer se assinou ou recusou. */
  const [semConferir, setSemConferir] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [copyError, setCopyError] = useState(null);
  /** Envio aguardando a paciente (resposta do gerar); `null` = nada a acompanhar. */
  const [monitorado, setMonitorado] = useState(null);
  const [expiraEm, setExpiraEm] = useState(null);
  const mountedRef = useRef(true);
  const monitoradoRef = useRef(null);
  const gerarSeqRef = useRef(0);
  const ultimaChaveGeradaRef = useRef(null);
  const gerandoRef = useRef(false);
  const desmontouEmVooRef = useRef(false);
  const cancelandoRef = useRef(false);
  const outcomeTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  const onCloseRef = useRef(onClose);
  const onConcluidoRef = useRef(onConcluido);
  const onRecusadoRef = useRef(onRecusado);
  const onCancelarRef = useRef(onCancelar);
  const onEnvioGeradoRef = useRef(onEnvioGerado);
  const onEnvioExpiradoRef = useRef(onEnvioExpirado);
  const onEnvioCanceladoRef = useRef(onEnvioCancelado);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => { onConcluidoRef.current = onConcluido; }, [onConcluido]);
  useEffect(() => { onRecusadoRef.current = onRecusado; }, [onRecusado]);
  useEffect(() => { onCancelarRef.current = onCancelar; }, [onCancelar]);
  useEffect(() => { onEnvioGeradoRef.current = onEnvioGerado; }, [onEnvioGerado]);
  useEffect(() => { onEnvioExpiradoRef.current = onEnvioExpirado; }, [onEnvioExpirado]);
  useEffect(() => { onEnvioCanceladoRef.current = onEnvioCancelado; }, [onEnvioCancelado]);

  const canalCodigo = escolha?.canalCodigo ?? null;
  const isQr = !canalCodigo;
  const isWhatsApp = canalCodigo === 'WHATSAPP';
  const pacienteId = payload?.pacienteId;
  const telefonePaciente = payload?.telefonePaciente;
  const preenchimentoAnamneseId = payload?.preenchimentoAnamneseId ?? null;
  const anamneseId = payload?.anamneseId ?? null;

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setSessaoData(null);
      setLoading(true);
      setError(null);
      setExpirado(false);
      setConcluido(false);
      setRecusado(false);
      setSemConferir(false);
      setCancelando(false);
      setCopiado(false);
      setCopyError(null);
      setMonitorado(null);
      setExpiraEm(null);
    }
  }

  const limparTimers = useCallback(() => {
    if (outcomeTimerRef.current) {
      clearTimeout(outcomeTimerRef.current);
      outcomeTimerRef.current = null;
    }
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const pararMonitoramento = useCallback(() => {
    monitoradoRef.current = null;
    setMonitorado(null);
    setExpiraEm(null);
  }, []);

  const executarCancelamentoEnvio = useCallback(async (destino) => {
    if (cancelandoRef.current) return;
    cancelandoRef.current = true;
    pararMonitoramento();
    gerarSeqRef.current += 1;
    gerandoRef.current = false;
    limparTimers();
    setCopiado(false);
    setCopyError(null);
    setCancelando(true);
    setError(null);

    const envioId = sessaoData?.envioId;
    try {
      if (envioId) {
        await anamneseEnvioApi.cancelar(envioId);
      }
      if (!mountedRef.current) return;
      if (destino === 'fechar') {
        onEnvioCanceladoRef.current?.();
        onCloseRef.current?.();
      } else if (destino === 'trocar') {
        onCancelarRef.current?.();
      }
    } catch (err) {
      if (!mountedRef.current) return;
      cancelandoRef.current = false;
      setCancelando(false);
      setError(err?.message || 'Falha ao cancelar solicitação');
    }
  }, [sessaoData?.envioId, pararMonitoramento, limparTimers]);

  const handleCancelarEnvio = useCallback(
    () => executarCancelamentoEnvio('fechar'),
    [executarCancelamentoEnvio],
  );

  const handleTrocarMetodo = useCallback(
    () => executarCancelamentoEnvio('trocar'),
    [executarCancelamentoEnvio],
  );

  const handleCopiarLink = useCallback(async () => {
    const url = sessaoData?.urlPublica;
    if (!url) return;
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (!navigator?.clipboard?.writeText) {
      setCopiado(false);
      setCopyError('Não foi possível copiar o link. Copie manualmente.');
      return;
    }
    try {
      setCopyError(null);
      await navigator.clipboard.writeText(url);
      if (!mountedRef.current) return;
      setCopiado(true);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        if (mountedRef.current) setCopiado(false);
      }, 2000);
    } catch {
      if (!mountedRef.current) return;
      setCopiado(false);
      setCopyError('Não foi possível copiar o link. Tente novamente.');
    }
  }, [sessaoData?.urlPublica]);

  const montarPayloadGerar = useCallback((forcarNovo = false) => ({
    pacienteId,
    canalCodigo: canalCodigo || null,
    telefonePaciente: canalCodigo ? (telefonePaciente || null) : null,
    ...(preenchimentoAnamneseId ? { preenchimentoAnamneseId } : {}),
    ...(anamneseId ? { anamneseId } : {}),
    ...(forcarNovo ? { forcarNovo: true } : {}),
  }), [pacienteId, canalCodigo, telefonePaciente, preenchimentoAnamneseId, anamneseId]);

  const resolverOutcomeConcluido = useCallback(async (data, seq) => {
    if (!mountedRef.current || cancelandoRef.current || gerarSeqRef.current !== seq) return;
    const preenchimentoId =
      data?.preenchimentoAnamneseId
      || preenchimentoAnamneseId
      || null;
    let esperaMs = 1500;
    if (pacienteId && preenchimentoId) {
      try {
        const detalhes = await anamneseApi.getPaciente(pacienteId, preenchimentoId);
        if (!mountedRef.current || cancelandoRef.current || gerarSeqRef.current !== seq) return;
        if (resolveStatusCodigo(detalhes) === 'cancelada') {
          setRecusado(true);
          if (outcomeTimerRef.current) clearTimeout(outcomeTimerRef.current);
          outcomeTimerRef.current = setTimeout(() => {
            outcomeTimerRef.current = null;
            if (!mountedRef.current || cancelandoRef.current || gerarSeqRef.current !== seq) return;
            onRecusadoRef.current?.();
          }, 1500);
          return;
        }
      } catch (err) {
        console.warn('[SolicitarAnamneseModal] Falha ao ler status do preenchimento', err);
        if (!mountedRef.current || cancelandoRef.current || gerarSeqRef.current !== seq) return;
        setSemConferir(true);
        esperaMs = 4000;
      }
    }
    setConcluido(true);
    if (outcomeTimerRef.current) clearTimeout(outcomeTimerRef.current);
    outcomeTimerRef.current = setTimeout(() => {
      outcomeTimerRef.current = null;
      if (!mountedRef.current || cancelandoRef.current || gerarSeqRef.current !== seq) return;
      onConcluidoRef.current?.();
    }, esperaMs);
  }, [pacienteId, preenchimentoAnamneseId]);

  const verificarStatus = useCallback(async () => {
    const data = monitoradoRef.current;
    if (!data?.envioId) return;
    const seq = gerarSeqRef.current;
    try {
      const statusData = await anamneseEnvioApi.status(data.envioId);
      if (!mountedRef.current || monitoradoRef.current !== data || cancelandoRef.current) return;
      if (statusData?.expiraEm) setExpiraEm(statusData.expiraEm);
      if (statusData?.status === 'CONCLUIDO') {
        pararMonitoramento();
        await resolverOutcomeConcluido(data, seq);
      } else if (statusData?.status === 'EXPIRADO' || statusData?.status === 'CANCELADO') {
        pararMonitoramento();
        setExpirado(true);
        setLoading(false);
        onEnvioExpiradoRef.current?.();
      }
    } catch (err) {
      console.error('Erro ao consultar status da anamnese', err);
    }
  }, [pararMonitoramento, resolverOutcomeConcluido]);

  useAviso(PREFIXO_AVISO.ANAMNESE, verificarStatus, { registroId: monitorado?.envioId ?? null });
  useBuscaNoVencimento(monitorado ? expiraEm : null, verificarStatus);

  const iniciarGeracao = useCallback((forcarNovo = false) => {
    if (gerandoRef.current) return;
    gerandoRef.current = true;

    limparTimers();
    setSessaoData(null);
    setLoading(true);
    setError(null);
    setExpirado(false);
    setConcluido(false);
    setRecusado(false);
    setSemConferir(false);
    setCopiado(false);
    setCopyError(null);
    pararMonitoramento();

    const seq = gerarSeqRef.current + 1;
    gerarSeqRef.current = seq;

    anamneseEnvioApi.gerar(montarPayloadGerar(forcarNovo))
      .then((data) => {
        if (!mountedRef.current || gerarSeqRef.current !== seq) return;
        setSessaoData(data);
        setLoading(false);
        gerandoRef.current = false;
        onEnvioGeradoRef.current?.(data);
        if (data?.envioId) {
          monitoradoRef.current = data;
          setMonitorado(data);
          setExpiraEm(data.expiraEm ?? null);
          verificarStatus();
        }
      })
      .catch((err) => {
        if (!mountedRef.current || gerarSeqRef.current !== seq) return;
        setError(err.message || 'Falha ao gerar solicitação');
        setLoading(false);
        gerandoRef.current = false;
      });
  }, [limparTimers, montarPayloadGerar, pararMonitoramento, verificarStatus]);

  const iniciarGeracaoRef = useRef(iniciarGeracao);
  useEffect(() => {
    iniciarGeracaoRef.current = iniciarGeracao;
  }, [iniciarGeracao]);

  useEffect(() => {
    mountedRef.current = true;
    if (desmontouEmVooRef.current) {
      desmontouEmVooRef.current = false;
      if (gerandoRef.current) {
        gerarSeqRef.current -= 1;
      }
    }
    return () => {
      mountedRef.current = false;
      gerarSeqRef.current += 1;
      desmontouEmVooRef.current = gerandoRef.current;
      cancelandoRef.current = false;
      monitoradoRef.current = null;
      limparTimers();
    };
  }, [limparTimers]);

  useEffect(() => {
    if (!open) {
      gerarSeqRef.current += 1;
      ultimaChaveGeradaRef.current = null;
      gerandoRef.current = false;
      monitoradoRef.current = null;
      cancelandoRef.current = false;
      limparTimers();
      return undefined;
    }

    const chaveAtual = [
      pacienteId || '',
      canalCodigo || '',
      telefonePaciente || '',
      preenchimentoAnamneseId || '',
      anamneseId || '',
    ].join('|');

    if (ultimaChaveGeradaRef.current !== chaveAtual) {
      ultimaChaveGeradaRef.current = chaveAtual;
      iniciarGeracaoRef.current(false);
    }

    return undefined;
  }, [open, pacienteId, canalCodigo, telefonePaciente, preenchimentoAnamneseId, anamneseId, limparTimers]);

  if (!open) return null;

  const urlWhatsApp = () => montarUrlWhatsAppAnamnese({
    telefonePaciente: payload.telefonePaciente,
    pacienteNome: payload.pacienteNome,
    urlPublica: sessaoData?.urlPublica,
    otpCode: sessaoData?.otpCode,
  });

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-300">
        <header className="flex shrink-0 justify-end p-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            disabled={cancelando}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-6 pb-8 text-center flex flex-col items-center">
          {recusado ? (
            <div className="flex flex-col items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <X className="h-10 w-10" strokeWidth={2.5} />
              </div>
              <h3 className="text-xl font-bold text-slate-900">Paciente recusou</h3>
              <p className="text-sm text-slate-500">
                A paciente não concordou com as informações. Revise a ficha e solicite novamente se necessário.
              </p>
            </div>
          ) : concluido && semConferir ? (
            <div className="flex flex-col items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <AlertTriangle className="h-10 w-10" strokeWidth={2.5} />
              </div>
              <h3 className="text-xl font-bold text-slate-900">O paciente respondeu</h3>
              <p className="text-sm text-slate-500">
                Não foi possível conferir se a ficha foi assinada ou recusada. Abra a anamnese do paciente para ver.
              </p>
            </div>
          ) : concluido ? (
            <div className="flex flex-col items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-green-100 text-green-500">
                <CheckCircle2 className="h-10 w-10" strokeWidth={2.5} />
              </div>
              <h3 className="text-xl font-bold text-slate-900">Anamnese recebida!</h3>
              <p className="text-sm text-slate-500">A paciente preencheu e assinou a ficha.</p>
            </div>
          ) : loading ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
              <p className="text-slate-600 font-medium">Gerando solicitação...</p>
            </div>
          ) : expirado ? (
            <div className="flex flex-col items-center gap-4 py-4 w-full">
              <div className="rounded-full bg-amber-100 p-4 text-amber-600">
                <X className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Link expirado</h3>
              <p className="text-sm text-slate-500">
                O prazo acabou. Gere um novo link com as mesmas respostas da entrevista.
              </p>
              <button
                type="button"
                onClick={() => iniciarGeracao(true)}
                disabled={loading || cancelando}
                className="mt-2 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                Gerar novo link
              </button>
              <button
                type="button"
                onClick={onCancelar}
                className="text-sm font-semibold text-slate-400 hover:text-slate-600 underline"
              >
                Tentar outro método
              </button>
            </div>
          ) : error && !sessaoData ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="rounded-full bg-red-100 p-4 text-red-500">
                <X className="h-8 w-8" />
              </div>
              <p className="text-slate-800 font-bold">{error}</p>
              <button
                type="button"
                onClick={onCancelar}
                className="mt-2 text-sm font-semibold text-slate-500 underline"
              >
                Tentar outro método
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-5 w-full">
              <div className="rounded-2xl bg-indigo-50 p-4 text-indigo-600">
                <Smartphone className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Aguardando paciente</h3>

              {error ? (
                <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                  {error}
                </p>
              ) : null}

              {isQr && sessaoData?.urlPublica && (
                <div className="rounded-2xl border-2 border-slate-100 bg-white p-4 shadow-sm">
                  <QRCodeSVG value={sessaoData.urlPublica} size={180} />
                </div>
              )}

              {isWhatsApp && sessaoData?.urlPublica && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 w-full">
                  <p className="text-sm font-semibold text-emerald-800 mb-3">Link gerado com sucesso!</p>
                  <div className="flex flex-col gap-2">
                    <a
                      href={urlWhatsApp()}
                      target="_blank"
                      rel="noreferrer"
                      className="flex w-full items-center justify-center rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#1ebd5b] transition-all"
                    >
                      Enviar via WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={handleCopiarLink}
                      disabled={cancelando}
                      className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
                    >
                      {copiado ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      {copiado ? 'Link copiado!' : 'Copiar link'}
                    </button>
                  </div>
                  {copyError ? (
                    <p role="alert" className="mt-2 text-xs font-medium text-amber-700">
                      {copyError}
                    </p>
                  ) : null}
                </div>
              )}

              {sessaoData?.otpCode ? (
                <p className="text-sm text-slate-600">
                  Código de confirmação:{" "}
                  <span className="font-mono font-bold text-slate-900">{sessaoData.otpCode}</span>
                </p>
              ) : null}

              <div className="flex items-center gap-2 text-sm text-slate-500 mt-2 bg-slate-50 py-2 px-4 rounded-full">
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                Aguardando preenchimento...
              </div>

              <div className="flex flex-col items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => iniciarGeracao(true)}
                  disabled={loading || cancelando}
                  className="text-sm font-semibold text-slate-400 hover:text-slate-600 underline disabled:opacity-60"
                >
                  Gerar novo link
                </button>

                <button
                  type="button"
                  onClick={handleTrocarMetodo}
                  disabled={cancelando}
                  className="text-sm font-semibold text-slate-500 hover:text-slate-700 underline disabled:opacity-60"
                >
                  Trocar método
                </button>

                <button
                  type="button"
                  onClick={handleCancelarEnvio}
                  disabled={cancelando}
                  className="text-sm font-semibold text-slate-400 hover:text-slate-600 underline disabled:opacity-60"
                >
                  {cancelando ? 'Cancelando…' : 'Cancelar'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
