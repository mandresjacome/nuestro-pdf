<p align="center"><img src="public/images/icono/icono-grande.svg" width="88" alt=""></p>
<h1 align="center">Nuestro PDF</h1>
<p align="center">Editar, firmar, unir, comprimir y convertir PDF desde el navegador.<br>Los archivos se procesan en el propio equipo: no se suben a ningún servidor.</p>

## Qué tiene

- **Herramientas a la izquierda y documento al centro.** Se abre un PDF, se ve y se escoge qué hacer.
- **El archivo pasa de una herramienta a otra** sin volver a cargarlo.
- **Modo claro y oscuro.** Sigue al del equipo y se cambia con un botón.
- **Computador y celular.** Se puede instalar como aplicación.
- **Documentos grandes.** La vista lee el archivo por partes y solo dibuja las páginas visibles.
- **Español por defecto**, y también inglés.
- **Más de 100 herramientas**, con los motores incluidos y lectura de escaneados en español e inglés.

## Usarlo en el computador

Se necesita Node 22.

```bash
npm ci
npm run dev:personal     # para hacer cambios: http://localhost:5173/es/simple-index.html
npm run build:personal   # versión final, en dist/
npx vite preview         # para probar la versión final
```

## Personalizarlo

El nombre, el mensaje del pie de página y los idiomas están en [`personal.config.json`](personal.config.json).

| Qué                                              | Dónde                                                           |
| ------------------------------------------------ | --------------------------------------------------------------- |
| Portada, panel, vista del documento              | `src/js/personal/`                                              |
| Colores y distribución                           | `src/css/personal.css`                                          |
| Barra superior y pie de página                   | `src/partials/navbar-simple.html` y `footer-simple.html`        |
| Tema claro y oscuro en las pantallas de BentoPDF | `scripts/vite-personal.mjs`                                     |
| Compilación y ajustes finales                    | `scripts/build-personal.mjs` y `scripts/personal-postbuild.mjs` |

## Publicarlo en Cloudflare

El sitio está conectado a Cloudflare Pages: cada cambio en `main` se compila con `npm run build:personal` y se publica la carpeta `dist`. También sirve Workers, con `npx wrangler deploy` y las rutas de `wrangler.jsonc`. La versión de Node sale de `.nvmrc`. Los archivos de más de 25 MiB se dividen al compilar.

## Traer mejoras de BentoPDF

Las versiones nuevas no llegan solas. Para incorporar una:

```bash
git remote add upstream https://github.com/alam00000/bentopdf   # solo la primera vez
git fetch upstream --tags
git switch -c actualizar
git merge v2.9.0                                                 # la versión que se quiera
npm ci && npx vitest run && npm run build:personal
```

Si todo pasa, se une `actualizar` a `main`. Los conflictos más probables están en este README, `simple-index.html`, `vite.config.ts` y `package-lock.json`.

## Licencia

Versión modificada de [BentoPDF](https://github.com/alam00000/bentopdf) 2.8.12, © BentoPDF y sus colaboradores, bajo licencia [AGPL-3.0](LICENSE). Este código también es AGPL-3.0.
