function texto(valor) {
  return String(valor ?? '').trim();
}

/**
 * Endereço da clínica numa linha só, para cabeçalho de documento:
 * "Rua X, 10 - Brasília/DF". Junta apenas as partes preenchidas, para não sobrar
 * pontuação solta (ex.: "/DF" quando só o estado está cadastrado).
 * Só o estado, sem rua nem cidade, não é endereço: devolve vazio.
 */
export function formatarEnderecoClinica(clinica) {
  const c = clinica || {};
  const logradouro = texto(c.enderecoLogradouro ?? c.endereco ?? c.logradouro);
  const numero = texto(c.enderecoNumero ?? c.numero);
  const cidade = texto(c.enderecoCidade ?? c.cidade);
  const estado = texto(c.enderecoEstado ?? c.estado ?? c.uf);

  const rua = logradouro ? [logradouro, numero].filter(Boolean).join(', ') : '';
  const local = cidade ? [cidade, estado].filter(Boolean).join('/') : rua ? estado : '';
  return [rua, local].filter(Boolean).join(' - ');
}
