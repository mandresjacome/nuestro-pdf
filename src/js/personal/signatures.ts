/**
 * «Mis firmas»: las firmas guardadas en este equipo, encima del visor.
 * Se ponen en el documento como imagen sin fondo. El visor de BentoPDF, en
 * cambio, calca las fotos y las rellena de negro.
 */
import { showAlert } from '../ui.js';
import { say } from './actions';
import { element, icon, iconButton } from './dom';
import {
  cutSignature,
  fitSignature,
  readPhoto,
  type Pixels,
} from './signature-image';
import { PLAIN, readPage, type PageLook } from './signature-look';

const DB_NAME = 'nuestro-pdf-firmas';
const STORE = 'firmas';
const STAMP = 13; // AnnotationEditorType.STAMP de pdf.js
/** Tamaño con que entra al documento, en puntos (1 cm son unos 28). */
const MAX_WIDTH = 150;
const MAX_HEIGHT = 50;

interface Signature {
  id: string;
  name: string;
  width: number;
  height: number;
  /** PNG en bytes: Safari no guarda archivos en ventana privada. */
  png: ArrayBuffer;
  at: number;
}

interface Viewport {
  scale: number;
  rotation: number;
  width: number;
  height: number;
  convertToPdfPoint(x: number, y: number): [number, number];
}

interface EditorManager {
  currentPageIndex: number;
  /** Capa editable de la página; no existe hasta que la página se dibuja. */
  currentLayer?: object;
  paste(event: {
    preventDefault(): void;
    clipboardData: { items: []; getData(type: string): string };
  }): Promise<void>;
}

interface ViewerPage {
  getViewport(options: { scale: number }): { width: number; height: number };
  render(options: Record<string, unknown>): { promise: Promise<void> };
}

interface ViewerDocument {
  getPage(number: number): Promise<ViewerPage>;
}

interface ViewerApp {
  pdfDocument: ViewerDocument;
  eventBus: {
    _on(name: string, run: (event: { mode?: number }) => void): void;
    dispatch(name: string, detail: Record<string, unknown>): void;
  };
  pdfViewer: {
    _layerProperties: { annotationEditorUIManager?: EditorManager };
    annotationEditorMode: number;
    container: HTMLElement;
    getPageView(
      index: number
    ): { div: HTMLElement; viewport: Viewport } | undefined;
  };
}

interface Editor {
  app: ViewerApp;
  manager: EditorManager;
}

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore(STORE, { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

const save = (signature: Signature) =>
  withStore('readwrite', (store) => store.put(signature));

let signatures: Signature[] = [];
const thumbnails = new Map<string, string>();
const stamps = new Map<string, Stamp>();
let viewerFrame: HTMLIFrameElement | null = null;
let strip: HTMLElement;
let status: HTMLElement;

const toBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG vacío'))),
      'image/png'
    )
  );

function thumbnail(signature: Signature): HTMLImageElement {
  let url = thumbnails.get(signature.id);
  if (!url) {
    url = URL.createObjectURL(new Blob([signature.png], { type: 'image/png' }));
    thumbnails.set(signature.id, url);
  }
  const image = element('img');
  image.src = url;
  image.alt = '';
  return image;
}

/** Imagen lista para el visor y los puntos que ocupa en el documento. */
interface Stamp {
  url: string;
  width: number;
  height: number;
}

async function stampFor(signature: Signature, look: PageLook): Promise<Stamp> {
  const key = [
    signature.id,
    look.blur.toFixed(2),
    Math.round(look.black / 8),
  ].join(' ');
  const known = stamps.get(key);
  if (known) return known;
  const image = thumbnail(signature);
  await image.decode();
  const fit = Math.min(
    MAX_WIDTH / signature.width,
    MAX_HEIGHT / signature.height
  );
  const { canvas, width, height } = fitSignature(
    image,
    signature.height * fit,
    look
  );
  const url = URL.createObjectURL(await toBlob(canvas));
  const stamp = { url, width, height };
  stamps.set(key, stamp);
  return stamp;
}

const looks = new WeakMap<object, Map<number, PageLook>>();

