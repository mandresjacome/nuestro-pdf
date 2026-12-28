import { say } from './actions';
import { dialog, element, textButton } from './dom';
import { currentPage } from './handoff';
import { type FileHandle, handleOf, linkHandle } from './handles';
import { findLosses, sameBytes } from './losses';

/**
 * Guardar sobre el archivo original, como en Acrobat. Solo se ofrece si el
 * navegador dio acceso al archivo y no hay duda de cuál es; si no, se descarga
 * una copia, como siempre.
 */

/** Las que devuelven el mismo documento con cambios. Las que arman uno distinto
    (combinar, dividir, varias páginas por hoja…) siempre descargan. */
export const SAVEABLE = new Set([
  'add-attachments',
  'add-blank-page',
  'add-page-labels',
  'add-watermark',
  'adjust-colors',
  'background-color',
  'change-permissions',
  'compress-pdf',
  'crop-pdf',
  'delete-pages',
  'deskew-pdf',
  'digital-sign-pdf',
  'edit-attachments',
  'edit-metadata',
  'edit-pdf',
  'edit-pdf-text',
  'fix-page-size',
  'flatten-pdf',
  'form-filler',
  'header-footer',
  'invert-colors',
  'ocr-pdf',
  'organize-pdf',
  'page-numbers',
  'pdf-layers',
  'protect-pdf',
  'remove-annotations',
  'remove-blank-pages',
  'remove-metadata',
  'remove-restrictions',
  'reverse-pages',
  'rotate-custom',
  'rotate-pdf',
  'sanitize-pdf',
  'sign-pdf',
  'table-of-contents',
  'text-color',
  'timestamp-pdf',
  'unlock-pdf',
]);

/** Todo lo que se ha abierto en esta página, tenga acceso o no. */
const opened: File[] = [];

export function trackOpened(files: File[]): void {
  opened.push(...files);
}

/** Nombres que la herramienta muestra como abiertos. */
function shownNames(): string[] {
  const area = document.querySelector(
    currentPage() === 'edit-pdf-text' ? '#docName' : '#file-display-area'
  );
  if (!area) return [];
  return [area, ...area.querySelectorAll('*')]
    .filter((node) => node.childElementCount === 0)
    .map((node) => node.textContent?.trim() ?? '');
}

interface Original {
  file: File;
  handle: FileHandle;
  /** Lo demás que se abrió con ese mismo nombre. */
  others: FileHandle[];
}

interface ViewerWindow extends Window {
  PDFViewerApplication?: {
    url?: string;
    initializedPromise?: Promise<void>;
    downloadManager?: {
      download(data: BlobPart | null, url: string, filename: string): void;
    };
  };
}

/** Los visores de firmar y de formularios dejan abrir otro PDF por dentro. */
function viewerSwapped(): boolean {
  return [...document.querySelectorAll('iframe')].some((frame) => {
    const view = frame.contentWindow as ViewerWindow | null;
    const url = view?.PDFViewerApplication?.url;
    if (!view || url === undefined) return false;
    return url !== new URLSearchParams(view.location.search).get('file');
  });
}

/**
 * El archivo abierto, si es uno solo y se sabe cuál es. Se busca apenas sale el
 * resultado, porque después muchas herramientas limpian la pantalla.
 */
export function findOriginal(): Original | undefined {
  if (!SAVEABLE.has(currentPage()) || viewerSwapped()) return undefined;
  const names = shownNames();
  const shown = opened.filter((file) => names.includes(file.name.trim()));
  const file = shown.at(-1);
  const handle = file && handleOf(file);
  if (!handle || !file.name.toLowerCase().endsWith('.pdf')) return undefined;
  if (names.filter((name) => name === file.name.trim()).length > 1) {
    return undefined;
  }
  if (shown.some((other) => other.name !== file.name)) return undefined;
  const others = shown.map(handleOf);
  if (!others.every((other) => other !== undefined)) return undefined;
  return { file, handle, others };
}

/** El editor de comentarios trabaja con varias pestañas; con más de una no se
    sabe de cuál es el resultado. */
async function severalTabs(): Promise<boolean> {
  const editor = document.querySelector<
    HTMLElement & {
      registry?: Promise<{
        getPlugin(id: string): {
          provides(): { getDocumentCount(): number };
        } | null;
      }>;
    }
  >('embedpdf-container');
  if (!editor) return false;
  const registry = await editor.registry;
  const manager = registry?.getPlugin('document-manager')?.provides();
  return manager?.getDocumentCount() !== 1;
}

/** Con dos archivos distintos del mismo nombre no se puede saber cuál es, y
    reemplazar el que no es sería peor que no ofrecerlo. */
async function isCertain({ handle, others }: Original): Promise<boolean> {
  if (await severalTabs()) return false;
  const same = await Promise.all(
    others.map((other) => other.isSameEntry(handle))
  );
  return same.every(Boolean);
}

/** Otro programa, u otro equipo por OneDrive o Drive, pudo cambiarlo. */
async function changedSince({ file, handle }: Original): Promise<boolean> {
  const now = await handle.getFile();
  if (now.size === file.size && now.lastModified === file.lastModified) {
    return false;
  }
  try {
    return !(await sameBytes(file, now));
  } catch {
    // El navegador ya no deja leer la versión que se abrió: sí cambió.
    return true;
  }
}

