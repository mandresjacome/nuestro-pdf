import { describe, expect, it } from 'vitest';
import {
  extractInk,
  inkBox,
  isTransparent,
  strokeWidth,
  type Pixels,
} from '../js/personal/signature-image';

/** Papel con luz despareja y un trazo diagonal de tinta. */
function photo(ink: [number, number, number] = [60, 58, 62]): Pixels {
  const width = 240;
  const height = 120;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const light = 235 - (x / width) * 80 + ((x * 7 + y * 13) % 5);
      const stroke = x > 60 && x < 180 && Math.abs(y - x / 2) < 2;
      for (let c = 0; c < 3; c += 1) {
        data[(y * width + x) * 4 + c] = stroke ? (ink[c] * light) / 255 : light;
      }
      data[(y * width + x) * 4 + 3] = 255;
    }
  }
  return { data, width, height };
}

const pixel = ({ data, width }: Pixels, x: number, y: number) => [
  ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
];

describe('firma a partir de una foto', () => {
  it('quita el papel aunque la luz no sea pareja', () => {
    const result = extractInk(photo());
    expect(pixel(result, 10, 100)[3]).toBe(0);
    expect(pixel(result, 230, 20)[3]).toBe(0);
    expect(pixel(result, 120, 60)[3]).toBeGreaterThan(240);
  });

  it('conserva el tono de la tinta en vez de volverla negra', () => {
    const gray = pixel(extractInk(photo([90, 88, 92])), 120, 60);
    expect(gray[0]).toBeGreaterThan(70);
    expect(gray[0]).toBeLessThan(110);
    const blue = pixel(extractInk(photo([40, 60, 170])), 120, 60);
    expect(blue[2] - blue[0]).toBeGreaterThan(90);
  });

  it('recorta justo la firma', () => {
    const box = inkBox(extractInk(photo()));
    expect(box?.x).toBeGreaterThan(54);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThan(186);
  });

  it('no inventa una firma en una hoja en blanco', () => {
    const blank = photo([255, 255, 255]);
    expect(inkBox(extractInk(blank))).toBeNull();
  });

  it('mide el grosor del trazo', () => {
    const line = (thick: number): Pixels => {
      const data = new Uint8ClampedArray(200 * 40 * 4);
      for (let y = 15; y < 15 + thick; y += 1) {
        for (let x = 10; x < 190; x += 1) data[(y * 200 + x) * 4 + 3] = 255;
      }
      return { data, width: 200, height: 40 };
    };
    expect(strokeWidth(line(2))).toBeCloseTo(2, 0);
    expect(strokeWidth(line(6))).toBeCloseTo(6, 0);
    expect(
      strokeWidth({ data: line(2).data.fill(0), width: 200, height: 40 })
    ).toBe(0);
  });

  it('respeta las imágenes que ya vienen sin fondo', () => {
    const clear = photo();
    for (let i = 3; i < clear.data.length / 2; i += 4) clear.data[i] = 0;
    expect(isTransparent(clear)).toBe(true);
    expect(extractInk(clear).data).toEqual(clear.data);
    expect(isTransparent(photo())).toBe(false);
  });
});
