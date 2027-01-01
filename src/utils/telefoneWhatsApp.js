/**
 * Número para o wa.me: só dígitos, sempre com o código do país. '' quando o telefone não dá um número completo.
 *
 * O "+" do cadastro é o que diz que o país já está no número. Sem ele, 10 ou 11 dígitos são
 * um número brasileiro com DDD, mesmo que comecem por 55 (DDD 55 é o Rio Grande do Sul).
 * Mesma regra no servidor: TelefoneWhatsApp.java.
 */
export function numeroWhatsApp(telefone) {
  const texto = String(telefone ?? '').trim();
  let digitos = texto.replace(/\D/g, '');
  const temPais = texto.startsWith('+') || digitos.startsWith('00');
  digitos = digitos.replace(/^0+/, '');

  if (!temPais && (digitos.length === 10 || digitos.length === 11)) return `55${digitos}`;
  if (digitos.startsWith('55')) return digitos.length === 12 || digitos.length === 13 ? digitos : '';
  return digitos.length >= (temPais ? 8 : 12) && digitos.length <= 15 ? digitos : '';
}

/** Link do wa.me. Sem número válido, o WhatsApp abre para a pessoa escolher o contato. */
export function linkWhatsApp(telefone, texto) {
  const base = `https://wa.me/${numeroWhatsApp(telefone)}`;
  return texto ? `${base}?text=${encodeURIComponent(texto)}` : base;
}
