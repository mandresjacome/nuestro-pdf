import { say } from './actions';
import { dialog, element, textButton } from './dom';

const EVERY = 30 * 60 * 1000;

/**
 * Campanita para las ventanas que quedan abiertas mientras se publica otra
 * versión: al abrir la aplicación con internet siempre llega la última. Nunca
 * recarga sola, porque se perdería un documento a medio editar.
 */
export function initUpdate(): void {
  const bell = document.getElementById('np-update');
  const current = document.querySelector<HTMLMetaElement>(
    'meta[name="np-version"]'
  )?.content;
  if (!bell || !current) return;
  let checked = Date.now();

  async function check(): Promise<void> {
    if (!bell?.hidden || !navigator.onLine) return;
    checked = Date.now();
    try {
      const response = await fetch('/version.txt', { cache: 'no-store' });
      const latest = response.ok ? (await response.text()).trim() : '';
      if (/^[0-9a-f]{12}$/.test(latest) && latest !== current)
        bell.hidden = false;
    } catch {
      // Sin conexión se intenta en la próxima revisión.
    }
  }

  const checkIfDue = (): void => {
    if (!document.hidden && Date.now() - checked >= EVERY) void check();
  };
  document.addEventListener('visibilitychange', checkIfDue);
  setInterval(checkIfDue, 60 * 1000);
  // Una ventana vieja puede pedir una pieza que ya no está publicada.
  window.addEventListener('vite:preloadError', () => void check());
  navigator.serviceWorker?.addEventListener(
    'controllerchange',
    () => void check()
  );

  bell.addEventListener('click', () => {
    const box = dialog(
      'np-update-box',
      say('Hay una versión nueva', 'A new version is available')
    );
    const later = textButton(say('Después', 'Later'), 'np-btn is-plain');
    later.addEventListener('click', () => box.close());
    const reload = textButton(say('Actualizar', 'Update'), 'np-btn');
    reload.addEventListener('click', () => location.reload());
    const buttons = element('div', 'np-dialog-buttons');
    buttons.append(later, reload);
    box.append(
      element(
        'p',
        '',
        say(
          'Al actualizar se cierra lo que tengas abierto. Si estás trabajando en un documento, guárdalo primero.',
          'Updating closes what you have open. If you are working on a document, save it first.'
        )
      ),
      buttons
    );
    box.showModal();
  });
}
