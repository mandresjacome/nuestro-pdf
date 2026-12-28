import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileHandle } from '../js/personal/handles';

const ORIGINAL = 'original';

function disk(content = ORIGINAL, lastModified = 1) {
  const state = { content, lastModified };
  const handle = {
    requestPermission: vi.fn(async () => 'granted'),
    getFile: async () =>
      new File([state.content], 'contrato.pdf', {
        lastModified: state.lastModified,
      }),
    isSameEntry: async (other: unknown) => other === handle,
    createWritable: async () => {
      let next = '';
      return {
        write: async (blob: Blob) => {
          next = await blob.text();
        },
        close: async () => {
          state.content = next;
          state.lastModified += 1;
        },
        abort: async (): Promise<void> => {},
      };
    },
  };
  return { state, handle: handle as unknown as FileHandle };
}

const pdf = (name = 'contrato.pdf', content = ORIGINAL): File =>
  new File([content], name, { type: 'application/pdf', lastModified: 1 });
const show = (...names: string[]): void => {
  document.getElementById('file-display-area')?.replaceChildren(
    ...names.map((name) => {
      const row = document.createElement('div');
      row.textContent = name;
      return row;
    })
  );
};
const press = async (index: number): Promise<void> => {
  const button = await vi.waitFor(() => {
    const found =
      document.querySelectorAll<HTMLButtonElement>('#np-save button')[index];
    expect(found?.disabled).toBe(false);
    return found;
  });
  button.click();
};
const RESULT = new Blob(['cambiado'], { type: 'application/pdf' });

/** Página nueva: lo abierto antes no cuenta. */
async function start(tool = 'rotate-pdf') {
  vi.resetModules();
  window.history.replaceState(null, '', `/es/${tool}`);
  document.body.innerHTML = '<div id="file-display-area"></div>';
  const { linkHandle } = await import('../js/personal/handles');
  return { linkHandle, ...(await import('../js/personal/save')) };
}

describe('guardar en el archivo original', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function () {};
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
  });
  afterEach(() => vi.restoreAllMocks());

  it('reemplaza el original solo después de preguntar', async () => {
    const page = await start();
    const { state, handle } = disk();
    page.trackOpened([page.linkHandle(pdf(), handle)]);
    show('contrato.pdf');
    const original = page.findOriginal();
    expect(original).toBeDefined();
    const answer = page.askToSave(original!, RESULT);
    await vi.waitFor(() =>
      expect(document.querySelector('#np-save')).not.toBeNull()
    );
    expect(state.content).toBe(ORIGINAL);
    await press(1);
    expect((await answer)?.name).toBe('contrato.pdf');
    expect(state.content).toBe('cambiado');
  });

  it('con la copia, el original no se toca', async () => {
    const page = await start();
    const { state, handle } = disk();
    page.trackOpened([page.linkHandle(pdf(), handle)]);
    show('contrato.pdf');
    const answer = page.askToSave(page.findOriginal()!, RESULT);
    await press(0);
    expect(await answer).toBeUndefined();
    expect(state.content).toBe(ORIGINAL);
  });

  it('avisa si el archivo cambió después de abrirlo', async () => {
    const page = await start();
    const { state, handle } = disk('otra versión', 9);
    page.trackOpened([page.linkHandle(pdf(), handle)]);
    show('contrato.pdf');
    const answer = page.askToSave(page.findOriginal()!, RESULT);
    await press(1);
    await vi.waitFor(() =>
      expect(document.querySelector('.np-save-warning')?.textContent).not.toBe(
        ''
      )
    );
    expect(state.content).toBe('otra versión');
    await press(1);
    expect(await answer).toBeDefined();
    expect(state.content).toBe('cambiado');
  });

  it('sin permiso, el original no se toca', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const page = await start();
    const { state, handle } = disk();
    vi.mocked(handle.requestPermission!).mockResolvedValue('denied');
    page.trackOpened([page.linkHandle(pdf(), handle)]);
    show('contrato.pdf');
    const answer = page.askToSave(page.findOriginal()!, RESULT);
    await press(1);
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(state.content).toBe(ORIGINAL);
    await press(0);
    expect(await answer).toBeUndefined();
  });

  it('no lo ofrece si no es seguro cuál es el original', async () => {
    const page = await start();
    page.trackOpened([pdf()]);
    show('contrato.pdf');
    expect(page.findOriginal(), 'sin acceso').toBeUndefined();

    const two = await start();
    two.trackOpened([two.linkHandle(pdf(), disk().handle)]);
    two.trackOpened([two.linkHandle(pdf(), disk().handle)]);
    show('contrato.pdf');
    const found = two.findOriginal();
    expect(await two.askToSave(found!, RESULT), 'mismo nombre').toBeUndefined();
    expect(document.querySelector('#np-save')).toBeNull();

    const other = await start();
    other.trackOpened([other.linkHandle(pdf(), disk().handle)]);
    show('otro.pdf');
    expect(other.findOriginal(), 'ya no está abierto').toBeUndefined();

    const merge = await start('merge-pdf');
    merge.trackOpened([merge.linkHandle(pdf(), disk().handle)]);
    show('contrato.pdf');
    expect(merge.findOriginal(), 'documento distinto').toBeUndefined();
  });

  it('con varios abiertos no reemplaza ninguno', async () => {
    const page = await start('compress-pdf');
    page.trackOpened([
      page.linkHandle(pdf('uno.pdf'), disk().handle),
      page.linkHandle(pdf('dos.pdf'), disk().handle),
    ]);
    show('uno.pdf', 'dos.pdf');
    expect(page.findOriginal()).toBeUndefined();
    show('uno.pdf');
    expect(page.findOriginal()?.file.name).toBe('uno.pdf');
  });

  it('avisa si el nuevo pierde la contraseña o la firma digital', async () => {
    const { findLosses } = await import('../js/personal/losses');
    const secret = new Blob(['trailer /Encrypt 5 0 R']);
    expect((await findLosses(secret, RESULT)).join()).toContain('password');
    expect(await findLosses(secret, secret)).toEqual([]);
    const signed = new Blob(['/ByteRange [0 1 2 3]']);
    expect((await findLosses(signed, RESULT)).join()).toContain('signature');
    expect(await findLosses(signed, new Blob([signed, 'más']))).toEqual([]);
  });

  it('incluye las de uso diario y todas existen', async () => {
    const { SAVEABLE } = await start();
    for (const daily of ['sign-pdf', 'edit-pdf', 'edit-pdf-text']) {
      expect(SAVEABLE).toContain(daily);
    }
    for (const tool of SAVEABLE) {
      expect(
        fs.existsSync(path.resolve('src/pages', `${tool}.html`)),
        tool
      ).toBe(true);
    }
  });
});
