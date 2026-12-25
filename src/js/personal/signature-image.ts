/**
 * Saca la firma de una foto o un escaneo: quita el papel y conserva la tinta
 * con su color y sus tonos, para que se vea escrita sobre el documento.
 */
import { adaptInk, type PageLook } from './signature-look';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Lado mayor con que se analiza la foto y con que queda guardada la firma. */
export const WORK_SIZE = 1400;
export const SAVED_SIZE = 640;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Posición de un porcentaje de los valores, a partir de su histograma. */
function percentile(histogram: Uint32Array, from: number, part: number) {
  let total = 0;
  for (let i = from; i < histogram.length; i += 1) total += histogram[i];
  let seen = 0;
  for (let i = from; i < histogram.length; i += 1) {
    seen += histogram[i];
    if (seen >= total * part && seen > 0) return i;
  }
  return histogram.length - 1;
}

/**
 * Color del papel por zonas. En una foto la luz no es pareja: con un solo
 * color de fondo las sombras se confundirían con tinta.
 */
function paperColor({ data, width, height }: Pixels) {
  const size = Math.max(8, Math.ceil(Math.max(width, height) / 28));
  const columns = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const raw = new Float32Array(columns * rows * 3);
  const histogram = new Uint32Array(256);
  const light = (i: number) =>
    (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      histogram.fill(0);
      const right = Math.min(width, (column + 1) * size);
      const bottom = Math.min(height, (row + 1) * size);
      for (let y = row * size; y < bottom; y += 1) {
        for (let x = column * size; x < right; x += 1) {
          histogram[light((y * width + x) * 4) | 0] += 1;
        }
      }
      const limit = percentile(histogram, 0, 0.7);
      const sum = [0, 0, 0];
      let count = 0;
      for (let y = row * size; y < bottom; y += 1) {
        for (let x = column * size; x < right; x += 1) {
          const i = (y * width + x) * 4;
          if ((light(i) | 0) < limit) continue;
          sum[0] += data[i];
          sum[1] += data[i + 1];
          sum[2] += data[i + 2];
          count += 1;
        }
      }
      for (let c = 0; c < 3; c += 1) {
        raw[(row * columns + column) * 3 + c] = sum[c] / Math.max(1, count);
      }
    }
  }
  // Una zona tapada de tinta toma el color de papel de sus vecinas.
  const zones = new Float32Array(raw.length);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      for (let c = 0; c < 3; c += 1) {
        let best = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const y = clamp(row + dy, 0, rows - 1);
            const x = clamp(column + dx, 0, columns - 1);
            best = Math.max(best, raw[(y * columns + x) * 3 + c]);
          }
        }
        zones[(row * columns + column) * 3 + c] = best;
      }
    }
  }
  return (x: number, y: number, c: number): number => {
    const column = clamp(x / size - 0.5, 0, columns - 1);
    const row = clamp(y / size - 0.5, 0, rows - 1);
    const x0 = column | 0;
    const y0 = row | 0;
    const x1 = Math.min(columns - 1, x0 + 1);
    const y1 = Math.min(rows - 1, y0 + 1);
    const at = (zx: number, zy: number) => zones[(zy * columns + zx) * 3 + c];
    const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * (column - x0);
    const low = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * (column - x0);
    return top + (low - top) * (row - y0);
  };
}

/** Borra motas sueltas: puntos del papel o del escáner que no son trazo. */
function removeSpecks(alpha: Uint8ClampedArray, width: number, height: number) {
  const minimum = Math.max(6, Math.round((width * height) / 60_000));
  const seen = new Uint8Array(alpha.length);
  const stack: number[] = [];
  for (let start = 0; start < alpha.length; start += 1) {
    if (seen[start] || alpha[start] === 0) continue;
    const group: number[] = [];
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const at = stack.pop() as number;
      group.push(at);
      const x = at % width;
      const y = (at / width) | 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (seen[next] || alpha[next] === 0) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    if (group.length < minimum) for (const at of group) alpha[at] = 0;
  }
}

/** ¿La imagen ya viene sin fondo? */
export function isTransparent({ data }: Pixels): boolean {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 16) clear += 1;
  return clear > data.length / 4 / 20;
}

/**
 * Quita el papel. `cleaning` va de 0 (conserva hasta lo más tenue) a 1 (deja
 * solo la tinta fuerte).
 */
export function extractInk(source: Pixels, cleaning = 0.5): Pixels {
  const { data, width, height } = source;
  const output = new Uint8ClampedArray(data.length);
  if (isTransparent(source)) {
    output.set(data);
    return { data: output, width, height };
  }
  const paper = paperColor(source);
  // Cuánto oscurece cada punto al papel (0 a 255), en el canal que más cambia,
  // para que un lapicero azul o rojo cuente igual que uno negro.
  const flat = new Uint8ClampedArray(width * height * 3);
  const depth = new Uint8ClampedArray(width * height);
  const histogram = new Uint32Array(256);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      let least = 255;
      for (let c = 0; c < 3; c += 1) {
        const value = (data[at * 4 + c] / Math.max(1, paper(x, y, c))) * 255;
        flat[at * 3 + c] = value;
        least = Math.min(least, flat[at * 3 + c]);
      }
      depth[at] = 255 - least;
      histogram[depth[at]] += 1;
    }
  }
  const middle = percentile(histogram, 0, 0.5);
  const grain = Math.max(1, middle - percentile(histogram, 0, 0.16));
  const base = clamp(middle + grain * 4, 18, 90);
  const start = clamp(base * 2 ** ((cleaning - 0.5) * 3), 8, 170);
  const ink = percentile(histogram, Math.round(start) + 12, 0.6);
  const full = Math.max(start + 14, start + (ink - start) * 0.75);

  const alpha = new Uint8ClampedArray(width * height);
  for (let at = 0; at < alpha.length; at += 1) {
    alpha[at] = clamp((depth[at] - start) / (full - start), 0, 1) * 255;
  }
  removeSpecks(alpha, width, height);
  for (let at = 0; at < alpha.length; at += 1) {
    if (alpha[at] === 0) continue;
    const cover = alpha[at] / 255;
    // Se descuenta el papel del borde para que no quede un halo claro.
    for (let c = 0; c < 3; c += 1) {
      const value = flat[at * 3 + c];
      output[at * 4 + c] = clamp((value - (1 - cover) * 255) / cover, 0, value);
    }
    output[at * 4 + 3] = alpha[at];
  }
  return { data: output, width, height };
}

