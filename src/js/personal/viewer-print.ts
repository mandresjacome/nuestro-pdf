/** Impresión: cada página se dibuja con buena resolución y va en su hoja. */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { say } from './actions';
import { element } from './dom';

const DPI = 200;
/** Tope de puntos por hoja: un plano grande llenaría la memoria. */
const MAX_PIXELS = 8_000_000;

const nothing = (): void => {};
let clean = nothing;

/** Quita las hojas de la última impresión. */
export const clearPrint = (): void => clean();

const loaded = (image: HTMLImageElement): Promise<void> =>
  new Promise((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Hoja sin imagen'));
  });

async function drawSheets(
  pdf: PDFDocumentProxy,
  root: HTMLElement,
  urls: string[],
  stopped: () => boolean,
  progress: (done: number) => void
): Promise<string> {
  // Safari no conoce las hojas con nombre: allá todas usan la primera medida.
  const named = CSS.supports('page', 'np');
  const rules = new Map<string, string>();
  for (let number = 1; number <= pdf.numPages; number += 1) {
    if (stopped()) return '';
    progress(number);
    const page = await pdf.getPage(number);
    const { width, height } = page.getViewport({ scale: 1 });
    const scale = Math.min(DPI / 72, Math.sqrt(MAX_PIXELS / (width * height)));
    const viewport = page.getViewport({ scale });
    const canvas = element('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    await page.render({ canvas, viewport, intent: 'print' }).promise;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve)
    );
    canvas.width = canvas.height = 0; // Safari no suelta la memoria sin esto.
    page.cleanup();
    if (!blob) throw new Error(`No se pudo dibujar la página ${number}`);

    const url = URL.createObjectURL(blob);
    urls.push(url);
    const image = element('img');
    image.alt = '';
    const ready = loaded(image);
    image.src = url;
    await ready;

    const sheet = element('div', 'np-print-sheet');
    const size = `size: ${width}pt ${height}pt`;
    if (number === 1) rules.set('', `@page { margin: 0; ${size} }`);
    if (named) {
      const name = `np-${Math.round(width)}-${Math.round(height)}`;
      rules.set(name, `@page ${name} { margin: 0; ${size} }`);
      sheet.style.setProperty('page', name);
      sheet.style.height = `${Math.floor(height) - 1}pt`;
    }
    sheet.append(image);
    root.append(sheet);
  }
  return [...rules.values()].join('\n');
}

export async function printPdf(pdf: PDFDocumentProxy): Promise<void> {
  clean();
  const urls: string[] = [];
  const root = element('div');
  root.id = 'np-print';
  const style = element('style');
  let stopped = false;
  let ready = false;

  const dialog = element('dialog', 'np-dialog');
  const status = element('p');
  status.setAttribute('role', 'status');
  const buttons = element('div', 'np-dialog-buttons');
  const cancel = element(
    'button',
    'np-btn is-plain',
    say('Cancelar', 'Cancel')
  );
  cancel.type = 'button';
  cancel.addEventListener('click', () => dialog.close());
  buttons.append(cancel);
  dialog.append(
    element('h2', '', say('Preparando la impresión', 'Preparing to print')),
    status,
    buttons
  );
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!ready) mine();
  });

  const mine = (): void => {
    stopped = true;
    if (dialog.open) dialog.close();
    urls.forEach((url) => URL.revokeObjectURL(url));
    root.remove();
    style.remove();
    document.body.classList.remove('np-printing');
    if (clean === mine) clean = nothing;
  };
  clean = mine;

  document.body.append(root, dialog);
  dialog.showModal();
  try {
    const rules = await drawSheets(
      pdf,
      root,
      urls,
      () => stopped,
      (done) => {
        status.textContent = say(
          `Página ${done} de ${pdf.numPages}`,
          `Page ${done} of ${pdf.numPages}`
        );
      }
    );
    if (stopped) {
      mine();
      return;
    }
    style.textContent = rules;
    document.head.append(style);
    document.body.classList.add('np-printing');
    ready = true;
    dialog.close();
    // En el celular la ventana de imprimir sigue leyendo las hojas después de
    // avisar que terminó: se quitan un rato más tarde.
    window.addEventListener(
      'afterprint',
      () => window.setTimeout(mine, 60_000),
      { once: true }
    );
    window.print();
  } catch (error) {
    const cancelled = stopped;
    mine();
    if (!cancelled) throw error;
  }
}
