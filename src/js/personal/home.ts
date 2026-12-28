import {
  ALL,
  GROUPS,
  type FileKind,
  type Group,
  actionsFor,
  isSpanish,
  kindOf,
  labels,
  say,
  type Action,
} from './actions';
import { element, icon, iconButton } from './dom';
import { clearFiles, takeFiles } from './handoff';
import { go, isPlainClick, setPanelFiles, toolLink } from './panel';
import {
  type FileHandle,
  type Recent,
  droppedHandles,
  forget,
  forgetAll,
  listRecent,
  openRecent,
  remember,
} from './recent';
import type { Viewer } from './viewer';

const formatSize = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Solo existe en Chrome y Edge de computador, con la app instalada. */
interface LaunchQueue {
  setConsumer(
    consumer: (launch: { files?: readonly FileSystemFileHandle[] }) => void
  ): void;
}

const touch = window.matchMedia('(hover: none)').matches;

const KIND_ICONS: Record<FileKind, [icon: string, color: string]> = {
  pdf: ['ph-file-pdf', 'red'],
  image: ['ph-image', 'purple'],
  word: ['ph-file-doc', 'blue'],
  excel: ['ph-file-xls', 'green'],
  powerpoint: ['ph-file-ppt', 'yellow'],
};

function formatWhen(at: number): string {
  const locale = isSpanish() ? 'es-CO' : 'en-US';
  const date = new Date(at);
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) {
    const time = date.toLocaleTimeString(locale, { timeStyle: 'short' });
    return say(`Hoy, ${time}`, `Today, ${time}`);
  }
  if (at >= new Date(midnight).setDate(new Date(midnight).getDate() - 1)) {
    return say('Ayer', 'Yesterday');
  }
  return date.toLocaleDateString(locale, { dateStyle: 'medium' });
}

