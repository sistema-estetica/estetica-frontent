import { describe, it, expect } from 'vitest';
import { PERMISSOES } from './permissoes.js';
import { isPermissaoValida } from './permissoes.js';
import captura from './__fixtures__/permissoesCaptura.json';

// Lista positiva: os 63 códigos ativos de V181__catalogo_60_permissoes_canonicas.sql:133-221.
const CODIGOS_ATIVOS = new Set([
  'AGENDA_VER',
  'AGENDA_MULTI_VER',
  'AGENDA_PROPRIA_VER',
  'AGENDA_CRIAR',
  'AGENDA_EDITAR',
  'AGENDA_TROCAR_PROFISSIONAL',
  'AGENDA_EXCLUIR',
  'AGENDA_BLOQUEIO_GERENCIAR',
  'AGENDA_FORA_DISP_ENCAIXAR',
  'AGENDA_APARECER',
  'PACIENTE_VER',
  'PACIENTE_CRIAR',
  'PACIENTE_EDITAR',
  'PACIENTE_INATIVAR',
  'PRONTUARIO_VER',
  'PRONTUARIO_EDITAR',
  'PACIENTE_GALERIA_VER',
  'PACIENTE_ORCAMENTO_VER',
  'PACIENTE_ORCAMENTO_EDITAR',
  'PDF_EXPORTAR',
  'DOC_MODELO_VER',
  'DOC_MODELO_EDITAR',
  'TERMO_MODELO_EXCLUIR',
  'ATENDIMENTO_TERMOS_VER',
  'ATENDIMENTO_TERMO_COLETAR',
  'PACIENTE_DOCUMENTO_VER',
  'ANAMNESE_MODELO_VER',
  'ANAMNESE_MODELO_CRIAR',
  'ANAMNESE_MODELO_EDITAR',
  'ANAMNESE_MODELO_EXCLUIR',
  'ATENDIMENTO_ANAMNESE_VER',
  'ATENDIMENTO_ANAMNESE_PREENCHER',
  'PACIENTE_ANAMNESE_VER',
  'ATENDIMENTO_REALIZAR',
  'ATENDIMENTO_AVALIACAO_VER',
  'ATENDIMENTO_AVALIACAO_GERENCIAR',
  'ATENDIMENTO_PLANEJAMENTO_VER',
  'ATENDIMENTO_PLANEJAMENTO_GERENCIAR',
  'ATENDIMENTO_PROCEDIMENTO_VER',
  'ATENDIMENTO_PROCEDIMENTO_EXECUTAR',
  'ATENDIMENTO_RETORNO_VER',
  'ATENDIMENTO_RETORNO_GERENCIAR',
  'CLINICA_CATALOGO_VER',
  'CLINICA_CATALOGO_CRIAR',
  'CLINICA_CATALOGO_EDITAR',
  'CLINICA_CATALOGO_EXCLUIR',
  'CLINICA_DADOS_VER',
  'CLINICA_DADOS_EDITAR',
  'CLINICA_HORARIOS_VER',
  'CLINICA_HORARIOS_EDITAR',
  'CLINICA_PRECOS_VER',
  'CLINICA_PRECOS_EDITAR',
  'ACESSO_CONFIGURACOES_VER',
  'ACESSO_COLABORADORES_CRIAR',
  'ACESSO_COLABORADORES_EDITAR',
  'ACESSO_COLABORADORES_INATIVAR',
  'ACESSO_PERFIL_CRIAR',
  'ACESSO_PERFIL_EDITAR',
  'ACESSO_PERFIL_EXCLUIR',
  'ACESSO_PERMISSOES_ATRIBUIR',
  'NOTIFICACAO_VER',
  'MSG_TEMPLATE_GERENCIAR',
  'AUDITORIA_VER',
]);

describe('permissoes.js - protecao contra codigo inativo ou ausente', () => {
  it('a lista positiva tem 63 codigos', () => {
    expect(CODIGOS_ATIVOS.size).toBe(63);
  });

  it('todo valor de PERMISSOES e um codigo ativo da V181', () => {
    const fora = Object.entries(PERMISSOES)
      .filter(([, valor]) => !CODIGOS_ATIVOS.has(valor))
      .map(([nome, valor]) => `${nome} -> ${valor}`);
    expect(fora).toEqual([]);
  });
});

describe('permissoes.js - só nomes novos', () => {
  // Nomes aposentados pela V181: inativos no banco, nenhum perfil os tem. Aqui só para provar que não voltam.
  const ANTIGOS = Object.entries(captura.constantes.PERMISSOES.entradas)
    .filter(([nome, valor]) => nome !== valor)
    .map(([nome]) => nome);

  it('o catálogo é exatamente a lista positiva, com a chave igual ao valor', () => {
    expect(Object.keys(PERMISSOES).sort()).toEqual([...CODIGOS_ATIVOS].sort());
    for (const [nome, valor] of Object.entries(PERMISSOES)) expect(valor).toBe(nome);
  });

  it('isPermissaoValida aceita os ativos e recusa nome antigo, texto solto e vazio', () => {
    for (const codigo of CODIGOS_ATIVOS) expect(isPermissaoValida(codigo), codigo).toBe(true);
    for (const x of [...ANTIGOS, '', 'XYZ', undefined, null]) expect(isPermissaoValida(x), x).toBe(false);
  });

  // PERMISSOES.NOME_ANTIGO vira undefined em silêncio e nega o acesso de todo mundo: pega na leitura do código.
  const fontes = import.meta.glob(['/src/**/*.{js,jsx}', '!/src/**/*.test.{js,jsx}', '!/src/test/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('todo PERMISSOES.X usado nas telas existe no catálogo', () => {
    const usos = Object.entries(fontes).flatMap(([arquivo, texto]) =>
      [...texto.matchAll(/\b(?:PERMISSOES|P)\.([A-Z][A-Z_]{4,})\b/g)].map((m) => [arquivo, m[1]])
    );
    expect(usos.length).toBeGreaterThan(50);
    expect(usos.filter(([, nome]) => !CODIGOS_ATIVOS.has(nome))).toEqual([]);
  });

  it('nenhum nome antigo nas telas', () => {
    expect(ANTIGOS).toHaveLength(29);
    const nome = new RegExp(`\\b(${ANTIGOS.join('|')})\\b`);
    const achados = Object.entries(fontes)
      .filter(([arquivo]) => arquivo !== '/src/constants/permissoes.js')
      .flatMap(([arquivo, texto]) => (nome.test(texto) ? [`${arquivo}: ${texto.match(nome)[0]}`] : []));
    expect(achados).toEqual([]);
  });
});
