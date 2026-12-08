import { describe, expect, it } from 'vitest';
import {
  FILTROS_GALERIA_INICIAIS,
  agruparPorDia,
  limitarAjuste,
  momentoDaFoto,
  opcoesDosFiltros,
  paresSugeridos,
  passaNosFiltros,
  prepararFotos,
  rotuloDaFoto,
} from './galeriaAba.js';

const foto = (id, categoria, dia, extra = {}) => ({ id, categoria, dataReferencia: dia, nomeProcedimento: 'Toxina', ...extra });

describe('galeriaAba', () => {
  it('lê o momento da foto; marcação de mapa vence a categoria', () => {
    expect(momentoDaFoto({ categoria: 'antes' })).toBe('antes');
    expect(momentoDaFoto({ categoria: 'pos_imediato' })).toBe('pos_imediato');
    expect(momentoDaFoto({ categoria: 'antes', mapaOverlay: { marcacoes: [{}] } })).toBe('mapa');
    expect(momentoDaFoto({ categoria: 'modelo' })).toBe('outro');
  });

  it('prepara: mais recente primeiro e descarta foto sem data', () => {
    const r = prepararFotos([foto('a', 'antes', '2026-01-10'), foto('b', 'depois', '2026-02-10'), { id: 'c' }], 'America/Sao_Paulo');
    expect(r.map((f) => f.id)).toEqual(['b', 'a']);
    expect(r[0].momento).toBe('depois');
  });

  it('filtra por momento, plano, sem plano e período', () => {
    const fotos = prepararFotos(
      [foto('a', 'antes', '2026-11-20', { planejamentoId: 'p1' }), foto('b', 'depois', '2025-01-01')],
      'America/Sao_Paulo',
    );
    const f = (o) => fotos.filter((x) => passaNosFiltros(x, { ...FILTROS_GALERIA_INICIAIS, ...o }, '2026-12-08')).map((x) => x.id);
    expect(f({ momento: 'antes' })).toEqual(['a']);
    expect(f({ plano: 'p1' })).toEqual(['a']);
    expect(f({ plano: 'sem' })).toEqual(['b']);
    expect(f({ periodo: '3m' })).toEqual(['a']);
    expect(f({ procedimento: 'Outro' })).toEqual([]);
  });

  it('opções: procedimentos e planos vêm das próprias fotos', () => {
    const fotos = prepararFotos(
      [foto('a', 'antes', '2026-03-01', { planejamentoId: 'p1' }), foto('b', 'depois', '2026-04-01', { nomeProcedimento: 'Bioestimulador' })],
      'America/Sao_Paulo',
    );
    const o = opcoesDosFiltros(fotos);
    expect(o.procedimentos).toEqual(['Bioestimulador', 'Toxina']);
    expect(o.planos).toEqual([{ id: 'p1', rotulo: 'Plano · fotos desde 01/03/2026' }]);
    expect(o.temSemPlano).toBe(true);
  });

  it('agrupa um dia por grupo', () => {
    const fotos = prepararFotos([foto('a', 'antes', '2026-03-01'), foto('b', 'depois', '2026-03-01'), foto('c', 'antes', '2026-02-01')], 'UTC');
    expect(agruparPorDia(fotos).map((g) => [g.dia, g.fotos.length])).toEqual([['2026-03-01', 2], ['2026-02-01', 1]]);
  });

  it('pares: mesmo procedimento e plano, até 60 dias, cada Antes uma vez só', () => {
    const fotos = prepararFotos(
      [
        foto('a1', 'antes', '2026-03-01'),
        foto('d1', 'depois', '2026-03-20'),
        foto('d2', 'depois', '2026-03-25'),
        foto('a2', 'antes', '2025-01-01'),
        foto('d3', 'depois', '2025-06-01'),
        foto('a3', 'antes', '2026-03-02', { planejamentoId: 'p1' }),
      ],
      'UTC',
    );
    const pares = paresSugeridos(fotos).map((p) => [p.antes.id, p.depois.id]);
    expect(pares).toEqual([['a1', 'd2']]);
  });

  it('rótulo e limite do enquadramento', () => {
    expect(rotuloDaFoto({ momento: 'antes', dia: '2026-03-12' })).toBe('Antes · 12/03/2026');
    expect(limitarAjuste({ z: 1, x: 0.4, y: -0.4 })).toEqual({ z: 1, x: 0, y: 0 });
    expect(limitarAjuste({ z: 3, x: 2, y: -2 })).toEqual({ z: 3, x: 1, y: -1 });
    expect(limitarAjuste({ z: 9, x: 0, y: 0 }).z).toBe(4);
  });
});
