import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import '../../css/personal.css';
import { initHome } from './home';
import { initPanel } from './panel';
import { initToolPage } from './tool-page';
import { initUpdate } from './update';

/** Punto único de entrada de lo propio, para que actualizar BentoPDF sea fácil. */
export function initPersonal(): void {
  initPanel();
  initUpdate();
  const home = document.getElementById('np-home');
  if (home) void initHome(home);
  else initToolPage();
}
