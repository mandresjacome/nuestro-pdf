import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({
  TextLayer: class {},
  normalizeUnicode: (text: string) => text,
}));

import { findIn, plain, plainQuery } from '../js/personal/viewer-text';

const line = (str: string, hasEOL = false) => ({ str, hasEOL });

describe('buscar en el documento', () => {
  it('ignora tildes, mayúsculas y ligaduras', () => {
    const { text } = plain([line('Página FINAL del oﬁcio')]);
    expect(text).toBe('pagina final del oficio');
    expect(findIn(text, plainQuery('PÁGINA  final'), 1)).toHaveLength(1);
    expect(findIn(text, plainQuery('oficio'), 1)).toHaveLength(1);
  });

  it('encuentra frases partidas entre renglones', () => {
    const { text } = plain([line('contrato de', true), line('arrendamiento')]);
    expect(findIn(text, plainQuery('de arrendamiento'), 3)).toEqual([
      { page: 3, start: 9, end: 25 },
    ]);
  });

  it('sabe de qué pedazo sale cada letra', () => {
    const { text, from } = plain([line('Oﬁ'), line('ñá', true), line('z')]);
    expect(text).toBe('ofina z');
    expect(from).toHaveLength(text.length);
    expect(from[2]).toEqual([0, 1]);
    expect(from[3]).toEqual([1, 0]);
    expect(from[6]).toEqual([2, 0]);
  });

  it('no busca espacios solos', () => {
    expect(findIn('hola mundo', plainQuery('   '), 1)).toEqual([]);
  });
});
