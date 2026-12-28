import {
  ALL,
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
let title: HTMLElement | null = null;
let tabs: HTMLElement | null = null;
/** Categoría que muestra el panel en pantallas anchas. */
let selected: Group | null = null;

/** Archivos abiertos: el panel muestra lo que sirve para ellos y se los lleva. */
export function setPanelFiles(files: File[]): void {
  current = files;
  // En la portada, el panel de un documento no pasa al siguiente.
  if (currentPage() === 'index') setOpen(false);
  render();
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

export function toolLink(action: Action, useful: Action[]): HTMLAnchorElement {
  const link = element('a', `np-tool is-${action.color}`);
  link.href = toolUrl(action.tool);
  link.dataset.tool = action.tool;
  link.title = labels(action)[1] || labels(action)[0];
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

/** En la portada solo se ve lo que sirve; en una herramienta, siempre todo. */
function shownActions(useful: Action[]): Action[] {
  return currentPage() === 'index' && useful.length > 0 ? useful : ALL;
}

function renderTabs(): void {
  if (!tabs) return;
  const page = currentPage();
  const shown = shownActions(actionsFor(current, ALL));
  tabs.replaceChildren(
    ...GROUPS.flatMap((group) => {
      const actions = shown.filter((action) => action.group === group.id);
      if (actions.length === 0) return [];
      const tab = element('button', 'np-tab', say(group.es, group.en));
      tab.type = 'button';
      tab.dataset.group = group.id;
      tab.setAttribute('aria-controls', 'np-panel');
      if (actions.some((action) => action.tool === page)) {
        tab.setAttribute('aria-current', 'true');
      }
      tab.addEventListener('click', () => toggleGroup(group.id));
      return [tab];
    })
  );
  syncMenu();
}

function renderList(): void {
  if (!list || !title) return;
  const page = currentPage();
  const useful = actionsFor(current, ALL);
  const shown = shownActions(useful);
  // Pantalla ancha: solo la categoría oprimida. Celular: todas, plegables.
  const group = GROUPS.find(({ id }) => id === selected);
  if (!narrow.matches && group) {
    title.textContent = say(group.es, group.en);
    const own = shown.filter((action) => action.group === group.id);
    const extra = own.filter((action) => action.extra);
    list.replaceChildren(
      ...own
        .filter((action) => !action.extra)
        .map((action) => toolLink(action, useful))
    );
    if (extra.length > 0) {
      list.append(
        element('h3', 'np-more-title', say('Más herramientas', 'More tools')),
        ...extra.map((action) => toolLink(action, useful))
      );
    }
    list.scrollTop = 0;
    return;
  }

  title.textContent = say('Herramientas', 'Tools');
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
      const summary = element('summary', '', say(group.es, group.en));
      summary.append(icon('ph-caret-down'));
      summary.addEventListener('click', () =>
        rememberGroup(group.id, !section.open)
      );
      section.append(
        summary,
        ...actions
          .filter((action) => !action.extra)
          .map((action) => toolLink(action, useful))
      );
      const extra = actions.filter((action) => action.extra);
      if (extra.length > 0) {
        const more = element('details', 'np-group-more');
        more.open = extra.some((action) => action.tool === page);
        more.append(
          element(
            'summary',
            '',
            say(
              `Más herramientas (${extra.length})`,
              `More tools (${extra.length})`
            )
          ),
          ...extra.map((action) => toolLink(action, useful))
        );
        section.append(more);
      }
      return [section];
    })
  );
}

function render(): void {
  renderTabs();
  renderList();
}

function setOpen(open: boolean): void {
  root.dataset.drawer = open && narrow.matches ? 'open' : 'closed';
  root.dataset.panel = open && !narrow.matches ? 'open' : 'closed';
  syncMenu();
}

const isOpen = (): boolean =>
  (narrow.matches ? root.dataset.drawer : root.dataset.panel) === 'open';

/** Oprimir la categoría abierta la cierra. */
function toggleGroup(group: Group): void {
  const open = !isOpen() || selected !== group;
  selected = group;
  setOpen(open);
  // Solo cambia la lista: volver a crear los botones les quitaría el foco.
  renderList();
}

function closePanel(): void {
  const opener = narrow.matches
    ? document.getElementById('np-menu')
    : tabs?.querySelector<HTMLElement>(`[data-group="${selected}"]`);
  setOpen(false);
  opener?.focus();
}

function syncMenu(): void {
  document
    .getElementById('np-menu')
    ?.setAttribute('aria-expanded', String(isOpen()));
  tabs?.querySelectorAll<HTMLElement>('[data-group]').forEach((tab) => {
    const open = isOpen() && tab.dataset.group === selected;
    tab.setAttribute('aria-expanded', String(open));
  });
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
  close.addEventListener('click', closePanel);
  title = element('h2', '');
  heading.append(title, close);

  tabs = element('div', 'np-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', say('Categorías', 'Categories'));
  top.querySelector('[data-np-home]')?.after(tabs);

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
    if (event.key === 'Escape' && root.dataset.drawer === 'open') closePanel();
  });
  narrow.addEventListener('change', () => {
    setOpen(false);
    render();
  });
  render();

  const license = document.getElementById(
    'np-license'
  ) as HTMLDialogElement | null;
  document
    .getElementById('np-license-open')
    ?.addEventListener('click', () => license?.showModal());
}
