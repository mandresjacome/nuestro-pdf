// Ajustes finales de dist/: marca, páginas que sobran y archivos grandes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const config = JSON.parse(fs.readFileSync('personal.config.json', 'utf8'));
const MAX = 25 * 1024 * 1024; // límite por archivo de Cloudflare Pages
const PART = 20 * 1024 * 1024;

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

// 1. Páginas comerciales de BentoPDF, idiomas sin usar y archivos sueltos.
const REMOVE_PAGES = [
  'about',
  'contact',
  'faq',
  'privacy',
  'terms',
  'licensing',
  'kura',
  'hyper-compress',
  'pdf-converter',
  'pdf-editor',
  'pdf-security',
  'pdf-merge-split',
];
for (const base of [DIST, ...config.languages.map((l) => path.join(DIST, l))]) {
  for (const page of REMOVE_PAGES) {
    fs.rmSync(path.join(base, `${page}.html`), { force: true });
  }
  fs.rmSync(path.join(base, 'blog'), { recursive: true, force: true });
}
const locales = path.join(DIST, 'locales');
for (const lang of fs.readdirSync(locales)) {
  if (!config.languages.includes(lang) && lang !== 'en') {
    fs.rmSync(path.join(locales, lang), { recursive: true });
  }
}
fs.rmSync(path.join(DIST, 'CHANGELOG.md'), { force: true });
fs.rmSync(path.join(DIST, 'funding.json'), { force: true });