/** El original solo se cambia al cerrar: si algo falla antes, queda intacto. */
async function write({ file, handle }: Original, blob: Blob): Promise<File> {
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    await writable.abort().catch((): undefined => undefined);
    throw error;
  }
  const { lastModified } = await handle.getFile();
  const saved = new File([blob], file.name, {
    type: 'application/pdf',
    lastModified,
  });
  trackOpened([linkHandle(saved, handle)]);
  return saved;
}

function explain(error: unknown, name: string): string {
  const reason = error instanceof DOMException ? error.name : '';
  if (reason === 'NotAllowedError') {
    return say(
      'El navegador necesita tu permiso para guardar en ese archivo. Inténtalo otra vez o descarga una copia.',
      'The browser needs your permission to save to that file. Try again or download a copy.'
    );
  }
  if (reason === 'NotFoundError') {
    return say(
      `«${name}» ya no está donde estaba. Descarga una copia para no perder los cambios.`,
      `“${name}” is no longer where it was. Download a copy to keep your changes.`
    );
  }
  return say(
    `No se pudo guardar en «${name}». Puede estar abierto en otro programa: ciérralo e inténtalo otra vez, o descarga una copia.`,
    `“${name}” couldn't be saved. It may be open in another program: close it and try again, or download a copy.`
  );
}

/**
 * Pregunta antes de reemplazar. Devuelve el archivo guardado, o nada si hay que
 * descargar la copia. Cerrar la ventana cuenta como copia: así no se pierde nada.
 */
export async function askToSave(
  original: Original,
  blob: Blob
): Promise<File | undefined> {
  if (!(await isCertain(original))) return undefined;
  const { file, handle } = original;
  const { name } = file;
  const box = dialog('np-save', say('Guardar los cambios', 'Save changes'));
  const text = element(
    'p',
    '',
    say(
      `¿Los guardamos en «${name}»? El archivo original se reemplaza y no se puede deshacer.`,
      `Save them to “${name}”? The original file is replaced and this can't be undone.`
    )
  );
  const warning = element('p', 'np-save-warning');
  warning.setAttribute('role', 'alert');
  const copy = textButton(
    say('Descargar una copia', 'Download a copy'),
    'np-btn is-plain'
  );
  const replace = textButton(
    say('Guardar en el original', 'Save to the original'),
    'np-btn'
  );
  // Con archivos pesados tarda un poco: mientras tanto se puede descargar.
  replace.disabled = true;
  void findLosses(file, blob)
    .then((losses) => {
      warning.textContent = losses.join(' ');
    })
    .catch((error: unknown) =>
      console.warn('No se pudo comparar con el original:', error)
    )
    .finally(() => {
      replace.disabled = false;
    });
  const buttons = element('div', 'np-dialog-buttons');
  buttons.append(copy, replace);
  box.append(text, warning, buttons);

  return new Promise((resolve) => {
    let saved: File | undefined;
    let saving = false;
    let sure = false;

    const save = async (): Promise<void> => {
      // Primero el permiso: el navegador solo lo pide justo después del clic.
      const permission = await handle.requestPermission?.({
        mode: 'readwrite',
      });
      if (permission && permission !== 'granted') {
        throw new DOMException('Sin permiso', 'NotAllowedError');
      }
      if (!sure && (await changedSince(original))) {
        sure = true;
        warning.textContent = say(
          'Ese archivo cambió después de que lo abriste. Si lo reemplazas, se pierden esos otros cambios.',
          'That file changed after you opened it. Replacing it loses those other changes.'
        );
        replace.textContent = say(
          'Reemplazar de todas formas',
          'Replace anyway'
        );
        return;
      }
      saved = await write(original, blob);
      box.close();
    };

    replace.addEventListener('click', () => {
      saving = true;
      copy.disabled = replace.disabled = true;
      save()
        .catch((error: unknown) => {
          console.warn('No se pudo guardar en el original:', error);
          warning.textContent = explain(error, name);
        })
        .finally(() => {
          saving = false;
          copy.disabled = replace.disabled = false;
        });
    });
    copy.addEventListener('click', () => box.close());
    box.addEventListener('cancel', (event) => {
      if (saving) event.preventDefault();
    });
    box.addEventListener('close', () => resolve(saved));
    box.showModal();
  });
}

/** Los visores de firmar y de formularios descargan por su cuenta: aquí pasan
    por el mismo camino que las demás herramientas. */
export function captureViewer(
  frame: HTMLIFrameElement,
  deliver: (blob: Blob, download: () => void) => void
): void {
  frame.addEventListener('load', () => {
    const app = (frame.contentWindow as ViewerWindow | null)
      ?.PDFViewerApplication;
    void app?.initializedPromise
      ?.then(() => {
        const manager = app.downloadManager;
        if (!manager) return;
        const download = manager.download.bind(manager);
        manager.download = (data, url, filename) => {
          const original = (): void => download(data, url, filename);
          if (!data) original();
          else deliver(new Blob([data], { type: 'application/pdf' }), original);
        };
      })
      .catch((error: unknown) => console.warn('Visor:', error));
  });
}
