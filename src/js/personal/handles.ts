/**
 * Acceso a los archivos del equipo. Chrome y Edge de computador lo entregan al
 * abrirlos, y con él se puede guardar encima del original. En los demás no hay.
 */

/** Lo que TypeScript todavía no trae de los permisos de archivos. */
export type FileHandle = FileSystemFileHandle & {
  requestPermission?(options: {
    mode: 'read' | 'readwrite';
  }): Promise<PermissionState>;
};

const known = new WeakMap<File, FileHandle>();

/** Recuerda de dónde salió el archivo mientras la página siga abierta. */
export function linkHandle(file: File, handle?: FileHandle): File {
  if (handle) known.set(file, handle);
  return file;
}

export const handleOf = (file: File): FileHandle | undefined => known.get(file);

interface PickerOptions {
  multiple: boolean;
  types?: { accept: Record<string, string[]> }[];
}

type Picker = (options: PickerOptions) => Promise<FileHandle[]>;

let failed = false;

const picker = (): Picker | undefined =>
  (window as Window & { showOpenFilePicker?: Picker }).showOpenFilePicker;

/** En pantallas táctiles es mejor el selector de siempre. */
export const hasOwnPicker = (): boolean =>
  !failed &&
  picker() !== undefined &&
  !window.matchMedia('(hover: none)').matches;

/**
 * Selector del navegador que sí da el acceso. Sin escoger nada, la lista llega
 * vacía; si no se puede usar, falla y ya no se vuelve a ofrecer.
 */
export async function pickFiles(options: PickerOptions): Promise<File[]> {
  try {
    const handles: FileHandle[] = (await picker()?.call(window, options)) ?? [];
    return await Promise.all(
      handles.map(async (handle) => linkHandle(await handle.getFile(), handle))
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return [];
    failed = true;
    throw error;
  }
}