/** Cómo es la hoja que se está viendo: escaneada o digital, nítida o borrosa. */
async function lookAt(
  document: ViewerDocument,
  index: number,
  canvas: HTMLCanvasElement
): Promise<PageLook> {
  const known = looks.get(document) ?? new Map<number, PageLook>();
  looks.set(document, known);
  const seen = known.get(index);
  if (seen) return seen;
  const page = await document.getPage(index + 1);
  const { width, height } = page.getViewport({ scale: 1 });
  const scale = Math.min(3, Math.sqrt(4_500_000 / (width * height)));
  const viewport = page.getViewport({ scale });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const canvasContext = canvas.getContext('2d', { willReadFrequently: true });
  if (!canvasContext) return PLAIN;
  await page.render({ canvas, canvasContext, viewport }).promise;
  const look = readPage(
    canvasContext.getImageData(0, 0, canvas.width, canvas.height),
    scale
  );
  known.set(index, look);
  return look;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Espera al editor del visor. Se le pregunta directamente: el aviso
 * «annotationeditoruimanager» a veces sale antes de que podamos escucharlo.
 */
async function editorReady(frame: HTMLIFrameElement | null): Promise<Editor> {
  for (let tries = 0; frame?.isConnected && tries < 200; tries += 1) {
    const app = (
      frame.contentWindow as
        | (Window & { PDFViewerApplication?: Partial<ViewerApp> })
        | null
    )?.PDFViewerApplication;
    if (app?.eventBus && app.pdfViewer) {
      const manager = app.pdfViewer._layerProperties.annotationEditorUIManager;
      if (manager && app.pdfViewer.getPageView(manager.currentPageIndex)) {
        return { app: app as ViewerApp, manager };
      }
    }
    await wait(100);
  }
  throw new Error('El visor todavía está abriendo');
}

/** Deja el visor en modo imagen; insiste si al abrir se le cruza otro modo. */
async function editingImages({ app, manager }: Editor) {
  const { eventBus, pdfViewer } = app;
  let ready = pdfViewer.annotationEditorMode === STAMP;
  if (ready && manager.currentLayer) return;
  eventBus._on('annotationeditormodechanged', ({ mode }) => {
    ready = mode === STAMP;
  });
  for (
    let tries = 0;
    tries < 100 && !(ready && manager.currentLayer);
    tries += 1
  ) {
    if (pdfViewer.annotationEditorMode !== STAMP) {
      eventBus.dispatch('switchannotationeditormode', {
        source: window,
        mode: STAMP,
      });
    }
    await wait(100);
  }
  if (!ready || !manager.currentLayer) {
    throw new Error('El visor no respondió');
  }
}

type Rect = [number, number, number, number];

/**
 * En páginas giradas 90° o 270° el visor ubica la imagen por una esquina, pero
 * toma el ancho y el alto sin girar: hay que dárselos como se ven.
 */
function editorRect(
  rect: Rect,
  rotation: number,
  width: number,
  height: number
): Rect {
  const [x1, y1, x2, y2] = rect;
  if (rotation === 90) return [x1, y1, x1 + width, y1 + height];
  if (rotation === 270) return [x2 - width, y2 - height, x2, y2];
  return rect;
}

/** Pone la firma en el centro de lo que se está viendo de la página. */
async function place(signature: Signature): Promise<void> {
  const { app, manager } = await editorReady(viewerFrame);
  const doc = app.pdfViewer.container.ownerDocument;
  // Si la hoja tarda o no se puede medir, la firma entra sin adaptar.
  const look = await Promise.race([
    lookAt(
      app.pdfDocument,
      manager.currentPageIndex,
      doc.createElement('canvas')
    ).catch(() => PLAIN),
    wait(6000).then(() => PLAIN),
  ]);
  const size = await stampFor(signature, look);
  await editingImages({ app, manager });
  doc.getElementById('editorStampParamsToolbar')?.classList.add('hidden');

  const page = app.pdfViewer.getPageView(manager.currentPageIndex);
  if (!page) throw new Error('La página todavía no está lista');
  const { viewport } = page;
  const sheet = page.div.getBoundingClientRect();
  const view = app.pdfViewer.container.getBoundingClientRect();
  const width = size.width * viewport.scale;
  const height = size.height * viewport.scale;
  const middle = (from: number, to: number, origin: number, limit: number) =>
    Math.min(limit, Math.max(0, (from + to) / 2 - origin));
  const x = middle(
    Math.max(sheet.left, view.left),
    Math.min(sheet.right, view.right),
    sheet.left,
    viewport.width
  );
  const y = middle(
    Math.max(sheet.top, view.top),
    Math.min(sheet.bottom, view.bottom),
    sheet.top,
    viewport.height
  );
  const [x1, y1] = viewport.convertToPdfPoint(x - width / 2, y - height / 2);
  const [x2, y2] = viewport.convertToPdfPoint(x + width / 2, y + height / 2);
  const data = JSON.stringify([
    {
      annotationType: STAMP,
      bitmapUrl: size.url,
      isSvg: false,
      pageIndex: manager.currentPageIndex,
      rect: editorRect(
        [
          Math.min(x1, x2),
          Math.min(y1, y2),
          Math.max(x1, x2),
          Math.max(y1, y2),
        ],
        viewport.rotation,
        size.width,
        size.height
      ),
      rotation: viewport.rotation,
    },
  ]);
  const placed = () => doc.querySelectorAll('.stampEditor').length;
  const before = placed();
  await manager.paste({
    preventDefault: () => undefined,
    clipboardData: { items: [], getData: () => data },
  });
  // El visor no avisa si falla: sin esto se creería firmado sin estarlo.
  if (placed() <= before) throw new Error('El visor no agregó la firma');
  doc.defaultView?.focus();
}

function announce(text: string): void {
  status.textContent = text;
}

function warn(text: string): void {
  render();
  showAlert(say('Mis firmas', 'My signatures'), text);
}

function render(): void {
  strip.replaceChildren(
    ...signatures.map((signature) => {
      const button = element('button', 'np-sign');
      button.type = 'button';
      const label = `${say('Poner', 'Place')} «${signature.name}»`;
      button.title = label;
      button.setAttribute('aria-label', label);
      button.append(thumbnail(signature));
      button.addEventListener('click', () => {
        // Sin esto el visor muestra la firma, pero la pierde al guardar.
        if (typeof OffscreenCanvas === 'undefined') {
          warn(
            say(
              'Este navegador es muy viejo para guardar firmas. Actualízalo o usa Chrome.',
              'This browser is too old to save signatures. Update it or use Chrome.'
            )
          );
          return;
        }
        button.disabled = true;
        place(signature)
          .then(() =>
            announce(
              say(
                'Arrástrala a su lugar y estírala desde una esquina.',
                'Drag it into place and resize it from a corner.'
              )
            )
          )
          .catch((error: unknown) => {
            console.warn('No se pudo poner la firma:', error);
            warn(
              say(
                'No se pudo poner la firma. Espera a que abra el documento e inténtalo otra vez.',
                'The signature could not be placed. Wait for the document to open and try again.'
              )
            );
          })
          .finally(() => (button.disabled = false));
      });
      return button;
    })
  );
  const manage = document.getElementById('np-signs-manage');
  if (manage) manage.hidden = signatures.length === 0;
  announce(
    signatures.length === 0
      ? say(
          'Sube una foto de tu firma en papel blanco: se le quita el fondo y queda guardada aquí.',
          'Upload a photo of your signature on white paper: the background is removed and it is kept here.'
        )
      : say('Toca una firma para ponerla.', 'Tap a signature to place it.')
  );
}

async function load(): Promise<void> {
  signatures = (
    await withStore<Signature[]>('readonly', (store) => store.getAll())
  ).sort((a, b) => a.at - b.at);
  render();
}

function dialog(id: string, title: string): HTMLDialogElement {
  document.getElementById(id)?.remove();
  const box = element('dialog', 'np-dialog');
  box.id = id;
  const heading = element('h2', '', title);
  heading.id = `${id}-title`;
  box.setAttribute('aria-labelledby', heading.id);
  box.append(heading);
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  return box;
}

function textButton(label: string, className: string): HTMLButtonElement {
  const button = element('button', className, label);
  button.type = 'button';
  return button;
}

/** Vista previa de la firma sin fondo, antes de guardarla. */
function review(photo: Pixels, suggested: string): void {
  const box = dialog('np-sign-new', say('Guardar firma', 'Save signature'));
  const paper = element('div', 'np-sign-paper');
  const missing = element(
    'p',
    'np-sign-missing',
    say(
      'No se ve ninguna firma. Mueve el control hacia «Conservar más».',
      'No signature found. Move the slider towards “Keep more”.'
    )
  );

  const cleaning = element('input');
  cleaning.type = 'range';
  cleaning.min = '0';
  cleaning.max = '1';
  cleaning.step = '0.05';
  cleaning.value = '0.5';
  const range = element('label', 'np-sign-range');
  range.append(
    element('span', '', say('Limpieza del papel', 'Paper cleanup')),
    cleaning
  );
  const ends = element('span', 'np-sign-ends');
  ends.append(
    element('span', '', say('Conservar más', 'Keep more')),
    element('span', '', say('Limpiar más', 'Clean more'))
  );
  range.append(ends);

  const name = element('input', 'np-sign-name');
  name.type = 'text';
  name.maxLength = 40;
  name.value = suggested;
  const field = element('label', 'np-sign-field');
  field.append(element('span', '', say('Nombre', 'Name')), name);

  const keep = textButton(say('Guardar', 'Save'), 'np-btn');
  const cancel = textButton(say('Cancelar', 'Cancel'), 'np-btn is-plain');
  cancel.addEventListener('click', () => box.close());
  const buttons = element('div', 'np-dialog-buttons');
  buttons.append(cancel, keep);

  const failed = element(
    'p',
    'np-sign-failed',
    say(
      'No se pudo guardar: el navegador no dio espacio. Inténtalo otra vez.',
      'It was not saved: the browser gave no storage. Try again.'
    )
  );
  failed.setAttribute('role', 'alert');
  failed.hidden = true;

  let cut: HTMLCanvasElement | null = null;
  const draw = () => {
    cut = cutSignature(photo, Number(cleaning.value));
    paper.replaceChildren(cut ?? missing);
    keep.disabled = !cut;
  };
  let pending = 0;
  cleaning.addEventListener('input', () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(draw, 80);
  });
  keep.addEventListener('click', () => {
    if (!cut) return;
    const canvas = cut;
    keep.disabled = true;
    toBlob(canvas)
      .then(async (blob) => {
        await save({
          id: crypto.randomUUID(),
          name: name.value.trim() || suggested,
          width: canvas.width,
          height: canvas.height,
          png: await blob.arrayBuffer(),
          at: Date.now(),
        });
        // Pide al navegador que no la borre para ganar espacio.
        void navigator.storage?.persist?.().catch(() => false);
        await load();
        box.close();
      })
      .catch((error: unknown) => {
        console.warn('No se pudo guardar la firma:', error);
        keep.disabled = false;
        failed.hidden = false;
      });
  });

  box.append(paper, range, field, failed, buttons);
  draw();
  box.showModal();
}

