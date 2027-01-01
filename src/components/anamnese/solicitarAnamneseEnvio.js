import { linkWhatsApp } from '../../utils/telefoneWhatsApp.js';

export function montarMensagemWhatsAppAnamnese({ pacienteNome, urlPublica, otpCode } = {}) {
  const nome = pacienteNome || 'Paciente';
  const linhaCodigo = otpCode ? `\nCódigo de confirmação: ${otpCode}` : '';
  return `Olá ${nome}, segue o link da sua ficha de anamnese: ${urlPublica || ''}${linhaCodigo}\n\nPor favor, preencha a ficha antes da sua consulta.`;
}

export function montarUrlWhatsAppAnamnese({ telefonePaciente, pacienteNome, urlPublica, otpCode }) {
  return linkWhatsApp(telefonePaciente, montarMensagemWhatsAppAnamnese({ pacienteNome, urlPublica, otpCode }));
}