/** Recuadro que ocupa la firma, o null si no quedó nada. */
export function inkBox({ data, width, height }: Pixels): Box | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  const margin = 2;
  const x = Math.max(0, left - margin);
  const y = Math.max(0, top - margin);
  return {
    x,
    y,
    width: Math.min(width, right + margin + 1) - x,
    height: Math.min(height, bottom + margin + 1) - y,
  };
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas no disponible');
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}

/** Reduce por mitades: de un solo golpe los trazos finos quedan quebrados. */
function shrink(source: HTMLCanvasElement, limit: number): HTMLCanvasElement {
  let current = source;
  const longest = () => Math.max(current.width, current.height);
  while (longest() > limit) {
    const factor = Math.max(0.5, limit / longest());
    const next = canvasOf(current.width * factor, current.height * factor);
    next.context.drawImage(
      current,
      0,
      0,
      next.canvas.width,
      next.canvas.height
    );
    current = next.canvas;
  }
  return current;
}

/** Resolución de la firma dentro del PDF, en puntos de imagen por punto. */
const PER_POINT = 5;
/** Trazo que se ve bien a tamaño normal, y lo máximo que se refuerza. */
const GOOD_STROKE = 0.72 * PER_POINT;
const MAX_BODY = 1.7;

/** Grosor medio del trazo: el doble del área entre lo que mide su borde. */
export function strokeWidth({ data, width, height }: Pixels): number {
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height
      ? 0
      : data[(y * width + x) * 4 + 3] / 255;
  let area = 0;
  let edge = 0;
  for (let y = 0; y <= height; y += 1) {
    for (let x = 0; x <= width; x += 1) {
      const here = at(x, y);
      area += here;
      edge += Math.hypot(here - at(x - 1, y), here - at(x, y - 1));
    }
  }
  return edge === 0 ? 0 : (2 * area) / edge;
}

/**
 * Prepara la firma para el tamaño con que entra al documento. Con más puntos
 * de los necesarios los lectores de PDF se saltan parte del trazo y se ve
 * pálido y cortado; además refuerza un poco los trazos muy finos.
 */
export function fitSignature(
  image: HTMLImageElement,
  heightInPoints: number,
  look: PageLook
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const full = canvasOf(image.naturalWidth, image.naturalHeight);
  full.context.drawImage(image, 0, 0);
  const longest = Math.max(1, image.naturalWidth / image.naturalHeight);
  const small = shrink(full.canvas, heightInPoints * PER_POINT * longest);
  const { width, height } = small;
  const pixels = (
    small.getContext('2d') as CanvasRenderingContext2D
  ).getImageData(0, 0, width, height);
  const body = clamp(
    GOOD_STROKE / Math.max(0.1, strokeWidth(pixels)),
    1,
    MAX_BODY
  );
  for (let i = 3; i < pixels.data.length; i += 4) {
    pixels.data[i] = (1 - (1 - pixels.data[i] / 255) ** body) * 255;
  }
  const scale = height / heightInPoints;
  // Espacio alrededor para que el borde suavizado no quede cortado.
  const margin = Math.ceil(look.blur * scale * 3);
  const { canvas, context } = canvasOf(width + margin * 2, height + margin * 2);
  context.putImageData(pixels, margin, margin);
  if (look.blur > 0 || look.black > 0) {
    const roomy = context.getImageData(0, 0, canvas.width, canvas.height);
    roomy.data.set(adaptInk(roomy, look, scale).data);
    context.putImageData(roomy, 0, 0);
  }
  return {
    canvas,
    width: canvas.width / scale,
    height: canvas.height / scale,
  };
}

/** Abre la foto (también las HEIC del iPhone) al tamaño de trabajo. */
export async function readPhoto(file: File): Promise<Pixels> {
  let image = file;
  if (/\.hei[cf]$/i.test(file.name)) {
    const { preprocessImageFile } = await import('../utils/image-input-utils');
    image = await preprocessImageFile(file);
  }
  const url = URL.createObjectURL(image);
  try {
    const node = new Image();
    node.src = url;
    await node.decode();
    const { canvas, context } = canvasOf(
      node.naturalWidth || WORK_SIZE,
      node.naturalHeight || WORK_SIZE / 2
    );
    context.drawImage(node, 0, 0, canvas.width, canvas.height);
    const small = shrink(canvas, WORK_SIZE);
    const { width, height } = small;
    const { data } = (
      small.getContext('2d') as CanvasRenderingContext2D
    ).getImageData(0, 0, width, height);
    return { data, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Firma recortada y lista para guardar, o null si no se encontró tinta. */
export function cutSignature(
  photo: Pixels,
  cleaning: number
): HTMLCanvasElement | null {
  const ink = extractInk(photo, cleaning);
  const box = inkBox(ink);
  if (!box) return null;
  const { canvas, context } = canvasOf(box.width, box.height);
  const pixels = context.createImageData(ink.width, ink.height);
  pixels.data.set(ink.data);
  context.putImageData(pixels, -box.x, -box.y);
  return shrink(canvas, SAVED_SIZE);
}
