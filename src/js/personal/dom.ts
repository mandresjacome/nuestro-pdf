export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function icon(name: string): HTMLElement {
  const node = element('i', `ph ${name}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

export function iconButton(name: string, label: string): HTMLButtonElement {
  const button = element('button', 'np-icon-btn');
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon(name));
  return button;
}
