import { describe, expect, it } from 'vitest';
import {
  FILTROS_GALERIA_INICIAIS,
  agruparPorDia,
  estadoParaAjuste,
  limitarAjuste,
  momentoDaFoto,
  ordenarParaComparar,
  origemDaFoto,
  planosDasFotos,
  procedimentosDasFotos,
  paresSugeridos,
  passaNosFiltros,
  prepararFotos,
  rotuloDaFoto,
  calcularQuadros,
  proporcaoDoQuadro,
} from './galeriaAba.js';

const foto = (id, categoria, dia, extra = {}) => ({ id, categoria, dataReferencia: dia, nomeProcedimento: 'Toxina', ...extra });

describe('galeriaAba', () => {
  it('lê o momento: a categoria gravada vence o mapa (Antes com pontos continua Antes)', () => {
    expect(momentoDaFoto({ categoria: 'antes' })).toBe('antes');
    expect(momentoDaFoto({ categoria: 'pos_imediato' })).toBe('pos_imediato');
    expect(momentoDaFoto({ categoria: 'antes', mapaOverlay: { marcacoes: [{}] } })).toBe('antes');
    expect(momentoDaFoto({ categoria: 'outro', mapaOverlay: { marcacoes: [{}] } })).toBe('mapa');
    expect(momentoDaFoto({ categoria: 'mapa' })).toBe('mapa');
    expect(momentoDaFoto({ categoria: 'modelo' })).toBe('modelo');
    expect(momentoDaFoto({ categoria: 'produto_etiqueta' })).toBe('produto_etiqueta');
    expect(momentoDaFoto({ categoria: 'outro' })).toBe('outro');
  });

  it('origem: tipo do mapa, depois avaliação, depois procedimento', () => {
    expect(origemDaFoto({ categoria: 'mapa', mapaOverlay: { tipoMapaCodigo: 'avaliacao' } })).toBe('avaliacao');
    expect(origemDaFoto({ categoria: 'mapa', mapaOverlay: { tipoMapaCodigo: 'retorno' } })).toBe('retorno');
    expect(origemDaFoto({ categoria: 'avaliacao' })).toBe('avaliacao');
    expect(origemDaFoto({ categoria: 'antes', procedimentoFeitoId: 'x' })).toBe('procedimento');
    expect(origemDaFoto({ categoria: 'outro' })).toBe('outro');
  });

  it('origem: foto comum de retorno (procedimento com origem) é retorno, não procedimento', () => {
    expect(origemDaFoto({ categoria: 'depois', procedimentoFeitoId: 'r', procedimentoFeitoOrigemId: 'x' })).toBe('retorno');
    expect(origemDaFoto({ categoria: 'mapa', procedimentoFeitoOrigemId: 'x', mapaOverlay: { tipoMapaCodigo: 'procedimento' } })).toBe('retorno');
    const fotos = prepararFotos(
      [foto('r', 'depois', '2026-11-20', { procedimentoFeitoId: 'r', procedimentoFeitoOrigemId: 'x' }), foto('p', 'antes', '2026-11-01', { procedimentoFeitoId: 'x' })],
      'UTC',
    );
    expect(fotos.filter((x) => passaNosFiltros(x, { ...FILTROS_GALERIA_INICIAIS, origem: 'retorno' }, '2026-12-08')).map((x) => x.id)).toEqual(['r']);
  });

  it('prepara: mais recente primeiro e descarta foto sem data', () => {
    const r = prepararFotos([foto('a', 'antes', '2026-01-10'), foto('b', 'depois', '2026-02-10'), { id: 'c' }], 'America/Sao_Paulo');
    expect(r.map((f) => f.id)).toEqual(['b', 'a']);
    expect(r[0].momento).toBe('depois');
  });

  it('filtra por tipo, origem, plano, sem plano, período e vários procedimentos', () => {
    const fotos = prepararFotos(
      [
        foto('a', 'antes', '2026-11-20', { planejamentoId: 'p1' }),
        foto('b', 'depois', '2025-01-01', { nomeProcedimento: 'Bioestimulador' }),
        foto('m', 'mapa', '2026-11-20', {
          nomeProcedimento: null,
          mapaOverlay: { tipoMapaCodigo: 'avaliacao', procedimentos: [{ catalogoNome: 'Preenchedor', corHex: '#f00' }], marcacoes: [{}] },
        }),
      ],
      'America/Sao_Paulo',
    );
    const f = (o) => fotos.filter((x) => passaNosFiltros(x, { ...FILTROS_GALERIA_INICIAIS, ...o }, '2026-12-08')).map((x) => x.id);
    expect(f({ tipo: 'antes' })).toEqual(['a']);
    expect(f({ tipo: 'mapa' })).toEqual(['m']);
    expect(f({ origem: 'avaliacao' })).toEqual(['m']);
    expect(f({ plano: 'p1' })).toEqual(['a']);
    expect(f({ plano: 'sem' }).sort()).toEqual(['b', 'm']);
    expect(f({ periodo: '3m' }).sort()).toEqual(['a', 'm']);
    expect(f({ procedimentos: ['Outro'] })).toEqual([]);
    expect(f({ procedimentos: ['Preenchedor'] })).toEqual(['m']);
    expect(f({ procedimentos: ['Preenchedor', 'Bioestimulador'] }).sort()).toEqual(['b', 'm']);
  });

  it('procedimentos com cor (do mapa) e planos com o nome da aba Planos', () => {
    const fotos = prepararFotos(
      [
        foto('a', 'antes', '2026-03-01', { planejamentoId: 'p1' }),
        foto('b', 'depois', '2026-04-01', { nomeProcedimento: 'Bioestimulador', planejamentoId: 'p2' }),
        foto('m', 'mapa', '2026-04-01', { mapaOverlay: { procedimentos: [{ nome: 'Toxina', corHex: '#123456' }] } }),
      ],
      'America/Sao_Paulo',
    );
    expect(procedimentosDasFotos(fotos)).toEqual([
      { nome: 'Bioestimulador', cor: '#00a88e' },
      { nome: 'Toxina', cor: '#123456' },
    ]);
    const planos = planosDasFotos(
      fotos,
      [{ planejamentoId: 'p1', observacao: 'Rejuvenescimento', statusCodigo: 'ativo' }, { planejamentoId: 'x' }],
      'America/Sao_Paulo',
    );
    expect(planos).toEqual([
      { id: 'p2', rotulo: 'Plano · fotos desde 01/04/2026', situacao: '' },
      { id: 'p1', rotulo: 'Rejuvenescimento', situacao: 'em andamento' },
    ]);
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
    const pares = paresSugeridos(fotos).map((p) => [p.antes.id, p.depois.id, p.procedimento]);
    expect(pares).toEqual([['a1', 'd2', 'Toxina']]);
  });

  it('pares: um por procedimento (o mais recente) e o mesmo par de fotos junta os nomes', () => {
    const fotos = prepararFotos(
      [
        // atendimento com dois procedimentos nas mesmas fotos (mapa com os dois)
        foto('a', 'antes', '2026-11-10', { mapaOverlay: { procedimentos: [{ nome: 'Carboxiterapia' }] } }),
        foto('d', 'depois', '2026-11-10', { mapaOverlay: { procedimentos: [{ nome: 'Carboxiterapia' }] } }),
        // Toxina feita de novo antes: só a mais recente vira sugestão
        foto('a0', 'antes', '2026-08-01'),
        foto('d0', 'depois', '2026-08-15'),
        // outro procedimento, em outras fotos
        foto('ab', 'antes', '2026-10-01', { nomeProcedimento: 'Bioestimulador' }),
        foto('db', 'depois', '2026-10-20', { nomeProcedimento: 'Bioestimulador' }),
      ],
      'UTC',
    );
    expect(paresSugeridos(fotos).map((p) => [p.antes.id, p.depois.id, p.procedimento])).toEqual([
      ['a', 'd', 'Carboxiterapia + Toxina'],
      ['ab', 'db', 'Bioestimulador'],
    ]);
  });

  it('rótulo e limite do enquadramento', () => {
    expect(rotuloDaFoto({ momento: 'antes', dia: '2026-03-12' })).toBe('Antes · 12/03/2026');
    expect(limitarAjuste({ z: 1, x: 0.4, y: -0.4 })).toEqual({ z: 1, x: 0, y: 0 });
    expect(limitarAjuste({ z: 3, x: 2, y: -2 })).toEqual({ z: 3, x: 1, y: -1 });
    expect(limitarAjuste({ z: 9, x: 0, y: 0 }).z).toBe(4);
  });

  it('zoom da comparação vira o ajuste da imagem baixada', () => {
    expect(estadoParaAjuste({ scale: 1, positionX: 0, positionY: 0 }, 400, 500)).toEqual({ z: 1, x: 0, y: 0 });
    // 2x centralizado: o conteúdo começa em -W/2
    expect(estadoParaAjuste({ scale: 2, positionX: -200, positionY: -250 }, 400, 500)).toEqual({ z: 2, x: 0, y: 0 });
    // 2x encostado no canto superior esquerdo: desloca meio quadro
    expect(estadoParaAjuste({ scale: 2, positionX: 0, positionY: 0 }, 400, 500)).toEqual({ z: 2, x: 0.5, y: 0.5 });
    expect(estadoParaAjuste({ scale: 2, positionX: 0, positionY: 0 }, 0, 0)).toEqual({ z: 1, x: 0, y: 0 });
  });
});

