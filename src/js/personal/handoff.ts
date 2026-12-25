/**
 * Paso de archivos entre pantallas.
 * Los archivos se guardan un momento en IndexedDB, dentro del propio navegador,
 * y se borran apenas los recibe la siguiente pantalla. Nada se sube a internet.
 */
const DB_NAME = 'nuestro-pdf';
const STORE = 'handoff';
const KEY = 'files';
const MARKER = 'nuestro-pdf-handoff';
const MAX_AGE_MS = 5 * 60 * 1000;

interface Marker {
  id: string;
  target: string;
  at: number;
}

interface StoredFiles {
  id: string;
  files: File[];
}

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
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

/** Nombre de la pantalla actual: «index» en la portada o el de la herramienta. */
export function currentPage(): string {
  const last = window.location.pathname.split('/').pop() ?? '';
  const name = last.replace(/\.html$/, '');
  return document.getElementById('tool-grid') ? 'index' : name;
}

export async function sendFiles(files: File[], target: string): Promise<void> {
  const marker: Marker = {
    id: crypto.randomUUID(),
    target,
    at: Date.now(),
  };
  await withStore('readwrite', (store) =>
    store.put({ id: marker.id, files } satisfies StoredFiles, KEY)
  );
  sessionStorage.setItem(MARKER, JSON.stringify(marker));
}

export async function clearFiles(): Promise<void> {
  sessionStorage.removeItem(MARKER);
  await withStore('readwrite', (store) => store.delete(KEY));
}

export async function takeFiles(): Promise<File[]> {
  let marker: Marker | null;
  try {
    marker = JSON.parse(sessionStorage.getItem(MARKER) ?? 'null') as Marker;
  } catch {
    marker = null;
  }
  if (
    !marker ||
    marker.target !== currentPage() ||
    Date.now() - marker.at > MAX_AGE_MS
  ) {
    return [];
  }
  const stored = await withStore<StoredFiles | undefined>('readonly', (store) =>
    store.get(KEY)
  );
  await clearFiles();
  return stored && stored.id === marker.id ? stored.files : [];
}

/** Dirección de una herramienta, conservando el idioma de la página actual. */
export function toolUrl(target: string): string {
  const { pathname } = window.location;
  const folder = pathname.slice(0, pathname.lastIndexOf('/') + 1);
  return folder + (target === 'index' ? '' : target);
}

export function openTool(target: string): void {
  window.location.href = toolUrl(target);
}
