# Pendientes

## Dónde va el proyecto

Al 28 de diciembre de 2026, sobre BentoPDF 2.8.12 (la última publicada en esa fecha). Lo que ya tiene:

- Portada con las herramientas arriba por categoría; con un documento abierto, salen al lado desde la barra superior.
- Todas las herramientas de BentoPDF ubicadas en las categorías propias.
- Visor con buscar, copiar texto e imprimir.
- Abre los PDF con doble clic cuando está instalada desde Chrome o Edge en el computador.
- Ícono propio con la etiqueta «PDF». En Windows, la portada ofrece un archivo que se lo pone a los PDF (`public/windows`).
- Archivos recientes en la portada. En Chrome y Edge de computador abren la versión actual del archivo; donde el navegador no da ese acceso se guarda una copia, de hasta 60 MB, y la tarjeta dice «Copia».
- Guardar en el archivo original, con pregunta antes de reemplazarlo. Funciona en Chrome y Edge de computador; en los demás se descarga una copia.
- Campanita junto al botón de claro y oscuro cuando se publica otra versión con la ventana abierta. Revisa cada media hora y nunca recarga sola.
- Pie de página con autoría; la licencia, el código y BentoPDF quedan en «Licencia y código».

No hay nada a medio hacer. Lo que sigue son comprobaciones e ideas en espera.

## Comprobar en equipos reales

- [ ] Mac: instalarla desde Chrome o Edge, dejarla como predeterminada (Finder, «Obtener información», «Abrir con», «Cambiar todo») y ver qué ícono muestran los archivos PDF.
- [ ] Guardar en el original dentro de una carpeta de OneDrive o Google Drive, y abrirlo después en el otro equipo. En una carpeta normal de Windows ya se comprobó en Chrome.
- [ ] Imprimir en una impresora de verdad. Solo se ha comprobado el PDF que se envía a imprimir.
- [ ] Safari y celular: abrir, buscar, firmar, descargar y volver a abrir desde los recientes.
- [ ] Resultado final de cada herramienta: se comprobó que 84 reciben el archivo abierto, no lo que entrega cada una.

## Tener en cuenta al cambiar el código

- `/motores/` solo existe en `dist/`: para probar OCR, compresión y edición hay que compilar y usar `npx vite preview`.
- Si cambia un archivo que conserva su nombre, subir el sufijo `-np3` de `CACHE_VERSION` en `scripts/personal-postbuild.mjs`. Sin eso, los equipos siguen usando la copia guardada.
- Para rediseñar el ícono, usar otra carpeta en vez de `public/images/icono/`: Chrome solo lo renueva en las aplicaciones instaladas si cambia la dirección.
- Chrome en Windows no les pone ícono a los archivos de una aplicación web; por eso existe `public/windows`.
- «Guardar en el original» solo sale en las herramientas de la lista `SAVEABLE` (`src/js/personal/save.ts`) y si no hay duda de cuál es el archivo. No sale con varios archivos abiertos, ni si dentro del visor se abrió otro PDF. «Agregar sellos» descarga por su cuenta y siempre deja una copia; «Reparar PDF» quedó por fuera a propósito, para no reemplazar un archivo dañado.
- Algunas herramientas de BentoPDF, como «Rotar», pierden los campos, marcadores o adjuntos. Al reemplazar el original, la ventana lo avisa.
- Pruebas: `npx vitest run --testTimeout=60000`. Con el equipo ocupado, `ui-text-i18n` puede pasarse del tiempo normal. En Windows, entrar a la carpeta con `C:` en mayúscula.
- Al traer una versión de BentoPDF, Git puede preguntar por archivos que aquí se borraron, y los nuevos de esas carpetas vuelven a aparecer: se dejan borrados. Después del `git merge`, este comando los quita todos:

  ```bash
  git rm -rf --ignore-unmatch -- docs ':!docs/.vitepress/i18n' chart api cloudflare .github signatures bentopdf-airgap-bundle tasks Dockerfile Dockerfile.nonroot 'docker-compose*.yml' .dockerignore .trivyignore entrypoint.sh nginx.conf 'nginx-*.sh' .env.example SIMPLE_MODE.md STATIC-HOSTING.md TRANSLATION.md CCLA.md ICLA.md CODE_OF_CONDUCT.md COMMERCIAL-LICENSE.md CONTRIBUTING.md RELEASE.md SECURITY.md scripts/prepare-airgap.sh scripts/update-partials.js scripts/check-translations.js scripts/build.js scripts/extract-docs-labels.mjs public/images/badge.svg public/images/bentopdf-tools.png public/images/favicon.png public/images/nvidia-inception.svg 'public/images/vultr-logo-*.svg' 'public/images/og-*.png'
  ```

