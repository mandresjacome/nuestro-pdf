/**
 * Vista del documento en la portada.
 * Lee el archivo por pedazos y solo dibuja las páginas que se están viendo,
 * para que un PDF de cientos de páginas no llene la memoria.
 */
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import '../utils/setup-pdf-worker';
import { getPDFDocument } from '../utils/helpers';
import { say } from './actions';
import { element, icon, iconButton } from './dom';
import { createFinder } from './viewer-find';
import { clearPrint, printPdf } from './viewer-print';
import {
  layText,
  plain,
  readPieces,
  smoothSelection,
  type PageText,
} from './viewer-text';

const CHUNK = 512 * 1024;
const MAX_SCALE = 3;
const MIN_SCALE = 0.25;
/** Tope de puntos por página: evita lienzos gigantes en planos o pantallas retina. */
const MAX_PIXELS = 6_000_000;

class FileRange extends pdfjsLib.PDFDataRangeTransport {
  constructor(
    private readonly file: File,
    private readonly fail: (error: unknown) => void
  ) {
    super(file.size, null);
  }
  override requestDataRange(begin: number, end: number): void {
    this.file
      .slice(begin, end)
      .arrayBuffer()
      .then((data) => this.onDataRange(begin, new Uint8Array(data)))
      .catch(this.fail);
  }
}

interface Sheet {
  node: HTMLElement;
  width: number;
  height: number;
  visible: boolean;
  drawnScale: number;
  task?: RenderTask;
  text?: PageText;
}

export interface Viewer {
  destroy(): void;
}

