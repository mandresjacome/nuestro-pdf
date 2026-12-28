// Compila la versión propia. Los datos se cambian en personal.config.json.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const config = JSON.parse(fs.readFileSync('personal.config.json', 'utf8'));
const env = {
  ...process.env,
  SIMPLE_MODE: 'true',
  SPLIT_LARGE_FILES: 'true',
  APP_LANGUAGES: config.languages.join(','),
  VITE_DEFAULT_LANGUAGE: config.language,
  VITE_LANGUAGE_SWITCHER: String(config.languageSwitcher),
  VITE_BRAND_NAME: config.name,
  VITE_BRAND_LOGO: 'images/icono/icono.svg',
  VITE_SOURCE_URL: config.sourceUrl,
  VITE_FOOTER_TEXT: config.footer,
  VITE_AUTHOR: config.author,
  VITE_AUTHOR_URL: config.authorUrl,
  // Motores incluidos en la app: no se descargan de otros servidores.
  VITE_WASM_PYMUPDF_URL: '/motores/pymupdf/',
  VITE_WASM_GS_URL: '/motores/ghostscript/',
  VITE_WASM_CPDF_URL: '/motores/cpdf/',
  VITE_TESSERACT_WORKER_URL: '/motores/ocr/worker.min.js',
  VITE_TESSERACT_CORE_URL: '/motores/ocr/core',
  VITE_TESSERACT_LANG_URL: '/motores/ocr/idiomas',
  VITE_TESSERACT_AVAILABLE_LANGUAGES: 'spa,eng',
  VITE_OCR_FONT_BASE_URL: '/motores/ocr/letras',
};

// `npm run dev:personal` abre la misma versión con recarga al guardar.
if (process.argv.includes('--dev')) {
  const { status } = spawnSync('npx vite', {
    shell: true,
    stdio: 'inherit',
    env,
  });
  process.exit(status ?? 1);
}

const steps = [
  'node scripts/generate-blog.mjs',
  'node scripts/generate-static-tool-links.mjs',
  'npx tsc',
  'npx vite build',
  'node scripts/generate-i18n-pages.mjs',
  'node scripts/generate-security-headers.mjs',
  'node scripts/personal-postbuild.mjs',
];
for (const step of steps) {
  console.log(`\n> ${step}`);
  const { status } = spawnSync(step, { shell: true, stdio: 'inherit', env });
  if (status !== 0) process.exit(status ?? 1);
}
