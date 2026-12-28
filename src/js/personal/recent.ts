import { kindOf } from './actions';

/**
 * Archivos recientes. Quedan solo en este navegador; nada se sube a internet.
 * En Chrome y Edge de computador se guarda el acceso al archivo y se abre
 * siempre su versión actual. Los demás no lo permiten: ahí se guarda una copia.
 */
const DB_NAME = 'nuestro-pdf-recientes';
const LIST = 'lista';
const COPIES = 'copias';
export const MAX_RECENT = 6;
/** Una copia más pesada llenaría el espacio del navegador. */
const MAX_COPY_BYTES = 60 * 1024 * 1024;

/** Lo que TypeScript todavía no trae de los permisos de archivos. */
export type FileHandle = FileSystemFileHandle & {
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>;
};
type Handles = (FileHandle | undefined)[];

export interface Recent {
  id: string;
  name: string;
  type: string;
  size: number;
  lastModified: number;
  at: number;
  /** Sin él, lo que hay es una copia. */
  handle?: FileHandle;
}

function withStores<T>(
  mode: IDBTransactionMode,
  run: (list: IDBObjectStore, copies: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore(LIST, { keyPath: 'id' });
      open.result.createObjectStore(COPIES);
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction([LIST, COPIES], mode);
      const request = run(tx.objectStore(LIST), tx.objectStore(COPIES));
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

export async function listRecent(): Promise<Recent[]> {
  const all = await withStores<Recent[]>('readonly', (list) => list.getAll());
  return all.sort((a, b) => b.at - a.at);
}

export const forget = (id: string): Promise<unknown> =>
  withStores('readwrite', (list, copies) => {
    copies.delete(id);
    return list.delete(id);
  });

export const forgetAll = (): Promise<unknown> =>
  withStores('readwrite', (list, copies) => {
    copies.clear();
    return list.clear();
  });

async function isSame(
  known: Recent,
  file: File,
  handle?: FileHandle
): Promise<boolean> {
  if (known.handle && handle) return known.handle.isSameEntry(handle);
  return known.name === file.name && known.size === file.size;
}

async function save(
  file: File,
  given: FileHandle | undefined,
  at: number
): Promise<void> {
  const known = await listRecent();
  // Abierto antes desde la portada y ahora en una herramienta, que solo da el
  // archivo: el acceso que ya se tenía sigue sirviendo.
  const handle =
    given ??
    known.find(
      (item) =>
        item.name === file.name &&
        item.size === file.size &&
        item.lastModified === file.lastModified
    )?.handle;
  if (!handle && file.size > MAX_COPY_BYTES) return;
  // Los bytes y no el File, por lo mismo que en handoff.ts.
  const copy = handle ? undefined : await file.arrayBuffer();
  const old: string[] = [];
  const kept: Recent[] = [];
  for (const item of known) {
    if (await isSame(item, file, handle)) old.push(item.id);
    else kept.push(item);
  }
  old.push(...kept.slice(MAX_RECENT - 1).map(({ id }) => id));
  const recent: Recent = {
    id: crypto.randomUUID(),
    name: file.name,
    type: file.type,
    size: file.size,
    lastModified: file.lastModified,
    at,
    ...(handle && { handle }),
  };
  await withStores('readwrite', (list, copies) => {
    for (const id of old) {
      list.delete(id);
      copies.delete(id);
    }
    if (copy) copies.put(copy, recent.id);
    return list.put(recent);
  });
}

let pending: Promise<void> = Promise.resolve();

/** Los pone de primeros en la lista. Si algo falla, abrir el archivo no se afecta. */
export function remember(
  files: File[],
  handles: Handles | Promise<Handles> = []
): Promise<void> {
  const now = Date.now();
  pending = pending
    .then(async () => {
      const known = await handles;
      const usable = files
        .map((file, index) => ({ file, handle: known[index] }))
        .filter(({ file }) => kindOf(file) !== null)
        .slice(0, MAX_RECENT);
      // Del último al primero, para que queden en el orden en que se abrieron.
      for (const [index, { file, handle }] of [...usable.entries()].reverse()) {
        await save(file, handle, now - index);
      }
    })
    .catch((error: unknown) =>
      console.warn('No se pudo guardar en los recientes:', error)
    );
  return pending;
}

/** Acceso a los archivos soltados. Hay que pedirlo durante el mismo evento. */
export function droppedHandles(
  transfer: DataTransfer | null
): Promise<Handles> {
  const items = [...(transfer?.items ?? [])].filter(
    (item) => item.kind === 'file'
  ) as (DataTransferItem & {
    getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
  })[];
  return Promise.all(
    items.map(async (item) => {
      const handle = await item
        .getAsFileSystemHandle?.()
        .catch((): null => null);
      return handle?.kind === 'file' ? (handle as FileHandle) : undefined;
    })
  );
}

/** Falla con «NotAllowedError» sin permiso y con «NotFoundError» si ya no está. */
export async function openRecent(recent: Recent): Promise<File> {
  const { handle, name, type, lastModified } = recent;
  if (handle) {
    const permission = await handle.requestPermission?.({ mode: 'read' });
    if (permission && permission !== 'granted') {
      throw new DOMException('Sin permiso', 'NotAllowedError');
    }
    return handle.getFile();
  }
  const copy = await withStores<ArrayBuffer | undefined>(
    'readonly',
    (_, copies) => copies.get(recent.id)
  );
  if (!copy) throw new DOMException('Sin copia', 'NotFoundError');
  return new File([copy], name, { type, lastModified });
}
