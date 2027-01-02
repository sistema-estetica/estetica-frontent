import { linkWhatsApp } from '../../utils/telefoneWhatsApp.js';

export function montarMensagemWhatsAppAnamnese({ pacienteNome, urlPublica, otpCode } = {}) {
  const nome = pacienteNome || 'Paciente';
  const linhaCodigo = otpCode ? `\nCódigo de confirmação: ${otpCode}` : '';
  return `Olá ${nome}, segue o link da sua ficha de anamnese: ${urlPublica || ''}${linhaCodigo}\n\nPor favor, preencha a ficha antes da sua consulta.`;
}

export function montarUrlWhatsAppAnamnese({ telefonePaciente, pacienteNome, urlPublica, otpCode }) {
  return linkWhatsApp(telefonePaciente, montarMensagemWhatsAppAnamnese({ pacienteNome, urlPublica, otpCode }));
}

/** O cancelamento falhou: o link segue valendo, e a pessoa precisa saber. */
export function mensagemFalhaAoCancelarEnvio(err) {
  const motivo = err?.status && err.status < 500 ? String(err.message || '').trim() : '';
  return motivo
    ? `O envio não foi cancelado: ${motivo}`
    : 'Não foi possível cancelar o envio. O link continua valendo: tente de novo.';
}