- No borrar aunque parezcan sobrar: las páginas comerciales y `blog/` (los pide la compilación), `docs/.vitepress/i18n`, `vercel.json`, `serve.json`, `.htaccess` y los otros idiomas (los leen las pruebas).
- Por lo borrado, no funcionan los comandos `docs:*`, `build:with-docs`, `build:production` ni `release` de `package.json`. Aquí no se usan.

## Medir la calidad frente a iLovePDF

Objetivo: saber, con los mismos documentos, dónde Nuestro PDF queda igual, mejor o peor que [iLovePDF](https://www.ilovepdf.com/es) gratis. En cantidad de herramientas, límites y privacidad ya va adelante; falta comprobar la calidad de los resultados.

### Preparar

- [ ] Reunir de 5 a 10 documentos parecidos a los de uso diario.
- [ ] Usar copias **sin datos privados**: iLovePDF los sube a sus servidores.
- [ ] Guardarlos **fuera de esta carpeta**: el repositorio es público.

### Comparar

Pasar cada documento por los dos y anotar el resultado: mejor, igual o peor.

| Prueba             | Documento                         | Qué mirar                                | Nuestro PDF | iLovePDF | Resultado |
| ------------------ | --------------------------------- | ---------------------------------------- | ----------- | -------- | --------- |
| Word a PDF         | Word con tablas e imágenes        | Letras, tablas, saltos de página         |             |          |           |
| Excel a PDF        | Excel con varias hojas            | Columnas cortadas, formatos de número    |             |          |           |
| PowerPoint a PDF   | Presentación con imágenes         | Letras y posición de los elementos       |             |          |           |
| Exportar a Word    | PDF con tablas                    | Que se pueda editar y conserve el diseño |             |          |           |
| Exportar a Excel   | PDF con tablas                    | Filas y columnas en su lugar             |             |          |           |
| Comprimir          | PDF pesado, con fotos             | Peso final, nitidez y tiempo             |             |          |           |
| Escaneo y OCR      | Escaneado en español              | Tildes, eñes y palabras mal leídas       |             |          |           |
| Editar texto       | PDF hecho en Word                 | Que la letra y el párrafo no cambien     |             |          |           |
| Firmar             | Documento de una o varias páginas | Nitidez de la firma y número de pasos    |             |          |           |
| Combinar y ordenar | Varios PDF                        | Orden, marcadores y tiempo               |             |          |           |

En los límites del plan gratis de iLovePDF (15 MB y un archivo para los de Office), anotar también lo que no deje hacer.

### Repetir en los equipos reales

- [ ] MacBook con Safari
- [ ] Computador de escritorio viejo: tiempo y si se queda pegado
- [ ] Celular
- [ ] En cada uno, un PDF de más de 100 páginas

### Al terminar

- [ ] Anotar lo que quedó peor y decidir qué vale la pena mejorar.

### Lo que iLovePDF tiene y aquí falta

Revisado el 28 de diciembre de 2026. Solo hacerlo si de verdad se necesita.

- PDF a PowerPoint
- HTML a PDF
- Traducir y resumir (de pago allá)
- Pedir firmas a otras personas
