import {
  ACTIONS,
  GROUPS,
  actionsFor,
  isSpanish,
  labels,
  say,
  type Action,
  type Group,
} from './actions';
import { element, icon, iconButton } from './dom';
import { currentPage, openTool, sendFiles, toolUrl } from './handoff';

const root = document.documentElement;
const narrow = window.matchMedia('(max-width: 1023px)');
let current: File[] = [];
let list: HTMLElement | null = null;

/** Archivos abiertos: el panel muestra lo que sirve para ellos y se los lleva. */
export function setPanelFiles(files: File[]): void {
  current = files;
  renderList();
}

/** Abre una herramienta con esos archivos ya cargados. */
export async function go(tool: string, files: File[]): Promise<void> {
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

export const isPlainClick = (event: MouseEvent): boolean =>
  !event.defaultPrevented &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.shiftKey &&
  event.button === 0;

const CLOSED_KEY = 'np-closed-groups';

function closedGroups(): string[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(CLOSED_KEY) ?? '[]'
    );
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function rememberGroup(group: Group, open: boolean): void {
  const others = closedGroups().filter((id) => id !== group);
  try {
    localStorage.setItem(
      CLOSED_KEY,
      JSON.stringify(open ? others : [...others, group])
    );
  } catch {
    // Sin almacenamiento no se recuerda, pero funciona igual.
  }
}

function toolLink(action: Action, useful: Action[]): HTMLAnchorElement {
  const link = element('a', `np-tool is-${action.color}`);
  link.href = toolUrl(action.tool);
  link.dataset.tool = action.tool;
  if (action.tool === currentPage()) link.setAttribute('aria-current', 'page');
  link.append(icon(action.icon), element('span', '', labels(action)[0]));
  link.addEventListener('click', (event) => {
    if (!isPlainClick(event)) return;
    if (current.length === 0 || !useful.includes(action)) return;
    event.preventDefault();
    void go(action.tool, current);
  });
  return link;
}

function renderList(): void {
  if (!list) return;
  const page = currentPage();
  const useful = actionsFor(current);
  // En la portada solo se ve lo que sirve; en una herramienta, siempre todo.
  const shown = page === 'index' && useful.length > 0 ? useful : ACTIONS;
  const closed = closedGroups();
  list.replaceChildren(
    ...GROUPS.flatMap((group) => {
      const actions = shown.filter((action) => action.group === group.id);
      if (actions.length === 0) return [];
      const section = element('details', 'np-group');
      // La categoría de la herramienta abierta siempre se ve.
      section.open =
        !closed.includes(group.id) ||
        actions.some((action) => action.tool === page);
      const title = element('summary', '', say(group.es, group.en));
      title.append(icon('ph-caret-down'));
      title.addEventListener('click', () =>
        rememberGroup(group.id, !section.open)
      );
      section.append(
        title,
        ...actions.map((action) => toolLink(action, useful))
      );
      return [section];
    })
  );
}

function setOpen(open: boolean, remember = true): void {
  root.dataset.drawer = open && narrow.matches ? 'open' : 'closed';
  if (!narrow.matches) {
    root.dataset.panel = open ? 'open' : 'closed';
    if (remember) {
      try {
        localStorage.setItem('np-panel', open ? 'open' : 'closed');
      } catch {
        // Sin almacenamiento no se recuerda, pero funciona igual.
      }
    }
  }
  syncMenu();
}

const isOpen = (): boolean =>
  narrow.matches
    ? root.dataset.drawer === 'open'
    : root.dataset.panel !== 'closed';

function syncMenu(): void {
  document
    .getElementById('np-menu')
    ?.setAttribute('aria-expanded', String(isOpen()));
}

function initTheme(): void {
  document.getElementById('np-theme')?.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try {
      localStorage.setItem('np-theme', theme);
      const key = 'pdfjs.preferences';
      const preferences = JSON.parse(localStorage.getItem(key) ?? '{}');
      preferences.viewerCssTheme = theme === 'dark' ? 2 : 1;
      localStorage.setItem(key, JSON.stringify(preferences));
    } catch {
      // Sin almacenamiento dura hasta cerrar la página.
    }
    window.dispatchEvent(new Event('np-theme'));
  });

  // Los visores incrustados tienen su propio tema.
  window.addEventListener('np-theme', () => {
    const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
    document
      .querySelectorAll<
        HTMLElement & { setTheme?: (theme: 'dark' | 'light') => void }
      >('embedpdf-container')
      .forEach((viewer) => viewer.setTheme?.(theme));
  });
}

function initTexts(): void {
  if (isSpanish()) return;
  document.querySelectorAll<HTMLElement>('[data-en]').forEach((node) => {
    const text = node.dataset.en ?? '';
    if (node.hasAttribute('aria-label')) node.setAttribute('aria-label', text);
    else node.textContent = text;
  });
}

export function initPanel(): void {
  const top = document.querySelector('.np-top');
  if (!top) return;
  initTexts();
  initTheme();

  const home = toolUrl('index');
  top.querySelectorAll<HTMLAnchorElement>('a').forEach((link) => {
    link.href = home;
  });
  if (currentPage() === 'index') {
    top.querySelector('[data-np-home]')?.setAttribute('aria-current', 'page');
  }

  const panel = element('aside', 'np-panel');
  panel.id = 'np-panel';
  panel.setAttribute('aria-label', say('Herramientas', 'Tools'));
  const heading = element('div', 'np-panel-head');
  const close = iconButton('ph-x', say('Cerrar panel', 'Close panel'));
  close.addEventListener('click', () => {
    setOpen(false);
    document.getElementById('np-menu')?.focus();
  });
  heading.append(element('h2', '', say('Herramientas', 'Tools')), close);

  list = element('nav', 'np-panel-list');
  const more = element('a', 'np-tool np-tool-more');
  more.href = `${home}#grid-view`;
  more.append(
    icon('ph-dots-three-circle'),
    element('span', '', say('Ver todas las herramientas', 'See all tools'))
  );
  more.addEventListener('click', () => {
    if (narrow.matches) setOpen(false);
  });
  panel.append(heading, list, more);

  const scrim = element('div', 'np-scrim');
  scrim.addEventListener('click', () => setOpen(false));
  top.after(panel, scrim);

  document.getElementById('np-menu')?.addEventListener('click', () => {
    setOpen(!isOpen());
    if (narrow.matches && isOpen()) close.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.dataset.drawer === 'open') {
      setOpen(false);
      document.getElementById('np-menu')?.focus();
    }
  });
  narrow.addEventListener('change', () => {
    root.dataset.drawer = 'closed';
    syncMenu();
  });
  syncMenu();
  renderList();

  const license = document.getElementById(
    'np-license'
  ) as HTMLDialogElement | null;
  document
    .getElementById('np-license-open')
    ?.addEventListener('click', () => license?.showModal());
}