function pickPhoto(): void {
  const input = element('input');
  input.type = 'file';
  input.accept = 'image/*,.heic,.heif';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    announce(say('Quitando el fondo…', 'Removing the background…'));
    readPhoto(file)
      .then((photo) => {
        render();
        review(photo, `${say('Firma', 'Signature')} ${signatures.length + 1}`);
      })
      .catch((error: unknown) => {
        console.warn('No se pudo abrir la imagen:', error);
        warn(
          say(
            'No se pudo abrir esa imagen. Prueba con una JPG o PNG.',
            'That image could not be opened. Try a JPG or PNG.'
          )
        );
      });
  });
  input.click();
}

function manageRow(signature: Signature, box: HTMLDialogElement): HTMLElement {
  const row = element('li', 'np-sign-row');
  const paper = element('span', 'np-sign-thumb');
  paper.append(thumbnail(signature));

  const name = element('input', 'np-sign-name');
  name.type = 'text';
  name.maxLength = 40;
  name.value = signature.name;
  name.setAttribute('aria-label', say('Nombre de la firma', 'Signature name'));
  name.addEventListener('change', () => {
    signature.name = name.value.trim() || signature.name;
    name.value = signature.name;
    void save(signature).then(load);
  });

  const download = iconButton(
    'ph-download-simple',
    say('Descargar copia', 'Download a copy')
  );
  download.addEventListener('click', () => {
    const link = element('a');
    link.href = thumbnail(signature).src;
    link.download = `${signature.name.replace(/[\\/:*?"<>|]/g, '-')}.png`;
    link.click();
  });

  const remove = iconButton('ph-trash', say('Borrar', 'Delete'));
  const confirm = textButton(say('Borrar', 'Delete'), 'np-btn is-danger');
  confirm.hidden = true;
  remove.addEventListener('click', () => {
    remove.hidden = true;
    confirm.hidden = false;
    confirm.focus();
  });
  confirm.addEventListener('blur', () => {
    confirm.hidden = true;
    remove.hidden = false;
  });
  confirm.addEventListener('click', () => {
    void withStore('readwrite', (store) => store.delete(signature.id))
      .then(load)
      .then(() => {
        row.remove();
        if (signatures.length === 0) box.close();
      });
  });
  row.append(paper, name, download, remove, confirm);
  return row;
}

