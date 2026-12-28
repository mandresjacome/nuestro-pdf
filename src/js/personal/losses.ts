import { say } from './actions';

/**
 * Qué se perdería al reemplazar el original. Algunas herramientas arman el
 * documento de nuevo y dejan por fuera campos, marcadores o adjuntos: en una
 * copia no es grave, pero en el original no se podrían recuperar.
 */
const CHUNK = 8 * 1024 * 1024;

async function contains(file: Blob, mark: string): Promise<boolean> {
  const decoder = new TextDecoder('latin1');
  for (let at = 0; at < file.size; at += CHUNK) {
    const part = file.slice(at, at + CHUNK + mark.length);
    if (decoder.decode(await part.arrayBuffer()).includes(mark)) return true;
  }
  return false;
}

export async function sameBytes(one: Blob, other: Blob): Promise<boolean> {
  if (one.size !== other.size) return false;
  for (let at = 0; at < one.size; at += CHUNK) {
    const [a, b] = await Promise.all(
      [one, other].map(
        async (blob) =>
          new Uint8Array(await blob.slice(at, at + CHUNK).arrayBuffer())
      )
    );
    if (a.some((byte, index) => byte !== b[index])) return false;
  }
  return true;
}

interface Extras {
  fields: boolean;
  bookmarks: boolean;
  attachments: boolean;
}

/** Nada si no se puede leer, por ejemplo porque tiene contraseña. */
async function extrasOf(file: Blob): Promise<Extras | undefined> {
  try {
    await import('../utils/setup-pdf-worker');
    const { getPDFDocument } = await import('../utils/helpers');
    const task = getPDFDocument({ data: await file.arrayBuffer() });
    try {
      const pdf = await task.promise;
      const [fields, outline, attachments] = await Promise.all([
        pdf.getFieldObjects(),
        pdf.getOutline(),
        pdf.getAttachments(),
      ]);
      return {
        fields: Object.keys(fields ?? {}).length > 0,
        bookmarks: (outline ?? []).length > 0,
        attachments: Object.keys(attachments ?? {}).length > 0,
      };
    } finally {
      await task.destroy();
    }
  } catch {
    return undefined;
  }
}

const join = (parts: string[]): string =>
  parts.length < 2
    ? parts.join('')
    : `${parts.slice(0, -1).join(', ')} ${say('ni', 'or')} ${parts.at(-1)}`;

/** Frases listas para mostrar; vacío si el nuevo conserva todo. */
export async function findLosses(before: Blob, after: Blob): Promise<string[]> {
  const losses: string[] = [];
  if (
    (await contains(before, '/Encrypt')) &&
    !(await contains(after, '/Encrypt'))
  ) {
    losses.push(
      say(
        'El original tiene contraseña y el nuevo queda sin ella.',
        'The original has a password and the new one will not.'
      )
    );
  }
  // Solo sigue siendo válida si el documento firmado queda entero al comienzo.
  if (
    (await contains(before, '/ByteRange')) &&
    !(await sameBytes(before, after.slice(0, before.size)))
  ) {
    losses.push(
      say(
        'El original tiene una firma digital que deja de ser válida.',
        'The original has a digital signature that will no longer be valid.'
      )
    );
  }
  const [old, now] = await Promise.all([extrasOf(before), extrasOf(after)]);
  if (old && now) {
    const missing = [
      old.fields &&
        !now.fields &&
        say('los campos para rellenar', 'fillable fields'),
      old.bookmarks && !now.bookmarks && say('los marcadores', 'bookmarks'),
      old.attachments && !now.attachments && say('los adjuntos', 'attachments'),
    ].filter((part): part is string => Boolean(part));
    if (missing.length > 0) {
      losses.push(
        say(
          `En el nuevo no quedan ${join(missing)} del original.`,
          `The new one won't keep the original's ${join(missing)}.`
        )
      );
    }
  }
  return losses;
}