// 2. Nombre propio y fuera de los buscadores.
for (const file of walk(DIST).filter((f) => f.endsWith('.html'))) {
  const html = fs
    .readFileSync(file, 'utf8')
    .replace(/\s*<link[^>]+rel="(?:canonical|alternate)"[^>]*>/g, '')
    .replace(/\s*<meta[^>]+(?:property="og:|name="twitter:)[^>]*>/g, '')
    .replace(/\s*<meta\s+name="(?:robots|author|keywords)"[^>]*>/g, '')
    .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
    .replace(/<title>([\s\S]*?)<\/title>/, (_, title) => {
      const clean = title.replace(/\s*\|\s*BentoPDF\s*/, '').trim();
      return `<title>${clean.replaceAll('BentoPDF', config.name)}</title>`;
    })
    .replace(
      '</head>',
      '  <meta name="robots" content="noindex, nofollow" />\n  </head>'
    )
    .replaceAll('/images/favicon.svg', '/images/icono/icono.svg')
    .replaceAll('/images/favicon-192x192.png', '/images/icono/192.png')
    .replaceAll('/images/favicon-512x512.png', '/images/icono/512.png')
    .replaceAll('/images/apple-touch-icon.png', '/images/icono/apple-180.png');
  fs.writeFileSync(file, html);
}
fs.writeFileSync(path.join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
fs.rmSync(path.join(DIST, 'sitemap.xml'), { force: true });

// Avisos que salen en pantalla («hay una nueva versión de…»). Las claves se
// dejan igual porque son las que busca el código.
for (const lang of fs.readdirSync(locales)) {
  const file = path.join(locales, lang, 'ui.json');
  if (!fs.existsSync(file)) continue;
  const texts = JSON.parse(fs.readFileSync(file, 'utf8'), (_, value) =>
    typeof value === 'string'
      ? value.replaceAll('BentoPDF', config.name)
      : value
  );
  fs.writeFileSync(file, JSON.stringify(texts));
}

// 3. Instalable en el computador y en el celular.
const manifestPath = path.join(DIST, 'site.webmanifest');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
// Chrome solo ofrece un icono nuevo a quien ya la instaló si cambia su dirección:
// al rediseñarlo hay que usar otra carpeta.
const appIcon = (file, size, purpose) => ({
  src: `/images/icono/${file}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose,
});
Object.assign(manifest, {
  icons: [
    ...[32, 48, 64, 96, 128, 192, 256, 512].map((size) =>
      appIcon(size, size, 'any')
    ),
    ...[192, 512].map((size) =>
      appIcon(`recortable-${size}`, size, 'maskable')
    ),
  ],
  name: config.name,
  short_name: config.name,
  description: 'Herramientas de PDF que trabajan en tu propio equipo',
  lang: config.language,
  start_url: `/${config.language}/`,
  scope: '/',
  theme_color: '#0f766e',
  orientation: 'any',
  // Ya instalada, el sistema la ofrece para abrir los PDF: uno por ventana.
  file_handlers: [
    {
      action: `/${config.language}/`,
      accept: { 'application/pdf': ['.pdf'] },
      launch_type: 'multiple-clients',
    },
  ],
});
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

// BentoPDF le agrega el idioma a todos los enlaces, también al de esta descarga.
fs.renameSync(
  path.join(DIST, 'windows'),
  path.join(DIST, config.language, 'windows')
);

// Los visores de firma y sellos no traen es-CO ni es-419 y caían en inglés.
for (const viewer of ['pdfjs-viewer', 'pdfjs-annotation-viewer/web']) {
  const file = path.join(DIST, viewer, 'locale/locale.json');
  const paths = JSON.parse(fs.readFileSync(file, 'utf8'));
  paths.es ??= paths['es-mx'];
  if (!paths.es) throw new Error(`${file} cambió: falta es-mx`);
  fs.writeFileSync(file, JSON.stringify(paths));
}

// 4. Motores de PDF y de lectura de escaneados, desde los paquetes oficiales.
const copy = (from, to, filter) =>
  fs.cpSync(path.join('node_modules', from), path.join(DIST, 'motores', to), {
    recursive: true,
    filter,
  });
for (const dir of ['dist', 'assets']) {
  copy(`@bentopdf/pymupdf-wasm/${dir}`, `pymupdf/${dir}`);
}
copy('@bentopdf/gs-wasm/assets', 'ghostscript');
copy(
  'coherentpdf/dist/coherentpdf.browser.min.js',
  'cpdf/coherentpdf.browser.min.js'
);
copy('tesseract.js/dist/worker.min.js', 'ocr/worker.min.js');
copy('tesseract.js-core', 'ocr/core', (file) => {
  const relative = path.relative('node_modules/tesseract.js-core', file);
  return relative === '' || /^tesseract-core.*\.(js|wasm)$/.test(relative);
});
for (const lang of ['spa', 'eng']) {
  copy(
    `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
    `ocr/idiomas/${lang}.traineddata.gz`
  );
}
copy(
  '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf',
  'ocr/letras/NotoSans-Regular.ttf'
);

// Ya no hace falta permitir el servidor externo de los motores. Safari no
// entiende «credentialless» y sin aislamiento no convierte archivos de Office.
const headersPath = path.join(DIST, '_headers');
const headers = fs.readFileSync(headersPath, 'utf8');
if (!headers.includes('Cross-Origin-Embedder-Policy: credentialless')) {
  throw new Error('_headers cambió: revisa Cross-Origin-Embedder-Policy');
}
fs.writeFileSync(
  headersPath,
  headers
    .replace(
      / https:\/\/(?:cdn\.jsdelivr\.net|rawcdn\.githack\.com)[^\s;]*/g,
      ''
    )
    .replaceAll(
      'Cross-Origin-Embedder-Policy: credentialless',
      'Cross-Origin-Embedder-Policy: require-corp'
    )
);

// El visor guarda las imágenes sin fondo sobre blanco, y ese blanco destiñe las
// firmas al verlas a tamaño normal. Se usa el color medio de la propia imagen.
const pdfWorkerPath = path.join(DIST, 'pdfjs-viewer/pdf.worker.mjs');
const pdfWorker = fs.readFileSync(pdfWorkerPath, 'utf8');
const whiteFill = /(if \(hasAlpha\) \{\s*ctx\.fillStyle = )"white";/;
if (!whiteFill.test(pdfWorker)) {
  throw new Error('pdf.worker.mjs cambió: revisa el fondo de las firmas');
}
const meanColor = `(pixels => {
        let red = 0, green = 0, blue = 0, total = 1;
        for (let i = 0; i < pixels.length; i += 4) {
          const alpha = pixels[i + 3];
          red += pixels[i] * alpha;
          green += pixels[i + 1] * alpha;
          blue += pixels[i + 2] * alpha;
          total += alpha;
        }
        return \`rgb(\${Math.round(red / total)}, \${Math.round(green / total)}, \${Math.round(blue / total)})\`;
      })(data);`;
fs.writeFileSync(
  pdfWorkerPath,
  pdfWorker.replace(whiteFill, (_, start) => start + meanColor)
);

// Las copias guardadas en cada equipo conservan el contenido y las cabeceras con
// que llegaron: al cambiar algo de aquí hay que subir este número.
const workerPath = path.join(DIST, 'sw.js');
const worker = fs.readFileSync(workerPath, 'utf8');
const renewed = worker.replace(/'(bentopdf-v\d+)'/, "'$1-np3'");
if (renewed === worker) throw new Error('sw.js cambió: revisa CACHE_VERSION');
fs.writeFileSync(workerPath, renewed);

// Con 4 hilos el conversor de Office se queda pegado más seguido que con 8.
const officePath = path.join(DIST, 'libreoffice-wasm/soffice.js');
const office = fs.readFileSync(officePath, 'utf8');
if (!office.includes('pthreadPoolSize=4;')) {
  throw new Error('soffice.js cambió: revisa el número de hilos');
}
fs.writeFileSync(
  officePath,
  office.replace('pthreadPoolSize=4;', 'pthreadPoolSize=8;')
);

// 5. Archivos de más de 25 MiB, en partes.
for (const file of walk(DIST)) {
  const { size } = fs.statSync(file);
  if (size <= MAX) continue;
  if (!file.includes('libreoffice-wasm')) {
    throw new Error(`${file} supera 25 MiB y nada lo vuelve a unir`);
  }
  const data = fs.readFileSync(file);
  const parts = Math.ceil(size / PART);
  for (let i = 0; i < parts; i += 1) {
    fs.writeFileSync(
      `${file}.part${i}`,
      data.subarray(i * PART, (i + 1) * PART)
    );
  }
  fs.writeFileSync(`${file}.parts.json`, JSON.stringify({ parts, size }));
  fs.rmSync(file);
}

// 6. Huella de esta versión. La campanita compara la de la página abierta con la
// publicada; si no cambia ningún archivo, la huella es la misma y no avisa.
const hash = crypto.createHash('sha256');
for (const file of walk(DIST).sort()) {
  hash.update(path.relative(DIST, file).replaceAll('\\', '/'));
  hash.update(fs.readFileSync(file));
}
const version = hash.digest('hex').slice(0, 12);
fs.writeFileSync(path.join(DIST, 'version.txt'), version);
for (const file of walk(DIST).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(
    file,
    html.replace(
      '</head>',
      `  <meta name="np-version" content="${version}" />\n  </head>`
    )
  );
}
console.log(`Listo: ${walk(DIST).length} archivos en dist/`);