describe('escalaParaCobrir', () => {
  it('0° = 1; 90° num quadro 4:5 = 1,25; inclinação pequena cresce pouco', async () => {
    const { escalaParaCobrir } = await import('./galeriaAba.js');
    expect(escalaParaCobrir(0)).toBe(1);
    expect(escalaParaCobrir(90)).toBeCloseTo(1.25);
    expect(escalaParaCobrir(5)).toBeGreaterThan(1);
    expect(escalaParaCobrir(5)).toBeLessThan(1.2);
  });
});

describe('calcularQuadros', () => {
  const casos = [
    [304, 460, 4 / 5], [374, 700, 9 / 16], [828, 330, 4 / 5], [552, 256, 9 / 16], [704, 900, 3 / 4], [1216, 600, 4 / 5], [1856, 900, 16 / 9], [988, 640, 9 / 16],
  ];
  it('os dois quadros cabem no palco, na proporção pedida, em qualquer tela', () => {
    casos.forEach(([W, H, r]) => {
      const q = calcularQuadros(W, H, r, 'lado');
      expect(Math.abs(q.w / q.h - r)).toBeLessThan(0.02);
      const larguraTotal = q.empilhar ? q.w : q.w * 2 + q.vao;
      const alturaTotal = q.empilhar ? q.h * 2 + q.vao : q.h;
      expect(larguraTotal).toBeLessThanOrEqual(W);
      expect(alturaTotal).toBeLessThanOrEqual(H + 1);
    });
  });
  it('celular em pé empilha; celular deitado e computador ficam lado a lado', () => {
    expect(calcularQuadros(374, 700, 4 / 5, 'lado').empilhar).toBe(true);
    expect(calcularQuadros(828, 330, 4 / 5, 'lado').empilhar).toBe(false);
    expect(calcularQuadros(1216, 600, 4 / 5, 'lado').empilhar).toBe(false);
  });
  it('tablet em pé: empate entre os arranjos fica lado a lado, sem perder tamanho', () => {
    const q = calcularQuadros(704, 900, 4 / 5, 'lado');
    expect(q.empilhar).toBe(false);
    expect(q.w).toBeGreaterThan(340);
  });
  it('deslizar usa o maior quadro que cabe', () => {
    expect(calcularQuadros(374, 700, 4 / 5, 'cortina')).toMatchObject({ w: 374, h: 468, empilhar: false });
    expect(calcularQuadros(1216, 600, 4 / 5, 'cortina')).toMatchObject({ w: 480, h: 600 });
  });
  it('sem medida não inventa tamanho', () => {
    expect(calcularQuadros(0, 0)).toBeNull();
  });
});

