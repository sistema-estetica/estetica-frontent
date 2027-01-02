import { FUSO_PADRAO, formatarInstante, hojeDaClinica } from './datasClinica';
import { formatarCpf, formatarTelefone } from './formatters';
import jsPDF from 'jspdf';
import { replaceTermVariables } from './replaceTermVariables';
import { normalizarEspacosHtml } from '../components/termos/modelosTermo.js';
import { desenharFicha } from './pdf/fichaPacientePdf';
import { desenharTermo } from './pdf/termoPdf';
import {
  htmlParaParagrafos,
  opcoesDeInstanteComHora,
  resolverImagemParaPdf,
  reduzirImagemParaPdf,
  LIMITE_ASSINATURA_PDF,
  LIMITE_SELFIE_PDF,
} from './pdf/pdfLeiaute';
import { normalizarPedidoTermo } from './pdf/pedidoDoTermo';

function linhaDaClinica(clinica) {
  const pedacos = [clinica?.nome, clinica?.endereco].filter((parte) => String(parte || '').trim());
  const telefone = formatarTelefone(clinica?.telefone);
  if (telefone) pedacos.push(`Contato: ${telefone}`);
  return pedacos.join(' — ');
}

function subtituloDaClinicaTermo(clinica) {
  const telefone = formatarTelefone(clinica?.telefone);
  return [
    clinica?.endereco,
    telefone ? `Contato: ${telefone}` : '',
  ]
    .filter((parte) => String(parte || '').trim())
    .join(' · ');
}

function linhaDoProfissional(profissional) {
  const registro = formatarCpf(profissional?.cpf || profissional?.crm || '');
  if (!profissional?.nome) return registro ? `Registro/CPF: ${registro}` : '';
  return registro ? `${profissional.nome} — Registro/CPF: ${registro}` : profissional.nome;
}

function linhaDoPaciente(paciente) {
  const pedacos = [paciente?.nome].filter((parte) => String(parte || '').trim());
  const cpf = formatarCpf(paciente?.cpf);
  const telefone = formatarTelefone(paciente?.telefone);
  if (cpf) pedacos.push(`CPF: ${cpf}`);
  if (telefone) pedacos.push(`Contato: ${telefone}`);
  return pedacos.join(' — ');
}

function extrairDataAssinatura(valor, fuso) {
  if (valor == null) return '';
  const texto = String(valor).trim();
  if (!texto) return '';
  const formatada = formatarInstante(texto, fuso, 'data');
  if (formatada) return formatada;
  const br = /^(\d{2}\/\d{2}\/\d{4})/.exec(texto);
  if (br) return br[1];
  return '';
}

