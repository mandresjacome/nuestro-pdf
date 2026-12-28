import { ACTIONS, isSpanish, labels, say } from './actions';
import { currentPage, takeFiles } from './handoff';
import { handleOf, hasOwnPicker, linkHandle, pickFiles } from './handles';
import { go, setPanelFiles } from './panel';
import { droppedHandles, remember } from './recent';
import { askToSave, captureViewer, findOriginal, trackOpened } from './save';
import { connectSignatures, initSignatures } from './signatures';
import { t, trText } from '../i18n/i18n';
import { downloadFile } from '../utils/helpers';

export const DOWNLOADED_EVENT = 'nuestro-pdf:downloaded';
/** Sale antes de descargar; quien lo cancela se encarga del resultado. */
const RESULT_EVENT = 'nuestro-pdf:result';

interface Result {
  blob: Blob;
  filename: string;
}

/** Cumple el atributo «accept» del selector de archivos. */
function accepted(file: File, accept: string): boolean {
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) =>
    rule.startsWith('.')
      ? name.endsWith(rule)
      : rule.endsWith('/*')
        ? type.startsWith(rule.slice(0, -1))
        : type === rule
  );
}

/** Selectores de archivos de las pantallas de BentoPDF; el primero es el principal. */
const PICKER = [
  '#file-input',
  '#pdf-file-input',
  '#pdfFile',
  '#pdfFiles',
  '#pdfFileInput',
  '#file-input-1',
  '#base-file-input',
].join(', ');
/** Comparar y superponer piden el segundo archivo aparte. */
const SECOND_PICKER = '#file-input-2, #overlay-file-input';

/** Mientras se entrega un archivo que ya venía abierto. */
let giving = false;

function give(input: HTMLInputElement, files: File[]): void {
  const transfer = new DataTransfer();
  files.forEach((file) => transfer.items.add(file));
  input.files = transfer.files;
  // El navegador puede entregar otros objetos para los mismos archivos.
  [...input.files].forEach((file, index) =>
    linkHandle(file, handleOf(files[index]))
  );
  giving = true;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  giving = false;
}

async function receive(): Promise<void> {
  const input = document.querySelector<HTMLInputElement>(PICKER);
  if (!input) return;
  const files = (await takeFiles())
    .map((file) =>
      file.type || !file.name.toLowerCase().endsWith('.pdf')
        ? file
        : linkHandle(
            new File([file], file.name, {
              type: 'application/pdf',
              lastModified: file.lastModified,
            }),
            handleOf(file)
          )
    )
    .filter((file) => accepted(file, input.accept));
  if (files.length === 0) return;
  give(input, input.multiple ? files : files.slice(0, 1));
  const second = document.querySelector<HTMLInputElement>(SECOND_PICKER);
  if (second && files[1]) give(second, [files[1]]);
}

const NEXT = ['compress-pdf', 'sign-pdf', 'merge-pdf', 'protect-pdf'];

function offerNext(file: File, saved = false): void {
  document.getElementById('np-next')?.remove();
  const bar = document.createElement('div');
  bar.id = 'np-next';
  bar.setAttribute('role', 'status');
  const text = document.createElement('p');
  const name = document.createElement('strong');
  name.textContent = file.name;
  text.append(
    name,
    ` ${
      saved
        ? say(
            'quedó guardado. ¿Seguimos con él?',
            'was saved. Keep going with it?'
          )
        : say(
            'se descargó. ¿Seguimos con él?',
            'was downloaded. Keep going with it?'
          )
    }`
  );

  const buttons = document.createElement('div');
  const addButton = (label: string, tool: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.tool = tool;
    button.addEventListener('click', () => void go(tool, [file]));
    buttons.append(button);
  };
  const here = currentPage();
  NEXT.filter((tool) => tool !== here)
    .slice(0, 3)
    .forEach((tool) => {
      const action = ACTIONS.find((candidate) => candidate.tool === tool);
      if (action) addButton(labels(action)[0], tool);
    });
  addButton(say('Otra cosa', 'Something else'), 'index');

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'np-close';
  close.setAttribute('aria-label', say('Cerrar', 'Close'));
  close.textContent = '×';
  close.addEventListener('click', () => bar.remove());
  bar.append(text, buttons, close);
  document.body.append(bar);
}

function finish(file: File, saved = false): void {
  offerNext(file, saved);
  setPanelFiles([file]);
}

/** El aviso de la herramienta dice que se descargó: ya guardado, sobra. */
function acceptSuccess(): void {
  const title = document.getElementById('alert-title')?.textContent;
  const alert = document.getElementById('alert-modal');
  if (!alert || alert.classList.contains('hidden')) return;
  if (title === trText('Success') || title === t('common.success')) {
    document.getElementById('alert-ok')?.click();
  }
}

/** Mientras se pregunta por un resultado, los demás se descargan. */
let asking = false;

/** Ofrece guardar en el original. Devuelve falso si solo se puede descargar. */
function keep({ blob, filename }: Result, download: () => void): boolean {
  if (asking || !filename.toLowerCase().endsWith('.pdf')) return false;
  const original = findOriginal();
  if (!original) return false;
  asking = true;
  askToSave(original, blob)
    .catch((error: unknown): undefined => {
      console.warn('No se pudo ofrecer guardar en el original:', error);
    })
    .then((saved) => {
      asking = false;
      if (!saved) {
        download();
        return;
      }
      acceptSuccess();
      finish(saved, true);
      void remember([saved]);
    })
    .catch((error: unknown) => console.warn(error));
  return true;
}