export async function initHome(root: HTMLElement): Promise<void> {
  let files: File[] = [];
  let notice = '';
  const expanded = new Set<Group>();

  const input = element('input', 'np-input');
  input.type = 'file';
  input.multiple = true;
  input.id = 'np-file-input';
  input.setAttribute('aria-label', say('Elegir archivos', 'Choose files'));

  const tools = element('nav', 'np-tools');
  tools.setAttribute('aria-label', say('Herramientas', 'Tools'));
  const drop = element('div', 'np-drop');
  const grid = element('div', 'np-actions');
  const message = element('p', 'np-notice');
  message.setAttribute('role', 'status');
  const heading = element(
    'h2',
    'np-heading',
    say('Herramientas recomendadas', 'Recommended tools')
  );
  const doc = element('div', 'np-doc');
  const recent = element('section', 'np-recent');
  recent.hidden = true;
  root.append(doc, message, tools, drop, recent, heading, grid);

  let viewer: Viewer | undefined;
  let viewed: File | undefined;
  let recents: Recent[] = [];

  /** Con un solo PDF se ve el documento, como en Acrobat. */
  async function showDocument(file: File | undefined): Promise<void> {
    if (file === viewed) return;
    viewed = file;
    viewer?.destroy();
    viewer = undefined;
    document.body.classList.toggle('np-reading', file !== undefined);
    if (!file) return;
    window.scrollTo(0, 0);
    try {
      const { openViewer } = await import('./viewer');
      if (viewed !== file) return;
      viewer = openViewer(doc, file, formatSize(file.size), () => {
        files = [];
        notice = '';
        render();
      });
    } catch (error) {
      // Si la vista no carga, queda la lista de archivos de siempre.
      console.warn('No se pudo abrir la vista del documento:', error);
      document.body.classList.remove('np-reading');
    }
  }

  async function refreshRecent(): Promise<void> {
    try {
      recents = await listRecent();
    } catch (error) {
      console.warn('No se pudieron leer los recientes:', error);
      recents = [];
    }
    renderRecent();
  }

  async function reopen(item: Recent): Promise<void> {
    try {
      const file = await openRecent(item);
      add([file], [item.handle]);
    } catch (error) {
      const reason = error instanceof DOMException ? error.name : '';
      if (reason === 'NotFoundError') {
        notice = say(
          `«${item.name}» ya no está donde estaba. Búscalo con «Abrir archivo».`,
          `“${item.name}” is no longer where it was. Find it with “Open a file”.`
        );
        await forget(item.id).catch(console.warn);
        await refreshRecent();
      } else if (reason === 'NotAllowedError') {
        notice = say(
          `Para abrir «${item.name}», el navegador necesita tu permiso.`,
          `The browser needs your permission to open “${item.name}”.`
        );
      } else {
        console.warn('No se pudo abrir el archivo reciente:', error);
        notice = say(
          `No se pudo abrir «${item.name}». Búscalo con «Abrir archivo».`,
          `“${item.name}” couldn't be opened. Find it with “Open a file”.`
        );
      }
      render();
    }
  }

  function recentRow(item: Recent, index: number): HTMLElement {
    const [symbol, color] = KIND_ICONS[kindOf(item) ?? 'pdf'];
    const row = element('li', `is-${color}`);
    const open = element('button', 'np-recent-open');
    open.type = 'button';
    open.title = item.handle
      ? item.name
      : say(
          `${item.name}\nEs una copia. Si cambiaste el archivo después, ábrelo desde su carpeta.`,
          `${item.name}\nThis is a copy. If you changed the file later, open it from its folder.`
        );
    const when = formatWhen(item.at);
    const text = element('span', '');
    text.append(
      element('strong', '', item.name),
      element(
        'small',
        '',
        item.handle ? when : say(`Copia · ${when}`, `Copy · ${when}`)
      )
    );
    open.append(icon(symbol), text);
    open.addEventListener('click', () => void reopen(item));
    const remove = iconButton(
      'ph-x',
      say(
        `Quitar ${item.name} de los recientes`,
        `Remove ${item.name} from recent files`
      )
    );
    remove.addEventListener('click', () => {
      forget(item.id)
        .then(refreshRecent)
        .then(() => {
          const rest = recent.querySelectorAll<HTMLElement>('.np-icon-btn');
          (rest[Math.min(index, rest.length - 1)] ?? input).focus();
        })
        .catch((error: unknown) => console.warn(error));
    });
    row.append(open, remove);
    return row;
  }

  function renderRecent(): void {
    recent.hidden = files.length > 0 || recents.length === 0;
    const clear = element(
      'button',
      'np-recent-clear',
      say('Borrar lista', 'Clear list')
    );
    clear.type = 'button';
    clear.addEventListener('click', () => {
      forgetAll()
        .then(refreshRecent)
        .then(() => input.focus())
        .catch((error: unknown) => console.warn(error));
    });
    const head = element('div', 'np-recent-head');
    head.append(
      element('h2', '', say('Archivos recientes', 'Recent files')),
      clear
    );
    const list = element('ul', '');
    list.append(...recents.map(recentRow));
    recent.replaceChildren(head, list);
  }

  function add(
    incoming: File[],
    handles?: Parameters<typeof remember>[1]
  ): void {
    void remember(incoming, handles).then(refreshRecent);
    const usable = incoming.filter((file) => kindOf(file) !== null);
    notice =
      usable.length < incoming.length
        ? say(
            'Algún archivo no se puede usar aquí. Sirven PDF, fotos, Word, Excel y PowerPoint.',
            "Some files can't be used here. PDF, photos, Word, Excel and PowerPoint work."
          )
        : '';
    files = [...files, ...usable];
    render();
  }

  /** El resto de la categoría, que se despliega en su misma columna. */
  function moreTools(
    group: Group,
    extra: Action[],
    useful: Action[]
  ): HTMLElement[] {
    const box = element('div', 'np-column-more');
    box.id = `np-more-${group}`;
    box.append(...extra.map((action) => toolLink(action, useful)));
    const button = element('button', 'np-tool np-column-toggle');
    button.type = 'button';
    button.setAttribute('aria-controls', box.id);
    const sync = (): void => {
      const open = expanded.has(group);
      box.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.replaceChildren(
        icon(open ? 'ph-caret-up' : 'ph-caret-down'),
        element(
          'span',
          '',
          open
            ? say('Ver menos', 'See less')
            : say(`Ver ${extra.length} más`, `See ${extra.length} more`)
        )
      );
    };
    button.addEventListener('click', () => {
      if (!expanded.delete(group)) expanded.add(group);
      sync();
    });
    sync();
    return [button, box];
  }

  function render(): void {
    drop.replaceChildren(input);
    drop.classList.toggle('has-files', files.length > 0);
    if (files.length === 0) {
      drop.append(
        icon('ph-file-pdf'),
        element(
          'strong',
          '',
          touch
            ? say('Elige tu archivo', 'Choose your file')
            : say('Arrastra tu archivo aquí', 'Drag your file here')
        ),
        element(
          'span',
          '',
          say(
            'PDF, fotos, Word, Excel o PowerPoint',
            'PDF, photos, Word, Excel or PowerPoint'
          )
        ),
        element('span', 'np-btn', say('Abrir archivo', 'Open a file'))
      );
    } else {
      const list = element('ul', 'np-files');
      files.forEach((file, index) => {
        const row = element('li', '');
        const remove = element('button', 'np-remove');
        remove.type = 'button';
        remove.setAttribute(
          'aria-label',
          say(`Quitar ${file.name}`, `Remove ${file.name}`)
        );
        remove.append(icon('ph-x'));
        remove.addEventListener('click', () => {
          files = files.filter((_, position) => position !== index);
          notice = '';
          render();
        });
        row.append(
          icon('ph-file-text'),
          element('span', 'np-name', file.name),
          element('span', 'np-size', formatSize(file.size)),
          remove
        );
        list.append(row);
      });
      const more = element('span', 'np-more');
      more.append(
        icon('ph-plus'),
        say('Agregar otro archivo', 'Add another file')
      );
      drop.append(list, more);
    }

    renderRecent();
    setPanelFiles(files);
    void showDocument(
      files.length === 1 && kindOf(files[0]) === 'pdf' ? files[0] : undefined
    );
    heading.hidden = files.length > 0;

    const actions = actionsFor(files);
    message.textContent =
      notice ||
      (files.length === 0
        ? ''
        : actions.length > 0
          ? say('Listo. ¿Qué le hacemos?', "Got it. What's next?")
          : say(
              'Esos archivos son de tipos distintos. Deja solo los del mismo tipo.',
              'Those files are of different types. Keep only one type.'
            ));
    message.hidden = !message.textContent;

    // En pantallas anchas van arriba, por categoría; en las demás, en tarjetas.
    const every = actionsFor(files, ALL);
    tools.replaceChildren(
      ...GROUPS.flatMap((group) => {
        const own = every.filter((action) => action.group === group.id);
        if (own.length === 0) return [];
        const column = element('section', 'np-column');
        column.append(
          element('h2', '', say(group.es, group.en)),
          ...own
            .filter((action) => !action.extra)
            .map((action) => toolLink(action, every))
        );
        const extra = own.filter((action) => action.extra);
        if (extra.length > 0)
          column.append(...moreTools(group.id, extra, every));
        return [column];
      })
    );
    grid.replaceChildren(
      ...actions.map((action) => {
        const [title, hint] = labels(action);
        const button = element('button', `np-action is-${action.color}`);
        button.type = 'button';
        button.dataset.tool = action.tool;
        const text = element('span', '');
        text.append(element('strong', '', title), element('small', '', hint));
        button.append(icon(action.icon), text);
        button.addEventListener('click', () => void go(action.tool, files));
        return button;
      })
    );
  }

  input.addEventListener('change', () => {
    add([...(input.files ?? [])]);
    input.value = '';
  });

  // Con el selector propio de Chrome y Edge queda el acceso al archivo, y los
  // recientes abren su versión actual. En los demás sale el de siempre.
  const { showOpenFilePicker } = window as Window & {
    showOpenFilePicker?(options: { multiple: true }): Promise<FileHandle[]>;
  };
  let ownPicker = !touch && showOpenFilePicker !== undefined;
  input.addEventListener('click', (event) => {
    if (!ownPicker || !showOpenFilePicker) return;
    event.preventDefault();
    showOpenFilePicker
      .call(window, { multiple: true })
      .then(async (handles: FileHandle[]) =>
        add(await Promise.all(handles.map((h) => h.getFile())), handles)
      )
      .catch((error: unknown) => {
        // Cerrar el selector sin escoger nada no es un error.
        if (error instanceof DOMException && error.name === 'AbortError')
          return;
        console.warn('No se pudo usar el selector del navegador:', error);
        ownPicker = false;
        input.click();
      });
  });

  // Se puede soltar el archivo en cualquier parte de la portada.
  let depth = 0;
  const hasFiles = (event: DragEvent) =>
    event.dataTransfer?.types.includes('Files') ?? false;
  window.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    depth += 1;
    drop.classList.add('is-over');
  });
  window.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) drop.classList.remove('is-over');
  });
  window.addEventListener('dragover', (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
  window.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth = 0;
    drop.classList.remove('is-over');
    add(
      [...(event.dataTransfer?.files ?? [])],
      droppedHandles(event.dataTransfer)
    );
  });

  // La lista completa de herramientas también recibe el archivo cargado.
  document.getElementById('tool-grid')?.addEventListener('click', (event) => {
    if (files.length === 0 || !isPlainClick(event)) return;
    const card = (event.target as Element).closest<HTMLAnchorElement>(
      'a.tool-card'
    );
    const tool = card?.pathname
      .split('/')
      .pop()
      ?.replace(/\.html$/, '');
    if (!tool) return;
    event.preventDefault();
    void go(tool, files);
  });

  render();
  void refreshRecent();
  // Al volver con «Atrás», la portada puede salir como estaba antes.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void refreshRecent();
  });
  try {
    files = await takeFiles();
    if (files.length > 0) render();
    await clearFiles();
  } catch (error) {
    console.warn('No se pudo leer el archivo pendiente:', error);
  }

  // Doble clic en un PDF del equipo, con la app como programa para abrirlo.
  const { launchQueue } = window as Window & { launchQueue?: LaunchQueue };
  launchQueue?.setConsumer((launch) => {
    if (!launch.files?.length) return;
    const handles = [...launch.files];
    Promise.all(handles.map((handle) => handle.getFile()))
      .then((opened) => {
        files = [];
        add(opened, handles);
      })
      .catch((error: unknown) =>
        console.warn('No se pudo abrir el archivo del equipo:', error)
      );
  });
}