export async function generateTermoPdf(entrada = {}, contextoExtra = {}) {
  const combinado =
    contextoExtra && typeof contextoExtra === 'object' && Object.keys(contextoExtra).length > 0
      ? {
          ...entrada,
          ...contextoExtra,
          metadados: {
            ...(entrada?.metadados && typeof entrada.metadados === 'object' ? entrada.metadados : {}),
            ...(contextoExtra.metadados && typeof contextoExtra.metadados === 'object'
              ? contextoExtra.metadados
              : {}),
          },
        }
      : entrada;
  const pedido = normalizarPedidoTermo(combinado);
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
  const atoOuNome = pedido.procedimentoCtx || pedido.nomeProcedimento;
  const textoCru = normalizarEspacosHtml(pedido.conteudo);
  const preservarHtml = /<\/?(p|div|ul|ol|li|h[1-6]|br)\b/i.test(textoCru);
  const instanteAssinatura =
    combinado?.assinadoEm ??
    combinado?.metadados?.assinadoEm ??
    combinado?.dataAssinatura ??
    combinado?.documento?.assinadoEm ??
    combinado?.documento?.dataAssinatura ??
    combinado?.metadados?.dataHora ??
    combinado?.pacienteAssinouEm ??
    combinado?.profissionalAssinouEm ??
    '';
  const dataAtualAssinatura = extrairDataAssinatura(instanteAssinatura, pedido.fuso);
  const html = replaceTermVariables(
    textoCru,
    {
      pac: pedido.pacienteCtx,
      clinica: pedido.clinicaCtx,
      prof: pedido.profissionalCtx,
      procedimento: atoOuNome,
      nomeProcedimento: pedido.nomeProcedimento,
      procedimentos: pedido.procedimentos,
      fuso: pedido.fuso,
      ...(dataAtualAssinatura ? { dataAtual: dataAtualAssinatura } : {}),
    },
    { omitirVazios: true, ...(preservarHtml ? { preservarHtml: true } : {}) }
  );

  const paragrafos = htmlParaParagrafos(html);
  const [assinaturaPacienteImagem, assinaturaProfissionalImagem, selfieImagem] = await Promise.all([
    resolverImagemParaPdf(pedido.assinaturaPacienteBruta).then((imagem) =>
      reduzirImagemParaPdf(imagem, LIMITE_ASSINATURA_PDF),
    ),
    resolverImagemParaPdf(pedido.assinaturaProfissionalBruta).then((imagem) =>
      reduzirImagemParaPdf(imagem, LIMITE_ASSINATURA_PDF),
    ),
    resolverImagemParaPdf(pedido.selfieBruta).then((imagem) =>
      reduzirImagemParaPdf(imagem, LIMITE_SELFIE_PDF),
    ),
  ]);

  let faixaRecusa = '';
  if (pedido.recusado) {
    faixaRecusa = pedido.recusadoEm
      ? `RECUSADO PELO PACIENTE — ${pedido.recusadoEm}`
      : 'RECUSADO PELO PACIENTE';
  }

  desenharTermo(doc, {
    clinicaNome: String(pedido.clinicaCtx?.nome || '').trim(),
    clinicaSubtitulo: subtituloDaClinicaTermo(pedido.clinicaCtx),
    linhaClinica: linhaDaClinica(pedido.clinicaCtx),
    linhaProfissional: linhaDoProfissional(pedido.profissionalCtx),
    linhaPaciente: linhaDoPaciente(pedido.pacienteCtx),
    linhaProcedimento: pedido.nomeProcedimento,
    tituloMiolo: String(pedido.titulo || '').trim() || 'Termo de Consentimento LGPD',
    tituloOriginal: pedido.titulo,
    corpo: paragrafos.join('\n\n'),
    paragrafos,
    nomePaciente: pedido.pacienteCtx?.nome || '',
    nomeProfissional: pedido.profissionalCtx?.nome || '',
    linhaCpfPaciente: formatarCpf(pedido.pacienteCtx?.cpf)
      ? `Paciente · CPF: ${formatarCpf(pedido.pacienteCtx?.cpf)}`
      : 'Paciente',
    linhaRegistroProfissional: formatarCpf(pedido.profissionalCtx?.cpf || pedido.profissionalCtx?.crm)
      ? `Profissional · Registro/CPF: ${formatarCpf(pedido.profissionalCtx?.cpf || pedido.profissionalCtx?.crm)}`
      : 'Profissional',
    carimbo: faixaRecusa,
    origem: pedido.origem,
    somentePaciente: pedido.somentePaciente,
    assinaturaPacienteImagem,
    assinaturaProfissionalImagem,
    selfieImagem,
    dataHora: pedido.dataHora,
    ipAddress: pedido.ipAddress,
    situacao: pedido.situacao,
    conteudoHash: pedido.conteudoHash,
  });
  doc.save(pedido.fileName);
  return doc;
}

function buildFichaFileName(nomePaciente, fuso) {
  const dataStr = hojeDaClinica(fuso); // YYYY-MM-DD
  const bruto = String(nomePaciente || '').trim();
  const semReservados = bruto.replace(/[\\/:*?"<>|]/g, '');
  const comSublinhado = (semReservados || 'paciente').replace(/\s+/g, '_');
  return `ficha_${comSublinhado}_${dataStr}.pdf`;
}

export function generateFichaPacientePdf({
  fileName: nomeSolicitado,
  clinicaCtx: dadosDaClinica,
  pacienteCtx: pessoaDaFicha,
  numeroProntuario: numeroDaFicha,
  dataCadastroDisplay: desdeQuando,
  statusLabel,
  estatisticas: resumo,
  canSeeProntuario: podeVerProntuario,
  canSeeDocumentos: podeVerDocumentos,
  canSeeGaleria: podeVerGaleria,
  perfilClinico: perfil,
  anamneseEstetica,
  historico: atendimentos,
  documentos,
  fotos,
  fuso = FUSO_PADRAO,
}) {
  const agoraMs = Date.now();
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
  const pac = {
    ...(pessoaDaFicha || {}),
    nome: pessoaDaFicha?.nome || pessoaDaFicha?.nomeCompleto || '',
    pacienteDesde: pessoaDaFicha?.pacienteDesde || desdeQuando || '',
  };
  const emitidaEm = formatarInstante(agoraMs, fuso, 'data');
  const geradoEm = formatarInstante(agoraMs, fuso, opcoesDeInstanteComHora());
  const planoAtivo = atendimentos?.planoAtivo || resumo?.planoAtivo || null;

  desenharFicha(doc, {
    clinica: dadosDaClinica,
    paciente: pac,
    numeroProntuario: numeroDaFicha,
    statusLabel,
    emitidaEm,
    geradoEm,
    estatisticas: resumo,
    canSeeProntuario: podeVerProntuario,
    canSeeDocumentos: podeVerDocumentos,
    canSeeGaleria: podeVerGaleria,
    perfilClinico: perfil,
    anamneseEstetica,
    historico: atendimentos,
    planoAtivo,
    documentos,
    fotos,
    profissional: {
      nome: dadosDaClinica?.responsavelTecnicoNome || resumo?.responsavelTecnicoNome,
      registro: dadosDaClinica?.responsavelTecnicoRegistro || resumo?.responsavelTecnicoRegistro,
    },
  });
  doc.save(nomeSolicitado || buildFichaFileName(pac.nome, fuso));
  return doc;
}
