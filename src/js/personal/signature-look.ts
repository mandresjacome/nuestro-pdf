/**
 * Adapta la firma a la hoja donde se pone. En un escaneo el negro no es negro
 * del todo y los bordes son borrosos: una firma perfecta encima se ve pegada.
 * En un PDF digital no cambia nada, y el color de la tinta siempre se respeta.
 */
import type { Pixels } from './signature-image';

export interface PageLook {
  /** Cuánto suavizar los bordes, en puntos del documento. */
  blur: number;
  /** Tono más oscuro de la hoja: 0 es negro puro. */
  black: number;
}

export const PLAIN: PageLook = { blur: 0, black: 0 };

/** Se adapta a medias: igualarla del todo la deja tan pálida que se pierde. */
const SHARE = 0.55;
/** Topes, para que siga siendo la misma firma. */
const MAX_BLUR = 0.12;
const MAX_BLACK = 60;
/** Cuánto se refuerza el trazo por lo que se aclara al suavizarlo. */
const RECOVER = 5;
const SHARP = 1.2;

/** Mide la hoja. `scale` es cuántos puntos de imagen hay por punto del PDF. */
export function readPage(
  { data, width, height }: Pixels,
  scale: number
): PageLook {
  const gray = new Uint8Array(width * height);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < gray.length; i += 1) {
    gray[i] = (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;
    histogram[gray[i]] += 1;
  }
  let paper = 255;
  for (let tone = 254; tone >= 0; tone -= 1) {
    if (histogram[tone] > histogram[paper]) paper = tone;
  }
  // Una hoja oscura (una foto, una portada) no dice cómo es la tinta.
  if (paper < 160) return PLAIN;
  let dark = 0;
  for (let tone = 0; tone < paper - 80; tone += 1) dark += histogram[tone];
  if (dark < 400) return PLAIN;
  let black = 0;
  for (let seen = histogram[0]; seen < dark * 0.1; seen += histogram[black]) {
    black += 1;
  }

  // Ancho de los bordes: lo que tarda en pasar del papel a la tinta.
  const contrast = paper - black;
  const high = paper - contrast * 0.15;
  const low = black + contrast * 0.3;
  const reach = Math.ceil(scale * 3);
  const widths = new Uint32Array(400);
  let edges = 0;
  const cross = (from: number, to: number, level: number) =>
    (from - level) / Math.max(1, from - to);
  const follow = (at: number, step: number, room: number) => {
    let start = 0;
    for (let i = 1; i <= Math.min(reach, room); i += 1) {
      const before = gray[at + (i - 1) * step];
      const here = gray[at + i * step];
      if (here > before) return;
      if (before >= high && here < high)
        start = i - 1 + cross(before, here, high);
      if (here <= low) {
        const wide = i - 1 + cross(before, here, low) - start;
        widths[Math.min(399, Math.round((wide / scale) * 100))] += 1;
        edges += 1;
        return;
      }
    }
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      if (gray[at] < high) continue;
      if (x + 1 < width && gray[at + 1] < high) follow(at, 1, width - 1 - x);
      if (x > 0 && gray[at - 1] < high) follow(at, -1, x);
      if (y + 1 < height && gray[at + width] < high) {
        follow(at, width, height - 1 - y);
      }
      if (y > 0 && gray[at - width] < high) follow(at, -width, y);
    }
  }
  if (edges < 200) return PLAIN;
  let middle = 0;
  for (let seen = widths[0]; seen < edges / 2; seen += widths[middle]) {
    middle += 1;
  }
  const edge = middle / 100;
  // Dibujar la hoja ya ensancha el borde cerca de un punto de imagen: con eso o
  // apenas más, es un PDF digital o un escaneo muy nítido y no se toca nada.
  const own = 1 / scale;
  if (edge < own * SHARP) return PLAIN;
  return {
    blur: Math.min(MAX_BLUR, (Math.sqrt(edge ** 2 - own ** 2) / 1.56) * SHARE),
    black: Math.min(MAX_BLACK, black * SHARE),
  };
}

/** Suaviza y aclara la firma según la hoja. `scale` como en `readPage`. */
export function adaptInk(
  { data, width, height }: Pixels,
  { blur, black }: PageLook,
  scale: number
): Pixels {
  const sigma = blur * scale;
  const body = 1 + blur * RECOVER;
  const result = new Uint8ClampedArray(data.length);
  // Color por transparencia: así el borde no se mezcla con lo vacío.
  let layer = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const cover = data[i + 3] / 255;
    for (let c = 0; c < 3; c += 1) layer[i + c] = data[i + c] * cover;
    layer[i + 3] = cover;
  }
  if (sigma > 0.05) {
    const reach = Math.ceil(sigma * 3);
    const weights = Array.from({ length: reach * 2 + 1 }, (_, i) =>
      Math.exp(-((i - reach) ** 2) / (2 * sigma ** 2))
    );
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    for (const across of [true, false]) {
      const next = new Float32Array(layer.length);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          for (let k = -reach; k <= reach; k += 1) {
            const fx = across ? x + k : x;
            const fy = across ? y : y + k;
            if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
            const weight = weights[k + reach] / total;
            const from = (fy * width + fx) * 4;
            const to = (y * width + x) * 4;
            for (let c = 0; c < 4; c += 1) {
              next[to + c] += layer[from + c] * weight;
            }
          }
        }
      }
      layer = next;
    }
  }
  for (let i = 0; i < data.length; i += 4) {
    const cover = layer[i + 3];
    if (cover < 0.002) continue;
    for (let c = 0; c < 3; c += 1) {
      result[i + c] = black + (layer[i + c] / cover) * (1 - black / 255);
    }
    result[i + 3] = (1 - (1 - Math.min(1, cover)) ** body) * 255;
  }
  return { data: result, width, height };
}
