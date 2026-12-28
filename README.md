<p align="center"><img src="public/images/icono/icono-grande.svg" width="88" alt=""></p>
<h1 align="center">Nuestro PDF</h1>
<p align="center">Editar, firmar, unir, comprimir y convertir PDF desde el navegador.<br>Los archivos se procesan en el propio equipo: no se suben a ningún servidor.</p>

## Qué tiene

- **Herramientas por categoría.** En el inicio salen arriba, en columnas; con un documento abierto, cada categoría de la barra superior muestra las suyas al lado.
- **Visor de PDF.** Permite leer, buscar, copiar texto e imprimir. Instalada desde Chrome o Edge en el computador, se puede escoger como programa predeterminado para abrir los PDF.
- **Archivos recientes.** El inicio muestra los últimos seis (tres en el celular). La lista queda solo en ese navegador y se puede borrar.
- **El archivo pasa de una herramienta a otra** sin volver a cargarlo.
- **Guardar en el original.** En Chrome y Edge de computador, las herramientas que cambian un PDF preguntan si se guarda en el mismo archivo o se descarga una copia.
- **Modo claro y oscuro.** Sigue al del equipo y se cambia con un botón.
- **Computador y celular.** Se puede instalar como aplicación.
- **Documentos grandes.** La vista lee el archivo por partes y solo dibuja las páginas visibles.
- **En español.** También está en inglés, con el selector de idioma oculto.
- **Más de 100 herramientas**, con los motores incluidos y lectura de escaneados en español e inglés.

## Instalarlo

Se abre [nuestro-pdf.pages.dev](https://nuestro-pdf.pages.dev/es/) y se instala desde el navegador.

- **Windows:** usar Chrome o Edge.
- **Ícono de los archivos en Windows:** en el pie de la portada, «Ícono en Windows» descarga un archivo que se abre con doble clic, con la aplicación ya instalada. Después, clic derecho en un PDF, «Abrir con», «Elegir otra aplicación», Nuestro PDF y «Siempre». Para quitarlo: `icono-nuestro-pdf.cmd -Quitar`.
- **Mac:** usar Chrome o Edge. Desde Safari también se puede instalar, pero no abre los PDF con doble clic.
- **Celular:** en el menú del navegador, «Instalar aplicación» o «Agregar a inicio».

El archivo original solo se modifica si se escoge «Guardar en el original». En Safari y en el celular, los cambios siempre se descargan como una copia.

## Trabajar en el código

Se necesita Node 22.

```bash
npm ci
npm run dev:personal     # para hacer cambios: http://localhost:5173/es/simple-index.html
npm run build:personal   # versión final, en dist/
npx vite preview         # para probar la versión final
```

## Personalizarlo

El nombre, el pie de página con su enlace y los idiomas están en [`personal.config.json`](personal.config.json). Para mostrar el selector de idioma, poner `languageSwitcher` en `true`.

| Qué                                              | Dónde                                                           |
| ------------------------------------------------ | --------------------------------------------------------------- |
| Portada, panel, vista del documento              | `src/js/personal/`                                              |
| Herramientas de cada categoría                   | `src/js/personal/actions.ts` y `more-tools.ts`                  |
| Guardar en el archivo original                   | `src/js/personal/save.ts` y `losses.ts`                         |
| Ícono de la aplicación                           | `public/images/icono/`                                          |
| Ícono de los archivos en Windows                 | `public/windows/`                                               |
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

Si la versión trae herramientas nuevas, una prueba avisa para ponerlas en su categoría. Si todo pasa, se une `actualizar` a `main`. Los conflictos más probables están en este README, `simple-index.html`, `vite.config.ts` y `package-lock.json`.

## Pendientes

Lo que falta por comprobar o decidir está en [`PENDIENTES.md`](PENDIENTES.md).

## Licencia

Versión modificada de [BentoPDF](https://github.com/alam00000/bentopdf) 2.8.12, © BentoPDF y sus colaboradores, bajo licencia [AGPL-3.0](LICENSE). Este código también es AGPL-3.0.