describe('proporcaoDoQuadro', () => {
  it('segue a foto e prende os extremos', () => {
    expect(proporcaoDoQuadro(900, 1200)).toBeCloseTo(0.75);
    expect(proporcaoDoQuadro(900, 3000)).toBeCloseTo(9 / 16);
    expect(proporcaoDoQuadro(3000, 900)).toBeCloseTo(16 / 9);
    expect(proporcaoDoQuadro(0, 0)).toBeCloseTo(4 / 5);
  });
});

describe('ordenarParaComparar', () => {
  const f = (id, dia, momento, createdAt) => ({ id, dia, momento, createdAt });
  const ids = (a, b) => ordenarParaComparar(a, b).map((x) => x.id);
  it('a mais antiga vem primeiro', () => {
    expect(ids(f('nova', '2026-12-20', 'antes'), f('velha', '2026-12-01', 'depois'))).toEqual(['velha', 'nova']);
  });
  it('no mesmo dia, o Antes vem primeiro; empatou, vale a hora do registro', () => {
    expect(ids(f('pos', '2026-12-01', 'pos_imediato', '2026-12-01T10:00'), f('antes', '2026-12-01', 'antes', '2026-12-01T11:00'))).toEqual(['antes', 'pos']);
    expect(ids(f('2a', '2026-12-01', 'depois', '2026-12-01T11:00'), f('1a', '2026-12-01', 'depois', '2026-12-01T09:00'))).toEqual(['1a', '2a']);
  });
});

describe('período da galeria', () => {
  it('"Últimos 30 dias" vai até 30 dias atrás, não 31', () => {
    const filtros = { ...FILTROS_GALERIA_INICIAIS, periodo: '30d' };
    const passa = (dia) => passaNosFiltros({ dia }, filtros, '2026-12-31');
    expect(passa('2026-12-01')).toBe(true);
    expect(passa('2026-11-30')).toBe(false);
  });
});
