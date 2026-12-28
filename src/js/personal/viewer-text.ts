/** Texto del documento: buscar, resaltar, seleccionar y copiar. */
import { TextLayer, normalizeUnicode } from 'pdfjs-dist';
import type { PDFPageProxy } from 'pdfjs-dist';

type TextContent = Awaited<ReturnType<PDFPageProxy['getTextContent']>>;
import { element } from './dom';

/** Pedazos de texto de una página, en el mismo orden de su capa de texto. */
export interface Piece {
  str: string;
  hasEOL: boolean;
}

/** Dónde empieza y termina un resultado dentro del texto de la página. */
export interface Hit {
  page: number;
  start: number;
  end: number;
}

interface Plain {
  text: string;
  /** Por cada letra del texto, su pedazo y su posición en él. */
  from: [piece: number, offset: number][];
}

/** Sin tildes, mayúsculas ni espacios de más: «Pagina» encuentra «página». */
export function plain(pieces: Piece[]): Plain {
  let text = '';
  const from: Plain['from'] = [];
  const add = (raw: string, piece: number, offset: number): void => {
    const clean = raw.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    for (const letter of clean) {
      const next = /\s/.test(letter) ? ' ' : letter;
      if (next === ' ' && (text === '' || text.endsWith(' '))) continue;
      text += next;
      for (let i = 0; i < next.length; i += 1) from.push([piece, offset]);
    }
  };
  pieces.forEach(({ str, hasEOL }, piece) => {
    let offset = 0;
    for (const letter of str) {
      add(letter, piece, offset);
      offset += letter.length;
    }
    if (hasEOL) add(' ', piece, str.length);
  });
  return { text, from };
}

export const plainQuery = (query: string): string =>
  plain([{ str: query, hasEOL: false }]).text.trim();

export function findIn(text: string, query: string, page: number): Hit[] {
  const hits: Hit[] = [];
  if (!query) return hits;
  let start = text.indexOf(query);
  while (start !== -1) {
    hits.push({ page, start, end: start + query.length });
    start = text.indexOf(query, start + query.length);
  }
  return hits;
}

const readContent = (page: PDFPageProxy): Promise<TextContent> =>
  page.getTextContent({ disableNormalization: true });

const piecesOf = ({ items }: TextContent): Piece[] =>
  items.flatMap((item) =>
    'str' in item ? [{ str: item.str, hasEOL: item.hasEOL }] : []
  );

export const readPieces = async (page: PDFPageProxy): Promise<Piece[]> =>
  piecesOf(await readContent(page));

export interface PageText {
  node: HTMLElement;
  /** Resalta los resultados y devuelve el elemento del que está activo. */
  mark(hits: Hit[], active: Hit | undefined): HTMLElement | undefined;
}

/** Texto invisible sobre la página, para poder seleccionarlo. */
export async function layText(page: PDFPageProxy): Promise<PageText> {
  const node = element('div', 'np-layer');
  const marks = element('div', 'np-layer');
  const text = element('div', 'np-text');
  node.append(marks, text);
  const content = await readContent(page);
  const layer = new TextLayer({
    textContentSource: content,
    container: text,
    viewport: page.getViewport({ scale: 1 }),
  });
  await layer.render();
  text.append(element('div', 'np-text-end'));
  const pieces = piecesOf(content);
  const { textDivs } = layer;

  return {
    node,
    mark(hits, active) {
      marks.replaceChildren();
      if (hits.length === 0) return undefined;
      const { from } = plain(pieces);
      const box = node.getBoundingClientRect();
      const range = document.createRange();
      let found: HTMLElement | undefined;
      for (const hit of hits) {
        // Un resultado puede repartirse entre varios pedazos o renglones.
        for (let i = hit.start; i < hit.end; ) {
          const [piece, first] = from[i];
          let last = first;
          while (i < hit.end && from[i][0] === piece) {
            last = from[i][1];
            i += 1;
          }
          const letters = textDivs[piece]?.firstChild;
          const length = letters?.textContent?.length ?? 0;
          if (!letters || first >= length) continue;
          range.setStart(letters, first);
          range.setEnd(letters, Math.min(last + 1, length));
          const rect = range.getBoundingClientRect();
          const mark = element('div', 'np-mark');
          // En porcentajes, para que sigan en su sitio al acercar.
          mark.style.left = `${((rect.left - box.left) / box.width) * 100}%`;
          mark.style.top = `${((rect.top - box.top) / box.height) * 100}%`;
          mark.style.width = `${(rect.width / box.width) * 100}%`;
          mark.style.height = `${(rect.height / box.height) * 100}%`;
          if (hit === active) {
            mark.classList.add('is-active');
            found ??= mark;
          }
          marks.append(mark);
        }
      }
      return found;
    },
  };
}

/**
 * Copiar sin caracteres raros y seleccionar sin saltos: al arrastrar por una
 * zona en blanco, el navegador saltaría hasta el final de la página. Lo evita
 * un bloque invisible que se pone justo después de lo último seleccionado,
 * igual que en el visor de pdf.js.
 */
export function smoothSelection(root: HTMLElement, signal: AbortSignal): void {
  let previous: Range | undefined;
  const reset = (): void => {
    root.querySelectorAll<HTMLElement>('.np-text').forEach((layer) => {
      layer.classList.remove('is-selecting');
      const end = layer.querySelector('.np-text-end');
      if (end && end !== layer.lastElementChild) layer.append(end);
    });
  };
  root.addEventListener(
    'copy',
    (event) => {
      const text = document.getSelection()?.toString();
      if (!text || !event.clipboardData) return;
      event.clipboardData.setData(
        'text/plain',
        normalizeUnicode(text).replaceAll('\0', '')
      );
      event.preventDefault();
    },
    { signal }
  );
  root.addEventListener(
    'pointerdown',
    (event) => {
      (event.target as Element)
        .closest('.np-text')
        ?.classList.add('is-selecting');
    },
    { signal }
  );
  document.addEventListener('pointerup', reset, { signal });
  window.addEventListener('blur', reset, { signal });
  document.addEventListener(
    'selectionchange',
    () => {
      const selection = document.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      if (!range.intersectsNode(root)) return;
      root.querySelectorAll('.np-text').forEach((layer) => {
        layer.classList.toggle('is-selecting', range.intersectsNode(layer));
      });
      const backwards =
        previous !== undefined &&
        range.compareBoundaryPoints(Range.END_TO_END, previous) === 0;
      previous = range.cloneRange();
      const edge = backwards ? range.startContainer : range.endContainer;
      const span = edge.parentElement?.closest('.np-text > span');
      const end = span?.parentElement?.querySelector('.np-text-end');
      if (!span || !end) return;
      if (backwards) span.before(end);
      else span.after(end);
    },
    { signal }
  );
}
