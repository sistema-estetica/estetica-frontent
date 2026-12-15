import { describe, expect, it } from 'vitest';
import { MAX_REFERENCIAS, referenciasDaGaleria, referenciasDaSessao } from './fotosDeReferencia.js';

describe('fotos de referência da câmera (foto fantasma)', () => {
  it('desta consulta: mais nova primeiro, sem mapa', () => {
    const r = referenciasDaSessao([
      { url: 'blob:1', meta: { categoria: 'antes' } },
      { url: 'blob:2', meta: { categoria: 'mapa' } },
      { url: 'blob:3', meta: { categoria: 'pos_imediato' } },
      { url: null },
    ]);
    expect(r.map((x) => x.url)).toEqual(['blob:3', 'blob:1']);
    expect(r[0].rotulo).toBe('Pós · agora');
  });

  it('da galeria: Antes primeiro, mais recentes antes, sem mapa com pontos, no máximo 6', () => {
    const itens = [
      { id: 1, url: 'u1', categoria: 'avaliacao', dataReferencia: '2026-12-01' },
      { id: 2, url: 'u2', categoria: 'antes', dataReferencia: '2026-10-01' },
      { id: 3, url: 'u3', categoria: 'antes', dataReferencia: '2026-11-20' },
      { id: 4, url: 'u4', categoria: 'mapa', dataReferencia: '2026-12-02', mapaOverlay: { marcacoes: [{}] } },
      ...Array.from({ length: 8 }, (_, i) => ({ id: 10 + i, url: `x${i}`, categoria: 'depois', dataReferencia: '2026-09-01' })),
    ];
    const r = referenciasDaGaleria(itens);
    expect(r).toHaveLength(MAX_REFERENCIAS);
    expect(r.slice(0, 3).map((x) => x.serverId)).toEqual([3, 2, 1]);
    expect(r[0].rotulo).toBe('Antes · 20/11');
    expect(r.some((x) => x.serverId === 4)).toBe(false);
  });
});
