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

export function textButton(
  label: string,
  className: string
): HTMLButtonElement {
  const button = element('button', className, label);
  button.type = 'button';
  return button;
}

export function dialog(id: string, title: string): HTMLDialogElement {
  document.getElementById(id)?.remove();
  const box = element('dialog', 'np-dialog');
  box.id = id;
  const heading = element('h2', '', title);
  heading.id = `${id}-title`;
  box.setAttribute('aria-labelledby', heading.id);
  box.append(heading);
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  return box;
}
