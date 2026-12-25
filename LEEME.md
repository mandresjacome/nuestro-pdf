# Nuestro PDF

Versión propia de [BentoPDF](https://github.com/alam00000/bentopdf) (2.8.12, commit `6436bf4`), con licencia AGPL-3.0. El código modificado debe seguir siendo público.

## Qué cambia
- Portada propia: se suelta el archivo, se elige qué hacer y la herramienta se abre con el archivo cargado.
- Al descargar un PDF se puede seguir con otra herramienta sin volver a cargarlo.
- Español por defecto, nombre y colores propios. Fuera de los buscadores.
- Motores incluidos en `/motores/` (no se bajan de otros servidores). Lectura de escaneados en español e inglés.
- Archivos de más de 25 MiB divididos para Cloudflare Pages.

Lo propio está en `src/js/personal/`, `src/css/personal.css`, `scripts/build-personal.mjs` y `scripts/personal-postbuild.mjs`. El nombre y los idiomas se cambian en `personal.config.json`.

No se incluyen las automatizaciones de GitHub de BentoPDF (`.github/workflows`), porque publican sus propias imágenes y páginas.

## Traer mejoras de BentoPDF
`git remote add upstream https://github.com/alam00000/bentopdf`, luego `git fetch upstream` y `git merge upstream/main`. Después se corren `npx vitest run` y `npm run build:personal`.

## Publicar en Cloudflare
- **Workers (el formulario actual):** Build command `npm run build:personal` y Deploy command `npx wrangler deploy`. La carpeta y las rutas están en `wrangler.jsonc`.
- **Pages:** el mismo Build command y carpeta de salida `dist`.
- La versión de Node sale de `.nvmrc`.

## Probar en el computador
`npm ci` y luego `npm run build:personal && npx vite preview`
