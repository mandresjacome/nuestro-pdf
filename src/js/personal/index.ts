import '../../css/personal.css';
import { initHome } from './home';
import { initToolPage } from './tool-page';

/** Punto único de entrada de lo propio, para que actualizar BentoPDF sea fácil. */
export function initPersonal(): void {
  const home = document.getElementById('np-home');
  if (home) void initHome(home);
  else initToolPage();
}
