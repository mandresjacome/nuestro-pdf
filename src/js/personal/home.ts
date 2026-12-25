import { actionsFor, kindOf, labels, say } from './actions';
import { clearFiles, openTool, sendFiles, takeFiles } from './handoff';

const formatSize = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name: string): HTMLElement {
  const node = element('i', `ph ${name}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

export async function initHome(root: HTMLElement): Promise<void> {
  let files: File[] = [];
  let notice = '';

  const input = element('input', 'np-input');
  input.type = 'file';
  input.multiple = true;
  input.id = 'np-file-input';
  input.setAttribute('aria-label', say('Elegir archivos', 'Choose files'));

  const drop = element('div', 'np-drop');
  const grid = element('div', 'np-actions');
  const message = element('p', 'np-notice');
  message.setAttribute('role', 'status');
  root.append(drop, message, grid);

  async function go(tool: string): Promise<void> {
    if (files.length > 0) {
      try {
        await sendFiles(files, tool);
      } catch (error) {
        // Sin espacio o en modo privado: se abre la herramienta y se elige allá.
        console.warn('No se pudo pasar el archivo:', error);
      }
    }
    openTool(tool);
  }

  function add(incoming: File[]): void {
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

  function render(): void {
    drop.replaceChildren(input);
    drop.classList.toggle('has-files', files.length > 0);
    if (files.length === 0) {
      drop.append(
        icon('ph-file-arrow-down'),
        element(
          'strong',
          '',
          say('Suelta tu archivo aquí', 'Drop your file here')
        ),
        element(
          'span',
          '',
          say(
            'o haz clic para buscarlo en tu equipo',
            'or click to find it on your device'
          )
        )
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

    grid.replaceChildren(
      ...actions.map((action) => {
        const [title, hint] = labels(action);
        const button = element('button', 'np-action');
        button.type = 'button';
        button.dataset.tool = action.tool;
        const text = element('span', '');
        text.append(element('strong', '', title), element('small', '', hint));
        button.append(icon(action.icon), text);
        button.addEventListener('click', () => void go(action.tool));
        return button;
      })
    );
  }

  input.addEventListener('change', () => {
    add([...(input.files ?? [])]);
    input.value = '';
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
    add([...(event.dataTransfer?.files ?? [])]);
  });

  // La lista completa de herramientas también recibe el archivo cargado.
  document.getElementById('tool-grid')?.addEventListener('click', (event) => {
    if (
      files.length === 0 ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    const card = (event.target as Element).closest<HTMLAnchorElement>(
      'a.tool-card'
    );
    const tool = card?.pathname
      .split('/')
      .pop()
      ?.replace(/\.html$/, '');
    if (!tool) return;
    event.preventDefault();
    void go(tool);
  });

  render();
  try {
    files = await takeFiles();
    if (files.length > 0) render();
    await clearFiles();
  } catch (error) {
    console.warn('No se pudo leer el archivo pendiente:', error);
  }
}