function manage(): void {
  const box = dialog('np-sign-list', say('Mis firmas', 'My signatures'));
  const list = element('ul', 'np-sign-rows');
  list.append(...signatures.map((signature) => manageRow(signature, box)));
  const done = textButton(say('Listo', 'Done'), 'np-btn');
  done.addEventListener('click', () => box.close());
  const buttons = element('div', 'np-dialog-buttons');
  buttons.append(done);
  box.append(
    list,
    element(
      'p',
      'np-dialog-version',
      say(
        'Quedan solo en este navegador. Descarga una copia para agregarlas en otro equipo o por si borras los datos de navegación.',
        'They stay in this browser only. Download a copy to add them on another computer, or in case you clear your browsing data.'
      )
    ),
    buttons
  );
  box.showModal();
}

/** Prepara el visor apenas abre el documento. */
export function connectSignatures(frame: HTMLIFrameElement): void {
  viewerFrame = frame;
  editorReady(frame)
    .then(() => {
      const doc = frame.contentDocument;
      if (!doc) return;
      // Las fotos se suben por «Mis firmas»: esta pestaña las calca de negro.
      const style = doc.createElement('style');
      style.textContent =
        '#addSignatureImageButton { display: none !important; }';
      doc.head.append(style);
      // BentoPDF muestra estos botones con el mismo aviso que se puede perder.
      doc.getElementById('editorModeButtons')?.classList.remove('hidden');
      for (const name of ['editorSignature', 'editorStamp']) {
        doc.getElementById(name)?.removeAttribute('hidden');
        doc.getElementById(`${name}Button`)?.removeAttribute('disabled');
      }
    })
    .catch((error: unknown) => console.warn('Visor de firmas:', error));
}

/** Barra «Mis firmas», justo encima del visor. */
export function initSignatures(viewer: Element): HTMLElement {
  const bar = element('section', 'np-signs');
  bar.id = 'np-signs';
  bar.setAttribute('aria-label', say('Mis firmas', 'My signatures'));
  const texts = element('div', 'np-signs-text');
  status = element('p');
  status.setAttribute('role', 'status');
  texts.append(
    element('strong', '', say('Mis firmas', 'My signatures')),
    status
  );
  strip = element('div', 'np-signs-strip');
  const add = textButton('', 'np-btn');
  add.append(icon('ph-plus'), say('Agregar', 'Add'));
  add.addEventListener('click', pickPhoto);
  const edit = iconButton(
    'ph-gear',
    say('Administrar mis firmas', 'Manage my signatures')
  );
  edit.id = 'np-signs-manage';
  edit.addEventListener('click', manage);
  bar.append(texts, strip, edit, add);
  viewer.before(bar);
  render();
  load().catch((error: unknown) =>
    console.warn('No se pudieron leer las firmas:', error)
  );
  return bar;
}
