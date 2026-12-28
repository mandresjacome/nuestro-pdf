import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { categories } from '../js/config/tools';
import { ACTIONS, ALL, actionsFor } from '../js/personal/actions';
import { COVERED } from '../js/personal/more-tools';

const ids = ALL.map((action) => action.tool);
const page = (tool: string): string =>
  fs.readFileSync(path.resolve('src/pages', `${tool}.html`), 'utf8');
const pdf = (name: string): File => new File(['%PDF'], name);

describe('herramientas por categoría', () => {
  it('ubica todas las de BentoPDF, sin repetir', () => {
    const bento = new Set(
      categories.flatMap((category) => category.tools.map((tool) => tool.id))
    );
    expect(
      [...bento].filter((id) => !ids.includes(id) && !COVERED[id])
    ).toEqual([]);
    expect(ids.filter((id) => !bento.has(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('solo omite formatos que otra herramienta recibe', () => {
    for (const [tool, cover] of Object.entries(COVERED)) {
      const extension = `.${tool.replace('-to-pdf', '')}`;
      expect(page(cover), tool).toContain(extension);
    }
  });

  it('ofrece varios archivos solo donde se admiten', () => {
    for (const action of ALL.filter((item) => item.many)) {
      expect(page(action.tool), action.tool).toMatch(/\smultiple\b/);
    }
  });

  it('con dos PDF ofrece comparar; con tres, no', () => {
    const tools = (count: number): string[] =>
      actionsFor(
        Array.from({ length: count }, (_, i) => pdf(`${i}.pdf`)),
        ALL
      ).map((action) => action.tool);
    expect(tools(2)).toContain('compare-pdfs');
    expect(tools(3)).not.toContain('compare-pdfs');
    expect(tools(1)).not.toContain('epub-to-pdf');
  });

  it('las tarjetas del celular siguen siendo las principales', () => {
    expect(actionsFor([pdf('a.pdf')]).every((item) => !item.extra)).toBe(true);
    expect(actionsFor([])).toBe(ACTIONS);
  });
});
