import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Loader2,
  Lock,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { orientacoesPublicasApi } from '../../services/api';
import { extrairDetalheLimpoErro } from '../../utils/apiErrorFormat';
import { FUSO_PADRAO, formatarInstante } from '../../utils/datasClinica';
import { formatarTelefone } from '../../utils/formatters';

// O gerador de PDF é pesado: só baixa quando o paciente pede o arquivo.
const carregarGeradorPdf = () => import('../../utils/pdf/orientacoesPdf');

const TEXTO_DECLARACAO =
  'Declaro que li e recebi integralmente as orientações pós-procedimento acima.';

function extrairTokenDaUrl() {
  if (typeof window === 'undefined') return '';
  const match = String(window.location.pathname || '').match(/^\/orientacoes\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
}

function apenasDigitos(valor) {
  return String(valor || '').replace(/\D/g, '');
}

function mascararCpf(valor) {
  const digitos = apenasDigitos(valor).slice(0, 11);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
  if (digitos.length <= 9) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
  }
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
}

function extrairStatusErro(erro) {
  return Number(erro?.status ?? erro?.statusCode ?? erro?.response?.status ?? 0);
}

function extrairCodigoErro(erro) {
  return String(
    erro?.code || erro?.codigo || erro?.body?.code || erro?.body?.codigo || erro?.data?.code || '',
  )
    .trim()
    .toUpperCase();
}

function extrairTentativasRestantes(erro) {
  const bruto =
    erro?.tentativasRestantes ??
    erro?.body?.tentativasRestantes ??
    erro?.data?.tentativasRestantes;
  return typeof bruto === 'number' && Number.isFinite(bruto) ? bruto : null;
}

function formatarDataClinica(valor, fuso) {
  if (!valor) return '';
  const texto = String(valor).trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(texto)) {
    return formatarInstante(texto, fuso || FUSO_PADRAO);
  }
  return texto;
}

function normalizarBlocos(dados) {
  const bruto = dados?.snapshot?.blocos ?? dados?.blocos;
  if (!Array.isArray(bruto)) return [];
  return bruto
    .map((bloco) => ({
      procedimentoNome: String(bloco?.procedimentoNome || 'Orientações Gerais').trim(),
      itens: Array.isArray(bloco?.itens)
        ? bloco.itens.map((item) => String(item || '').trim()).filter(Boolean)
        : [],
    }))
    .filter((bloco) => bloco.itens.length > 0);
}

