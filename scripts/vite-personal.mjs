// Conecta lo propio con Vite: tema claro/oscuro y arranque sin parpadeo.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const BOOT = 'src/js/personal/boot.js';

// BentoPDF trae los colores oscuros escritos a mano. Aquí se cambian por las
// variables de src/css/personal.css al compilar, sin editar sus archivos: así
// los estilos que lleguen con una actualización también quedan con tema.
const SURFACES = {
  bg: ['#222222', '#222', '34,34,34', '#111827', '17,24,39'],
  surface: [
    '#2a2a2a',
    '45,45,45',
    '#1f2937',
    '31,41,55',
    '#232b3a',
    '#262f3f',
    '15,23,42',
  ],
  raised: [
    '#383838',
    '#333',
    '52,52,52',
    '#374151',
    '55,65,81',
    '#3d3d3f',
    '#3e3e40',
    '51,65,85',
  ],
  line: ['#444444', '#444', '#4b5563', '75,85,99'],
};
const INKS = {
  ink: [
    '#fff',
    '#ffffff',
    '#f3f3f1',
    '#f4f4f1',
    '#f3f4f6',
    '#e5e7eb',
    '#e2e8f0',
  ],
  'ink-2': ['#d1d5db', '#b4b4b0', '#cbd5e1'],
  'ink-3': [
    '#9ca3af',
    '156,163,175',
    '#8d8d89',
    '#a3a3a0',
    '#6b7280',
    '#64748b',
    '#71717a',
    '#8e8e97',
  ],
  red: ['#fca5a5', '#fda4af', '#fecdd3', '#f87171'],
  yellow: ['#fcd34d'],
  green: ['#86efac', '#6ee7b7'],
  purple: ['#c4b5fd'],
  blue: ['#93c5fd'],
};
const ACCENTS = {
  accent: ['#6366f1', '99,102,241'],
  'accent-hover': ['#4f46e5', '79,70,229'],
  'accent-text': ['#818cf8', '#a5b4fc', '129,140,248', '165,180,252'],
};
const index = (groups) =>
  new Map(
    Object.entries(groups).flatMap(([name, values]) =>
      values.map((value) => [value, `var(--np-${name})`])
    )
  );
const surfaces = index(SURFACES);
const inks = index(INKS);
const accents = index(ACCENTS);

const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)/g;
const isInk = (property) =>
  /^(color|fill|stroke|caret-color|text-decoration-color)$/.test(property) ||
  /^--.*(text|muted|dim|white)/.test(property);

function themeColor(literal, property, onColor) {
  let key = literal.toLowerCase();
  let alpha = 1;
  if (key.startsWith('rgb')) {
    const parts = key.match(/[\d.]+%?/g) ?? [];
    key = parts.slice(0, 3).join(',');
    if (parts[3]) {
      alpha = parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : +parts[3];
    }
  }
  if (key === '255,255,255' && alpha < 1) {
    return onColor && isInk(property)
      ? literal
      : `rgb(var(--np-tint) / ${alpha})`;
  }
  let token = accents.get(key);
  if (!token && isInk(property)) token = onColor ? undefined : inks.get(key);
  else if (!token) token = surfaces.get(key);
  if (!token) return literal;
  return alpha < 1
    ? `color-mix(in srgb, ${token} ${+(alpha * 100).toFixed(1)}%, transparent)`
    : token;
}

export function themeCss(css) {
  return css.replace(/([^{}]*)\{([^{}]*)\}/g, (rule, selector, body) => {
    if (/@theme|\.light-mode/.test(selector)) return rule;
    const background =
      body.match(/(?:^|[;\s])background(?:-color)?:\s*([^;]+)/)?.[1] ?? '';
    // Lo que imita papel blanco se queda como está.
    if (
      /#(?:fff|ffffff|f6f8fa)\b|255,\s*255,\s*255,\s*0?\.[89]/.test(background)
    ) {
      return rule;
    }
    const literal = background.match(COLOR)?.[0]?.toLowerCase();
    const onColor =
      /accent/.test(background) ||
      (/^#/.test(literal ?? '') && !surfaces.has(literal));
    const themed = body.replace(
      /(^|[;{\s])(--?[\w-]+|[a-z-]+)(\s*:\s*)([^;]+)/g,
      (_, before, property, colon, value) =>
        before +
        property +
        colon +
        value.replace(COLOR, (color) => themeColor(color, property, onColor))
    );
    // Contaban con heredar letra blanca; en modo claro hay que decirlo.
    const solidAccent =
      /^var\(--(?:ec|lp-)accent\)|^#(?:6366f1|4f46e5)\b/i.test(background);
    const needsWhite = solidAccent && !/(?:^|[;\s])color:/.test(body);
    return `${selector}{${themed}${needsWhite ? ';color:#fff;' : ''}}`;
  });
}

export function personalPlugin() {
  let isBuild = false;
  let bootFile = '';
  return {
    name: 'nuestro-pdf',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    buildStart() {
      if (!isBuild) return;
      const source = fs.readFileSync(BOOT);
      const hash = createHash('sha256').update(source).digest('hex');
      bootFile = `assets/boot-${hash.slice(0, 10)}.js`;
      this.emitFile({ type: 'asset', fileName: bootFile, source });
    },
    transform(code, id) {
      // El editor de Markdown trae su propio modo claro.
      if (
        !/\/src\/css\/(?!personal|markdown-editor)[\w-]+\.css$/.test(
          id.replaceAll('\\', '/').split('?')[0]
        )
      ) {
        return null;
      }
      return { code: themeCss(code), map: null };
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const base = (process.env.BASE_URL || '/').replace(/\/?$/, '/');
        return {
          html: html.replace(
            /(<style[^>]*>)([\s\S]*?)(<\/style>)/g,
            (_, open, css, close) => open + themeCss(css) + close
          ),
          tags: [
            {
              tag: 'script',
              attrs: { src: base + (isBuild ? bootFile : BOOT) },
              injectTo: 'head-prepend',
            },
          ],
        };
      },
    },
  };
}
