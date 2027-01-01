import DOMPurify from 'dompurify';
import { Shield } from 'lucide-react';
import { formatarCpf, formatarTelefone } from '../../utils/formatters';
import { replaceTermVariables } from '../../utils/replaceTermVariables';
import { normalizarEspacosHtml } from './modelosTermo.js';

const TEXTO_AUTORIZACAO =
  'Autorizo o uso dos meus dados para o procedimento estético descrito neste termo.';
const TEXTO_HISTORICO = 'Declaro que o histórico que informei é verdadeiro.';

function textoLimpo(valor) {
  return valor == null ? '' : String(valor).trim();
}

function nomeNaFaixa(pac) {
  return textoLimpo(pac?.nome) || textoLimpo(pac?.nomeCompleto);
}

function registroNaFaixa(prof) {
  const bruto = textoLimpo(prof?.cpf) || textoLimpo(prof?.crm);
  return formatarCpf(bruto);
}

function juntarSegmentos(segmentos) {
  return segmentos.map(textoLimpo).filter(Boolean).join(' — ');
}

function corpoSubstituido(entrada) {
  const textoCru = normalizarEspacosHtml(entrada.conteudo);
  const preservarHtml = /<\/?(p|div|ul|ol|li|h[1-6]|br)\b/i.test(textoCru);
  return replaceTermVariables(
    textoCru,
    {
      pac: entrada.pacienteCtx || {},
      clinica: entrada.clinicaCtx || {},
      prof: entrada.profissionalCtx || {},
      procedimento: entrada.procedimentoCtx || entrada.nomeProcedimento,
      nomeProcedimento: entrada.nomeProcedimento,
      procedimentos: entrada.procedimentos,
    },
    { omitirVazios: true, ...(preservarHtml ? { preservarHtml: true } : {}) }
  );
}

function LinhaFaixa({ rotulo, texto }) {
  return (
    <p className="text-[12px] leading-snug">
      <span className="mr-1.5 font-bold text-emerald-100">{rotulo}</span>
      {texto}
    </p>
  );
}

function CorpoReserva() {
  return (
    <div className="space-y-3 text-[14px] leading-relaxed text-[#334155]">
      <p>{TEXTO_AUTORIZACAO}</p>
      <p>{TEXTO_HISTORICO}</p>
    </div>
  );
}

function CorpoHtml({ html }) {
  return (
    <div className="ql-snow">
      <div
        className="ql-editor !min-h-0 !p-0 text-[14px] leading-relaxed text-[#1e293b]"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

export function TermoVisualizacao({
  titulo,
  conteudo,
  pacienteCtx,
  profissionalCtx,
  clinicaCtx,
  procedimentoCtx,
  nomeProcedimento,
  procedimentos,
  children,
}) {
  const pac = pacienteCtx || {};
  const clinica = clinicaCtx || {};
  const prof = profissionalCtx || {};

  const html = DOMPurify.sanitize(
    corpoSubstituido({
      conteudo,
      pacienteCtx,
      clinicaCtx,
      profissionalCtx,
      procedimentoCtx,
      nomeProcedimento,
      procedimentos,
    }),
    { ADD_ATTR: ['class'] }
  );

  const telefoneClinica = formatarTelefone(clinica.telefone);
  const textoClinica = juntarSegmentos([
    clinica.nome,
    clinica.endereco,
    telefoneClinica ? `Contato: ${telefoneClinica}` : '',
  ]);
  const registroProf = registroNaFaixa(prof);
  const textoProfissional = juntarSegmentos([
    prof.nome,
    registroProf ? `Registro/CPF: ${registroProf}` : '',
  ]);
  const cpfPac = formatarCpf(pac.cpf);
  const fonePac = formatarTelefone(pac.telefone);
  const textoPaciente = juntarSegmentos([
    nomeNaFaixa(pac),
    cpfPac ? `CPF: ${cpfPac}` : '',
    fonePac ? `Contato: ${fonePac}` : '',
  ]);

  return (
    <article className="termo-folha termo-folha--view mx-auto overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xl ring-1 ring-slate-900/5">
      <header className="flex flex-col gap-3 bg-[#00a88e] px-6 py-4 sm:flex-row sm:items-center">
        <div className="flex shrink-0 items-center justify-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white shadow-sm">
            <Shield className="h-6 w-6" strokeWidth={2.5} />
          </div>
        </div>
        <div className="flex flex-col gap-1 text-white">
          {textoClinica ? <LinhaFaixa rotulo="CLÍNICA:" texto={textoClinica} /> : null}
          {textoProfissional ? <LinhaFaixa rotulo="PROFISSIONAL:" texto={textoProfissional} /> : null}
          {textoPaciente ? <LinhaFaixa rotulo="PACIENTE:" texto={textoPaciente} /> : null}
        </div>
      </header>
      <h1 className="border-b border-[#e2e8f0] bg-[#f0fdfa] px-6 py-4 text-center">
        <span className="text-[16px] font-bold tracking-wide text-[#0f172a] uppercase">
          {titulo || 'Termo de Consentimento LGPD'}
        </span>
      </h1>
      <div className="px-8 py-8 text-[14px] text-[#1e293b] sm:px-14 sm:py-10">
        {html.length > 0 ? <CorpoHtml html={html} /> : <CorpoReserva />}
      </div>
      {children ? (
        <footer className="border-t border-[#e2e8f0] bg-slate-50 p-6 sm:p-8">{children}</footer>
      ) : null}
    </article>
  );
}