function TelaEstado({ icone, corIcone, titulo, descricao, detalhe, telefoneClinica }) {
  const telefoneFormatado = telefoneClinica
    ? formatarTelefone(telefoneClinica) || telefoneClinica
    : '';
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8 text-center font-sans">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div
          className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${corIcone}`}
        >
          {icone}
        </div>
        <h1 className="text-xl font-bold text-slate-900">{titulo}</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">{descricao}</p>
        {detalhe ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">{detalhe}</p>
        ) : null}
        {telefoneFormatado ? (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-sm font-semibold text-teal-900">
            <Phone className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <span>Contato da clínica: {telefoneFormatado}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function OrientacoesPublicasPage({ token: tokenProp }) {
  const token = useMemo(() => String(tokenProp || extrairTokenDaUrl()).trim(), [tokenProp]);

  const [fase, setFase] = useState('carregando'); // carregando | cpf | conteudo | erro_404 | erro_410 | erro_423 | erro_generico
  const [cabecalho, setCabecalho] = useState(null);
  const [conteudo, setConteudo] = useState(null);
  const [confirmToken, setConfirmToken] = useState('');

  const [cpfFormatado, setCpfFormatado] = useState('');
  const [validandoCpf, setValidandoCpf] = useState(false);
  const [erroCpf, setErroCpf] = useState('');
  const [tentativasRestantes, setTentativasRestantes] = useState(null);

  const [declaracaoAceita, setDeclaracaoAceita] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [erroPdf, setErroPdf] = useState('');
  const [erroConfirmar, setErroConfirmar] = useState('');

  useEffect(() => {
    let ativo = true;

    async function carregar() {
      if (!token) {
        setFase('erro_404');
        return;
      }
      setFase('carregando');
      try {
        const resp = await orientacoesPublicasApi.buscar(token);
        if (!ativo) return;
        setCabecalho(resp || {});
        const statusResp = String(resp?.status || '').trim().toUpperCase();
        if (resp?.expirado || statusResp === 'EXPIRADO') {
          setFase('erro_410');
          return;
        }
        if (resp?.bloqueadoPorTentativas) {
          setFase('erro_423');
          return;
        }
        if (statusResp === 'CANCELADO') {
          setFase('erro_cancelado');
          return;
        }
        setFase('cpf');
      } catch (erro) {
        if (!ativo) return;
        const status = extrairStatusErro(erro);
        const codigo = extrairCodigoErro(erro);
        if (status === 410 || codigo === 'LINK_EXPIRADO') {
          setFase('erro_410');
        } else if (status === 423 || codigo === 'BLOQUEADO_TENTATIVAS') {
          setFase('erro_423');
        } else if (status === 404) {
          setFase('erro_404');
        } else {
          setFase('erro_generico');
        }
      }
    }

    carregar();
    return () => {
      ativo = false;
    };
  }, [token]);

  const cpfDigitos = useMemo(() => apenasDigitos(cpfFormatado), [cpfFormatado]);

  const handleCpfChange = useCallback((evento) => {
    setCpfFormatado(mascararCpf(evento.target.value));
    setErroCpf('');
  }, []);

  const handleValidarCpf = useCallback(
    async (evento) => {
      evento?.preventDefault?.();
      if (validandoCpf || cpfDigitos.length !== 11) return;

      setValidandoCpf(true);
      setErroCpf('');
      setTentativasRestantes(null);

      try {
        const resp = await orientacoesPublicasApi.validarCpf(token, cpfDigitos);
        setConteudo(resp || {});
        setConfirmToken(String(resp?.confirmToken || '').trim());
        setFase('conteudo');
      } catch (erro) {
        const status = extrairStatusErro(erro);
        const codigo = extrairCodigoErro(erro);
        if (codigo === 'LINK_CANCELADO') {
          setFase('erro_cancelado');
          return;
        }
        if (status === 410 || codigo === 'LINK_EXPIRADO') {
          setFase('erro_410');
          return;
        }
        if (status === 423 || codigo === 'BLOQUEADO_TENTATIVAS') {
          setFase('erro_423');
          return;
        }
        const restantes = extrairTentativasRestantes(erro);
        setTentativasRestantes(restantes);
        setErroCpf(
          extrairDetalheLimpoErro(
            erro,
            'CPF não confere com o cadastro deste atendimento. Confira os dígitos e tente novamente.',
          ),
        );
      } finally {
        setValidandoCpf(false);
      }
    },
    [cpfDigitos, token, validandoCpf],
  );

  const handleConfirmarRecebimento = useCallback(async () => {
    if (isSubmitting || !declaracaoAceita) return;
    setIsSubmitting(true);
    setErroConfirmar('');

    try {
      const resp = await orientacoesPublicasApi.confirmar(token, {
        confirmToken,
        declaracaoAceita: true,
      });
      setConteudo((anterior) => ({
        ...(anterior || {}),
        ...(resp || {}),
        status: resp?.status || 'CONCLUIDO',
      }));
    } catch (erro) {
      const status = extrairStatusErro(erro);
      const codigo = extrairCodigoErro(erro);
      if (codigo === 'LINK_CANCELADO') {
        setFase('erro_cancelado');
        return;
      }
      if (status === 410 || codigo === 'LINK_EXPIRADO') {
        setFase('erro_410');
        return;
      }
      setErroConfirmar(
        extrairDetalheLimpoErro(
          erro,
          'Não foi possível registrar sua confirmação agora. Tente novamente.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [confirmToken, declaracaoAceita, isSubmitting, token]);

  const fuso = conteudo?.fuso || cabecalho?.fuso || FUSO_PADRAO;
  const clinicaNome =
    conteudo?.snapshot?.clinica ||
    conteudo?.clinicaNome ||
    cabecalho?.clinicaNome ||
    'Clínica';
  const clinicaTelefoneBruto =
    conteudo?.snapshot?.clinicaTelefone ||
    conteudo?.clinicaTelefone ||
    cabecalho?.clinicaTelefone ||
    '';
  const clinicaTelefone = clinicaTelefoneBruto
    ? formatarTelefone(clinicaTelefoneBruto) || clinicaTelefoneBruto
    : '';
  const dataAtendimento = formatarDataClinica(
    conteudo?.snapshot?.data || conteudo?.dataAtendimento || cabecalho?.dataAtendimento,
    fuso,
  );
  const profissionalNome =
    conteudo?.snapshot?.profissionalNome || conteudo?.profissionalNome || '';
  const profissionalRegistro =
    conteudo?.snapshot?.profissionalRegistro || conteudo?.profissionalRegistro || '';
  const pacienteNome =
    conteudo?.pacienteNome || cabecalho?.pacienteNomeMascarado || '';
  const blocos = useMemo(() => normalizarBlocos(conteudo), [conteudo]);
  const statusAtual = String(conteudo?.status || '').trim().toUpperCase();
  const concluido = statusAtual === 'CONCLUIDO' || Boolean(conteudo?.confirmadoEm);
  const confirmadoEmFormatado = formatarDataClinica(conteudo?.confirmadoEm, fuso);

  const handleBaixarPdf = useCallback(async () => {
    setErroPdf('');
    try {
      const { baixarOrientacoesPdf } = await carregarGeradorPdf();
      await baixarOrientacoesPdf({
        clinicaNome,
        clinicaTelefone: clinicaTelefoneBruto,
        profissionalNome,
        profissionalRegistro,
        pacienteNome,
        data: conteudo?.snapshot?.data || conteudo?.dataAtendimento || cabecalho?.dataAtendimento,
        blocos,
        status: concluido ? 'CONCLUIDO' : statusAtual,
        confirmadoEm: conteudo?.confirmadoEm,
        confirmadoIp: conteudo?.confirmadoIp,
        visualizadoEm: conteudo?.visualizadoEm,
        snapshotHash: conteudo?.snapshotHash,
        fuso,
      });
    } catch {
      setErroPdf('Não foi possível gerar o PDF. Confira sua internet e tente novamente.');
    }
  }, [
    blocos,
    cabecalho?.dataAtendimento,
    clinicaNome,
    clinicaTelefoneBruto,
    concluido,
    conteudo?.confirmadoEm,
    conteudo?.confirmadoIp,
    conteudo?.dataAtendimento,
    conteudo?.snapshot?.data,
    conteudo?.snapshotHash,
    conteudo?.visualizadoEm,
    fuso,
    pacienteNome,
    profissionalNome,
    profissionalRegistro,
    statusAtual,
  ]);

  if (fase === 'carregando') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center font-sans">
        <Loader2 className="h-9 w-9 animate-spin text-teal-700" aria-hidden="true" />
        <p className="mt-3 text-base font-medium text-slate-600">
          Carregando orientações pós-procedimento…
        </p>
      </div>
    );
  }

  if (fase === 'erro_404') {
    return (
      <TelaEstado
        icone={<AlertTriangle className="h-7 w-7" aria-hidden="true" />}
        corIcone="bg-amber-100 text-amber-700"
        titulo="Link não encontrado"
        descricao="Não encontramos orientações associadas a este endereço. Verifique se o link foi copiado por completo ou solicite um novo à clínica."
      />
    );
  }

  if (fase === 'erro_410') {
    return (
      <TelaEstado
        icone={<Clock className="h-7 w-7" aria-hidden="true" />}
        corIcone="bg-amber-100 text-amber-700"
        titulo="Este link expirou"
        descricao="Por segurança e privacidade (LGPD), os links públicos de orientações ficam disponíveis por 30 dias após o envio."
        detalhe="Caso você tenha salvo o arquivo em PDF, consulte-o diretamente no seu aparelho ou solicite um novo link à clínica."
        telefoneClinica={clinicaTelefoneBruto}
      />
    );
  }

  if (fase === 'erro_cancelado') {
    return (
      <TelaEstado
        icone={<Clock className="h-7 w-7" aria-hidden="true" />}
        corIcone="bg-amber-100 text-amber-700"
        titulo="Este link foi substituído"
        descricao="A clínica gerou uma versão mais recente das suas orientações pós-procedimento."
        detalhe="Utilize o link mais recente recebido no WhatsApp ou entre em contato com a clínica para solicitar um novo."
        telefoneClinica={clinicaTelefoneBruto}
      />
    );
  }

  if (fase === 'erro_423') {
    return (
      <TelaEstado
        icone={<Lock className="h-7 w-7" aria-hidden="true" />}
        corIcone="bg-red-100 text-red-700"
        titulo="Acesso temporariamente bloqueado"
        descricao="Este link foi bloqueado por segurança após várias tentativas incorretas de confirmação do CPF."
        detalhe="Entre em contato com a clínica para solicitar o reenvio de um novo link de orientações."
        telefoneClinica={clinicaTelefoneBruto}
      />
    );
  }

  if (fase === 'erro_generico') {
    return (
      <TelaEstado
        icone={<AlertTriangle className="h-7 w-7" aria-hidden="true" />}
        corIcone="bg-red-100 text-red-700"
        titulo="Não foi possível carregar"
        descricao="Ocorreu uma instabilidade ao acessar suas orientações. Tente novamente em instantes."
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-12 font-sans text-slate-900">
      <header className="w-full bg-teal-700 px-4 py-5 text-white shadow-sm">
        <div className="mx-auto max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
            Orientações Pós-Procedimento
          </p>
          <h1 className="mt-1 text-xl font-bold leading-tight sm:text-2xl">{clinicaNome}</h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-teal-50">
            {pacienteNome ? <span>Paciente: {pacienteNome}</span> : null}
            {dataAtendimento ? <span>Atendimento: {dataAtendimento}</span> : null}
          </div>
        </div>
      </header>

      <main className="mx-auto mt-5 max-w-xl px-4">
        {fase === 'cpf' ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Confirme seu CPF</h2>
                <p className="text-sm text-slate-600">
                  Para proteger seus dados de saúde, informe seu CPF para liberar a leitura.
                </p>
              </div>
            </div>

            <form onSubmit={handleValidarCpf} className="mt-5 space-y-4">
              <div>
                <label htmlFor="cpf-orientacoes" className="block text-sm font-semibold text-slate-700">
                  CPF (somente números)
                </label>
                <input
                  id="cpf-orientacoes"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="000.000.000-00"
                  value={cpfFormatado}
                  onChange={handleCpfChange}
                  disabled={validandoCpf}
                  className="mt-2 min-h-[48px] w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-lg font-semibold tracking-wide text-slate-900 outline-none transition focus:border-teal-700"
                />
              </div>

              {erroCpf ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                >
                  <p>{erroCpf}</p>
                  {tentativasRestantes !== null ? (
                    <p className="mt-1 font-semibold">
                      {tentativasRestantes === 1
                        ? 'Resta 1 tentativa antes do bloqueio deste link.'
                        : `Restam ${tentativasRestantes} tentativas antes do bloqueio deste link.`}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={validandoCpf || cpfDigitos.length !== 11}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-base font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {validandoCpf ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>Validando…</span>
                  </>
                ) : (
                  'Ver orientações'
                )}
              </button>
            </form>
          </section>
        ) : (
          <div className="space-y-4">
            {!concluido ? (
              <div className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3.5 text-sm font-medium text-teal-900 sm:text-base">
                Leia os cuidados abaixo e confirme o recebimento ao final da página.
              </div>
            ) : (
              <section
                aria-label="Selo eletrônico de confirmação"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-emerald-900">
                      Recebimento confirmado eletronicamente
                    </h2>
                    <dl className="mt-2 space-y-1 text-sm text-emerald-900/90">
                      {confirmadoEmFormatado ? (
                        <div>
                          <dt className="inline font-semibold">Data e hora: </dt>
                          <dd className="inline">{confirmadoEmFormatado}</dd>
                        </div>
                      ) : null}
                      {conteudo?.confirmadoIp ? (
                        <div>
                          <dt className="inline font-semibold">IP registrado: </dt>
                          <dd className="inline font-mono text-xs sm:text-sm">
                            {conteudo.confirmadoIp}
                          </dd>
                        </div>
                      ) : null}
                      {conteudo?.snapshotHash ? (
                        <div className="break-all">
                          <dt className="inline font-semibold">SHA-256: </dt>
                          <dd className="inline font-mono text-xs">{conteudo.snapshotHash}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                </div>
              </section>
            )}

            {profissionalNome ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <UserCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Profissional responsável
                    </p>
                    <p className="text-base font-bold text-slate-900">
                      {profissionalNome}
                      {profissionalRegistro ? (
                        <span className="ml-1.5 text-sm font-medium text-slate-600">
                          ({profissionalRegistro})
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            {blocos.map((bloco, blocoIdx) => (
              <section
                key={`${bloco.procedimentoNome}-${blocoIdx}`}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h2 className="border-b border-slate-100 pb-3 text-lg font-bold text-teal-900">
                  {bloco.procedimentoNome}
                </h2>
                <ol className="mt-4 space-y-3">
                  {bloco.itens.map((item, itemIdx) => (
                    <li
                      key={`${blocoIdx}-${itemIdx}`}
                      className="flex items-start gap-3 text-base leading-relaxed text-slate-800"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                        {itemIdx + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}

            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-bold text-amber-950">Em caso de intercorrência</h2>
                  <p className="mt-1 text-sm leading-relaxed text-amber-900 sm:text-base">
                    Em caso de dor intensa, vermelhidão persistente, inchaço acentuado, secreção ou
                    qualquer sinal incomum, entre em contato imediatamente com {clinicaNome}.
                  </p>
                  {clinicaTelefone ? (
                    <p className="mt-2 inline-flex items-center gap-2 text-base font-bold text-amber-950">
                      <Phone className="h-4 w-4 text-amber-700" aria-hidden="true" />
                      <span>{clinicaTelefone}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <button
                type="button"
                onClick={handleBaixarPdf}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-teal-700 bg-white px-5 py-3 text-base font-bold text-teal-800 transition hover:bg-teal-50"
              >
                <Download className="h-5 w-5" aria-hidden="true" />
                <span>Baixar PDF</span>
              </button>
              {erroPdf ? (
                <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                  {erroPdf}
                </p>
              ) : null}

              {!concluido ? (
                <div className="mt-5 border-t border-slate-100 pt-5">
                  <label className="flex min-h-[48px] cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-800 sm:text-base">
                    <input
                      type="checkbox"
                      checked={declaracaoAceita}
                      onChange={(e) => {
                        setDeclaracaoAceita(e.target.checked);
                        setErroConfirmar('');
                      }}
                      disabled={isSubmitting}
                      className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span>{TEXTO_DECLARACAO}</span>
                  </label>

                  {erroConfirmar ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                    >
                      {erroConfirmar}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleConfirmarRecebimento}
                    disabled={!declaracaoAceita || isSubmitting}
                    className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-base font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        <span>Confirmando…</span>
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                        <span>Confirmar recebimento</span>
                      </>
                    )}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default OrientacoesPublicasPage;
