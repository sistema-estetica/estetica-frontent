import { describe, expect, it, vi } from 'vitest';
import { lerAnamneseEstetica, perfilParaFicha } from './patientProfileFicha.js';

describe('patientProfileFicha — F3 (P1-01)', () => {
  it('não adiciona a chave declaracoesAnamnese quando resumoClinico está ausente ou vazio', () => {
    const perfil = {
      alergias: [{ nome: 'Dipirona' }],
      alergiasPrincipioAtivo: [],
      medicamentosEmUso: [],
      antecedentes: [],
    };

    const semResumo = perfilParaFicha(perfil);
    expect('declaracoesAnamnese' in semResumo).toBe(false);
    expect(semResumo).toEqual({
      ...perfil,
      gestacaoLactacao: [],
      cicatrizacao: [],
    });

    const comResumoVazio = perfilParaFicha(perfil, {
      declaracoesCriticas: [],
      declaracoesDemais: [],
      historicoFamiliar: ['Diabetes na família'],
    });
    expect('declaracoesAnamnese' in comResumoVazio).toBe(false);
    expect(comResumoVazio).toEqual(semResumo);
  });

  it('inclui declaracoesCriticas + declaracoesDemais, deduplica contra perfil (case-insensitive) e ignora historicoFamiliar', () => {
    const perfil = {
      alergias: [{ nome: 'Dipirona' }],
      alergiasPrincipioAtivo: [{ nome: 'Lidocaína' }],
      medicamentosEmUso: [{ nome: 'Roacutan' }],
      antecedentes: [{ codigo: 'ant_gestacao', nome: 'Gestante' }],
    };

    const resultado = perfilParaFicha(perfil, {
      declaracoesCriticas: ['  dipirona ', 'Alergia a medicamentos: Amoxicilina (Coceira)'],
      declaracoesDemais: ['lidocaína', 'roacutan', 'Herpes labial recorrente', 'Herpes labial recorrente'],
      historicoFamiliar: ['Hipertensão na família', 'Diabetes materna'],
    });

    expect(resultado.declaracoesAnamnese).toEqual([
      'Alergia a medicamentos: Amoxicilina (Coceira)',
      'Herpes labial recorrente',
    ]);
    expect(resultado.declaracoesAnamnese).not.toContain('Hipertensão na família');
    expect(resultado.declaracoesAnamnese).not.toContain('Diabetes materna');
    expect(resultado.gestacaoLactacao).toEqual([{ codigo: 'ant_gestacao', nome: 'Gestante' }]);
  });

  it('lerAnamneseEstetica usa só a anamnese assinada, mesmo com rascunho ou finalizada sem assinatura mais recente', async () => {
    const listar = vi.fn().mockResolvedValue([
      {
        id: 'pendente-branco',
        status: 'aguardando_paciente',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 0,
        dataHora: '2026-12-20T12:00:00Z',
      },
      {
        id: 'respondida-sem-assinatura',
        status: 'aguardando_assinatura',
        quantidadeRespostas: 5,
        dataHora: '2026-12-18T10:00:00Z',
        assinaturaPaciente: null,
      },
      {
        id: 'finalizada-sem-assinatura',
        status: 'finalizada',
        quantidadeRespostas: 5,
        dataHora: '2026-12-15T10:00:00Z',
        assinaturaPaciente: '  ',
      },
      {
        id: 'assinada-valida',
        assinaturaPaciente: 'data:image/png;base64,QQ==',
        status: 'finalizada',
        preenchidoPorPaciente: true,
        quantidadeRespostas: 5,
        dataHora: '2026-12-10T10:00:00Z',
      },
    ]);
    const detalhar = vi.fn().mockResolvedValue({
      id: 'assinada-valida',
      dataHora: '2026-12-10T10:00:00Z',
      respostas: [
        { perguntaDescricao: 'Qual sua queixa estética principal?', respostaTexto: 'Manchas faciais' },
      ],
    });

    const out = await lerAnamneseEstetica({
      listar,
      detalhar,
      formatarData: () => '10/12/2026',
    });

    expect(detalhar).toHaveBeenCalledTimes(1);
    expect(detalhar).toHaveBeenCalledWith('assinada-valida');
    expect(out).toEqual({
      queixaPrincipal: 'Manchas faciais',
      dataAtualizacaoDisplay: '10/12/2026',
    });
  });

  it('lerAnamneseEstetica não devolve nada, nem busca detalhe, quando nenhuma anamnese foi assinada', async () => {
    const detalhar = vi.fn();
    const out = await lerAnamneseEstetica({
      listar: async () => [{ id: 'rascunho', status: 'aguardando_assinatura', quantidadeRespostas: 5, dataHora: '2026-12-18T10:00:00Z' }],
      detalhar,
      formatarData: () => '',
    });
    expect(out).toEqual({});
    expect(detalhar).not.toHaveBeenCalled();
  });
});