function initSaving(): void {
  let direct = false;
  window.addEventListener(RESULT_EVENT, (event) => {
    if (direct) return;
    const result = (event as CustomEvent<Result>).detail;
    const download = (): void => {
      direct = true;
      downloadFile(result.blob, result.filename);
      direct = false;
    };
    if (keep(result, download)) event.preventDefault();
  });
  // Todo lo que se abra cuenta, aunque sea por un botón propio de la
  // herramienta: así se nota si hay dos archivos con el mismo nombre.
  document.addEventListener(
    'change',
    (event) => {
      const { files } = event.target as HTMLInputElement;
      if (files) trackOpened([...files]);
    },
    true
  );
  window.addEventListener(
    'drop',
    (event) => trackOpened([...(event.dataTransfer?.files ?? [])]),
    true
  );
  // El selector de siempre no da acceso al archivo; el del navegador sí.
  document.addEventListener(
    'click',
    (event) => {
      const input = event.target as HTMLInputElement;
      if (
        !input.matches?.(PICKER) ||
        input.accept !== 'application/pdf' ||
        !hasOwnPicker()
      ) {
        return;
      }
      event.preventDefault();
      pickFiles({
        multiple: input.multiple,
        types: [{ accept: { 'application/pdf': ['.pdf'] } }],
      })
        .then((files) => {
          if (files.length === 0) return;
          give(input, files);
          void remember(files);
        })
        .catch((error: unknown) => {
          console.warn('No se pudo usar el selector del navegador:', error);
          input.click();
        });
    },
    true
  );
}

/** Al leer un escaneado, deja marcado el idioma de la app si no hay otro. */
function preselectOcrLanguage(): void {
  document.addEventListener('change', (event) => {
    if ((event.target as Element).id !== 'file-input') return;
    window.setTimeout(() => {
      if (document.querySelector('.lang-checkbox:checked')) return;
      const box = document.querySelector<HTMLInputElement>(
        `.lang-checkbox[value="${isSpanish() ? 'spa' : 'eng'}"]`
      );
      if (!box) return;
      box.checked = true;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }, 300);
  });
}

/** El panel lleva a la siguiente herramienta el archivo que está abierto, y la
    portada lo muestra en los recientes. */
function followFiles(): void {
  document.addEventListener(
    'change',
    (event) => {
      const input = event.target as HTMLInputElement;
      if (!input.files?.length) return;
      const files = [...input.files];
      if (input.matches(PICKER)) setPanelFiles(files);
      if (!giving && input.matches(`${PICKER}, ${SECOND_PICKER}`)) {
        void remember(files);
      }
    },
    true
  );
  document.addEventListener(
    'drop',
    (event) => {
      const files = event.dataTransfer?.files;
      if (files?.length && (event.target as Element).closest('#drop-zone')) {
        setPanelFiles([...files]);
        void remember([...files], droppedHandles(event.dataTransfer));
      }
    },
    true
  );
}

/** El editor de Markdown trae su propio interruptor: se deja igual al tema. */
function matchMarkdownTheme(): void {
  const editor = document.querySelector('.md-editor');
  const light = document.documentElement.dataset.theme === 'light';
  if (editor && editor.classList.contains('light-mode') !== light) {
    document.getElementById('themeToggle')?.click();
  }
}

/** Al abrir un PDF, baja hasta el visor para que quepa entero en la pantalla. */
function showViewer(): void {
  const viewer = document.querySelector(
    '#canvas-container-sign, #pdf-viewer-container, #stamp-viewer-container'
  );
  if (!viewer) return;
  const signing = currentPage() === 'sign-pdf';
  const top = signing ? initSignatures(viewer) : viewer;
  new MutationObserver((changes) => {
    const frame = changes
      .flatMap((change) => [...change.addedNodes])
      .find((node) => node instanceof HTMLIFrameElement);
    if (!frame) return;
    if (signing) connectSignatures(frame);
    captureViewer(frame, (blob, download) => {
      const filename = 'documento.pdf';
      if (!keep({ blob, filename }, download)) download();
    });
    requestAnimationFrame(() => top.scrollIntoView({ block: 'start' }));
  }).observe(viewer, { childList: true });
}

export function initToolPage(): void {
  initSaving();
  followFiles();
  showViewer();
  if (currentPage() === 'sign-pdf') {
    // Pide al navegador que no borre las firmas guardadas para ganar espacio.
    void navigator.storage?.persist?.().catch(() => false);
  }
  if (currentPage() === 'markdown-to-pdf') {
    window.setTimeout(matchMarkdownTheme, 500);
    window.addEventListener('np-theme', matchMarkdownTheme);
  }
  if (currentPage() === 'ocr-pdf') preselectOcrLanguage();
  window.addEventListener(DOWNLOADED_EVENT, (event) => {
    const { blob, filename } = (event as CustomEvent<Result>).detail;
    if (!filename.toLowerCase().endsWith('.pdf')) return;
    finish(new File([blob], filename, { type: 'application/pdf' }));
  });
  const start = (): void => {
    window.setTimeout(() => {
      receive().catch((error: unknown) => console.warn(error));
    }, 200);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
