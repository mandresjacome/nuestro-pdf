/** Barra para buscar palabras en el documento. */
import { say } from './actions';
import { element, iconButton } from './dom';
import { findIn, plainQuery, type Hit } from './viewer-text';

interface Source {
  pages(): number;
  /** Página que se está leyendo: la búsqueda salta desde ahí. */
  current(): number;
  text(page: number): Promise<string>;
  /** Cambiaron los resultados de una página o el que está activo. */
  show(active: Hit | undefined, jump: boolean): void;
}

export interface Finder {
  node: HTMLElement;
  open(): void;
  hits(page: number): Hit[];
  active(): Hit | undefined;
  stop(): void;
}

export function createFinder(source: Source, onClose: () => void): Finder {
  let hits: Hit[] = [];
  let index = -1;
  let turn = 0;
  let timer = 0;

  const node = element('div', 'np-find');
  node.hidden = true;
  node.setAttribute('role', 'search');
  const input = element('input');
  input.type = 'text';
  input.enterKeyHint = 'search';
  input.autocomplete = 'off';
  input.placeholder = say('Buscar en el documento', 'Find in the document');
  input.setAttribute('aria-label', input.placeholder);
  const count = element('span', 'np-find-count');
  count.setAttribute('role', 'status');
  const previous = iconButton('ph-caret-up', say('Anterior', 'Previous'));
  const next = iconButton('ph-caret-down', say('Siguiente', 'Next'));
  const close = iconButton('ph-x', say('Cerrar búsqueda', 'Close search'));
  node.append(input, count, previous, next, close);

  const label = (text = ''): void => {
    count.textContent =
      text ||
      (hits.length > 0 ? `${index + 1}\u00a0/\u00a0${hits.length}` : '');
    previous.disabled = next.disabled = hits.length === 0;
  };

  const step = (by: number): void => {
    if (hits.length === 0) return;
    index = (index + by + hits.length) % hits.length;
    label();
    source.show(hits[index], true);
  };

  async function search(): Promise<void> {
    turn += 1;
    const mine = turn;
    const query = plainQuery(input.value);
    hits = [];
    index = -1;
    label();
    source.show(undefined, false);
    if (!query) return;
    const from = source.current();
    let anyText = false;
    for (let page = 1; page <= source.pages(); page += 1) {
      const text = await source.text(page);
      if (mine !== turn) return;
      anyText ||= text.trim() !== '';
      const found = findIn(text, query, page);
      if (found.length === 0) continue;
      hits.push(...found);
      const first = index === -1 && page >= from;
      if (first) index = hits.length - found.length;
      label(index === -1 ? '…' : '');
      source.show(hits[index], first);
    }
    if (hits.length > 0 && index === -1) {
      index = 0;
      source.show(hits[0], true);
    }
    label(
      hits.length > 0
        ? ''
        : anyText
          ? say('Sin resultados', 'No results')
          : say(
              'Es un escaneado: pásalo por “Escaneo y OCR”',
              'This is a scan: run “Scan & OCR” first'
            )
    );
  }

  const stop = (): void => {
    turn += 1;
    window.clearTimeout(timer);
  };
  const shut = (): void => {
    stop();
    node.hidden = true;
    hits = [];
    index = -1;
    source.show(undefined, false);
    onClose();
  };

  input.addEventListener('input', () => {
    stop();
    timer = window.setTimeout(() => {
      void search();
    }, 250);
  });
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') shut();
    if (event.key !== 'Enter' || event.target !== input) return;
    event.preventDefault();
    step(event.shiftKey ? -1 : 1);
  });
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  close.addEventListener('click', shut);
  label();

  return {
    node,
    open() {
      const wasHidden = node.hidden;
      node.hidden = false;
      input.focus();
      input.select();
      if (wasHidden && input.value) void search();
    },
    hits: (page) => hits.filter((hit) => hit.page === page),
    active: () => hits[index],
    stop,
  };
}