export function openViewer(
  root: HTMLElement,
  file: File,
  size: string,
  onClose: () => void
): Viewer {
  let destroyed = false;
  let pdf: PDFDocumentProxy | undefined;
  let scale = 1;
  let fitted = true;
  let available = 0;
  let sheets: Sheet[] = [];
  let busy = false;
  let observer: IntersectionObserver | undefined;
  /** Página a la que saltó la búsqueda y aún no tiene su texto listo. */
  let jumping: Sheet | undefined;
  const texts = new Map<number, string>();
  const listeners = new AbortController();
  const { signal } = listeners;

  const bar = element('div', 'np-doc-bar');
  const name = element('strong', 'np-doc-name', file.name);
  name.title = file.name;
  const pageLabel = element('span', 'np-doc-page');
  const smaller = iconButton('ph-minus', say('Alejar', 'Zoom out'));
  const bigger = iconButton('ph-plus', say('Acercar', 'Zoom in'));
  const fit = iconButton(
    'ph-arrows-out-line-horizontal',
    say('Ajustar al ancho', 'Fit width')
  );
  const close = iconButton('ph-x', say('Cerrar documento', 'Close document'));
  const find = iconButton('ph-magnifying-glass', say('Buscar', 'Find'));
  const print = iconButton('ph-printer', say('Imprimir', 'Print'));
  const zoom = element('div', 'np-doc-zoom');
  zoom.append(find, print, smaller, bigger, fit);
  bar.append(name, element('span', 'np-size', size), pageLabel, zoom, close);

  const stage = element('div', 'np-stage');
  stage.tabIndex = 0;
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-label', say('Vista del documento', 'Document view'));
  const status = element('p', 'np-stage-status', say('Abriendo…', 'Opening…'));
  status.setAttribute('role', 'status');
  stage.append(status);

  const finder = createFinder(
    {
      pages: () => sheets.length,
      current: () => currentPage() + 1,
      async text(number) {
        const known = texts.get(number);
        if (known !== undefined) return known;
        if (!pdf || destroyed) return '';
        try {
          const { text } = plain(await readPieces(await pdf.getPage(number)));
          texts.set(number, text);
          return text;
        } catch (error) {
          console.warn('No se pudo leer el texto de una página:', error);
          return '';
        }
      },
      show(active, jump) {
        if (jump && active) {
          const sheet = sheets[active.page - 1];
          jumping = sheet;
          if (!sheet.text) stage.scrollTop = sheet.node.offsetTop - 16;
        }
        sheets.forEach(mark);
      },
    },
    () => stage.focus()
  );
  root.replaceChildren(bar, finder.node, stage);

  /** Resalta lo encontrado en una página que ya tiene su texto. */
  function mark(sheet: Sheet): void {
    if (!sheet.text) return;
    const hits = finder.hits(sheets.indexOf(sheet) + 1);
    const active = sheet.text.mark(hits, finder.active());
    if (jumping !== sheet || !active) return;
    jumping = undefined;
    active.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  const showProblem = (error: unknown): void => {
    if (destroyed) return;
    const locked = (error as Error)?.name === 'PasswordException';
    if (!locked) console.warn('No se pudo mostrar el PDF:', error);
    sheets = [];
    zoom.hidden = true;
    finder.stop();
    finder.node.hidden = true;
    pageLabel.textContent = '';
    status.replaceChildren(
      icon(locked ? 'ph-lock-key' : 'ph-file-x'),
      locked
        ? say(
            'Este PDF tiene contraseña. Escoge una herramienta y te la pedirá.',
            'This PDF has a password. Pick a tool and it will ask for it.'
          )
        : say(
            'No se pudo mostrar este PDF, puede estar dañado. En “Optimizar y proteger” está “Reparar PDF”.',
            'This PDF could not be shown, it may be damaged. Try “Repair PDF” under “Optimize and protect”.'
          )
    );
    stage.replaceChildren(status);
  };

  const room = (): number => {
    const { paddingLeft, paddingRight } = getComputedStyle(stage);
    return (
      stage.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
    );
  };

  /** Al ajustar al ancho, una página horizontal se reduce para que quepa. */
  const scaleOf = (sheet: Sheet): number =>
    fitted ? Math.min(scale, available / sheet.width) : scale;

  const place = (sheet: Sheet): void => {
    sheet.node.style.width = `${Math.floor(sheet.width * scaleOf(sheet))}px`;
    sheet.node.style.height = `${Math.floor(sheet.height * scaleOf(sheet))}px`;
    sheet.node.style.setProperty('--total-scale-factor', `${scaleOf(sheet)}`);
  };

  const clear = (sheet: Sheet): void => {
    sheet.task?.cancel();
    sheet.drawnScale = 0;
    const canvas = sheet.node.querySelector('canvas');
    if (canvas) {
      canvas.width = canvas.height = 0; // Safari no suelta la memoria sin esto.
      canvas.remove();
    }
    // Lo que se está seleccionando se queda, para poder copiar varias páginas.
    if (
      sheet.text &&
      !document.getSelection()?.containsNode(sheet.node, true)
    ) {
      sheet.text.node.remove();
      sheet.text = undefined;
    }
  };

  const fitScale = (): number => {
    available = room();
    return Math.min(1.5, Math.max(MIN_SCALE, available / sheets[0].width));
  };

  const setScale = (next: number, isFit: boolean): void => {
    if (sheets.length === 0) return;
    const position = stage.scrollTop / Math.max(1, stage.scrollHeight);
    scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    fitted = isFit;
    sheets.forEach(place);
    stage.scrollTop = position * stage.scrollHeight;
    void draw();
  };

  /** Dibuja de a una página, empezando por la que está más cerca. */
  async function draw(): Promise<void> {
    if (busy || !pdf) return;
    busy = true;
    try {
      while (!destroyed) {
        const middle = stage.scrollTop + stage.clientHeight / 2;
        const distance = (sheet: Sheet): number =>
          Math.abs(sheet.node.offsetTop + sheet.node.offsetHeight / 2 - middle);
        const sheet = sheets
          .filter((item) => item.visible && item.drawnScale !== scaleOf(item))
          .sort((a, b) => distance(a) - distance(b))[0];
        if (!sheet) break;
        sheet.drawnScale = scaleOf(sheet);
        try {
          const page = await pdf.getPage(sheets.indexOf(sheet) + 1);
          const base = page.getViewport({ scale: 1 });
          if (base.width !== sheet.width || base.height !== sheet.height) {
            sheet.width = base.width;
            sheet.height = base.height;
            place(sheet);
          }
          const wanted = scaleOf(sheet);
          sheet.drawnScale = wanted;
          const density = Math.min(
            window.devicePixelRatio || 1,
            2,
            Math.sqrt(MAX_PIXELS / (base.width * base.height)) / wanted
          );
          const viewport = page.getViewport({ scale: wanted * density });
          const canvas = element('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          sheet.task = page.render({ canvas, viewport });
          await sheet.task.promise;
          if (sheet.visible && !destroyed) {
            sheet.node.querySelector('canvas')?.remove();
            sheet.node.prepend(canvas);
          }
          if (!sheet.text) {
            const text = await layText(page);
            if (sheet.visible && !destroyed) {
              sheet.text = text;
              sheet.node.append(text.node);
              mark(sheet);
            }
          }
          page.cleanup();
        } catch (error) {
          if ((error as Error)?.name !== 'RenderingCancelledException') {
            console.warn('No se pudo dibujar una página:', error);
          }
        } finally {
          sheet.task = undefined;
        }
      }
    } finally {
      busy = false;
    }
  }

  function currentPage(): number {
    const line = stage.scrollTop + stage.clientHeight / 3;
    let low = 0;
    let high = sheets.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (sheets[middle].node.offsetTop <= line) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  const updatePage = (): void => {
    if (sheets.length === 0) return;
    pageLabel.textContent = `${currentPage() + 1} / ${sheets.length}`;
  };

  const startPrint = (): void => {
    if (!pdf || sheets.length === 0) return;
    printPdf(pdf).catch((error: unknown) => {
      if (destroyed) return;
      console.warn('No se pudo imprimir:', error);
      window.alert(
        say(
          'No se pudo preparar la impresión de este PDF.',
          'This PDF could not be prepared for printing.'
        )
      );
    });
  };

  const task = getPDFDocument({
    range: new FileRange(file, showProblem),
    rangeChunkSize: CHUNK,
    disableAutoFetch: true,
    disableStream: true,
  });

  void (async () => {
    try {
      pdf = await task.promise;
      const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (destroyed) return;
      sheets = Array.from({ length: pdf.numPages }, () => ({
        node: element('div', 'np-sheet'),
        width: first.width,
        height: first.height,
        visible: false,
        drawnScale: 0,
      }));
      scale = fitScale();
      sheets.forEach(place);
      stage.replaceChildren(...sheets.map((sheet) => sheet.node));
      const byNode = new Map(sheets.map((sheet) => [sheet.node, sheet]));
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const sheet = byNode.get(entry.target as HTMLElement);
            if (!sheet) return;
            sheet.visible = entry.isIntersecting;
            if (!sheet.visible) clear(sheet);
          });
          void draw();
        },
        { root: stage, rootMargin: '60% 0px' }
      );
      sheets.forEach((sheet) => observer?.observe(sheet.node));
      updatePage();
    } catch (error) {
      showProblem(error);
    }
  })();

  stage.addEventListener('scroll', updatePage, { passive: true });
  smaller.addEventListener('click', () => setScale(scale / 1.25, false));
  bigger.addEventListener('click', () => setScale(scale * 1.25, false));
  fit.addEventListener('click', () => setScale(fitScale(), true));
  close.addEventListener('click', onClose);
  find.addEventListener('click', () => finder.open());
  print.addEventListener('click', startPrint);
  smoothSelection(stage, signal);
  // El buscador y la impresión del navegador solo verían lo que está en pantalla.
  document.addEventListener(
    'keydown',
    (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
        return;
      }
      if (sheets.length === 0 || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      if (key !== 'f' && key !== 'p') return;
      event.preventDefault();
      if (key === 'f') finder.open();
      else startPrint();
    },
    { signal }
  );
  let resizeTimer = 0;
  const resize = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (fitted && sheets.length > 0) setScale(fitScale(), true);
    }, 150);
  });
  resize.observe(stage);

  return {
    destroy() {
      destroyed = true;
      window.clearTimeout(resizeTimer);
      observer?.disconnect();
      resize.disconnect();
      listeners.abort();
      finder.stop();
      clearPrint();
      sheets.forEach(clear);
      void task.destroy();
      root.replaceChildren();
    },
  };
}
