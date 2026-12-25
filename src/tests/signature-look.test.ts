import { describe, expect, it } from 'vitest';
import type { Pixels } from '../js/personal/signature-image';
import { adaptInk, PLAIN, readPage } from '../js/personal/signature-look';

const SCALE = 3;

/** Hoja con trazos como de letras; `soft` son los pasos del borde. */
function sheet(ink: number, paper: number, soft: number): Pixels {
  const width = 300;
  const height = 300;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = 4 - Math.abs((x % 20) - 10);
      const cover = Math.min(1, Math.max(0, inside / soft + 0.5));
      const tone = paper + (ink - paper) * cover;
      data.fill(tone, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  }
  return { data, width, height };
}

function stroke(color: [number, number, number]): Pixels {
  const width = 40;
  const height = 40;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 10; y < 30; y += 1) {
    for (let x = 18; x < 22; x += 1) {
      data.set([...color, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const cover = ({ data }: Pixels) =>
  data.reduce((sum, value, i) => (i % 4 === 3 ? sum + value : sum), 0);

describe('firma adaptada a la hoja', () => {
  it('no toca nada en un PDF digital ni en una hoja en blanco', () => {
    expect(readPage(sheet(0, 255, 1), SCALE)).toEqual(PLAIN);
    expect(readPage(sheet(255, 255, 1), SCALE)).toEqual(PLAIN);
  });

  it('reconoce un escaneo borroso y pálido', () => {
    const look = readPage(sheet(70, 240, 5), SCALE);
    expect(look.blur).toBeGreaterThan(0.05);
    expect(look.black).toBeGreaterThan(30);
    expect(look.black).toBeLessThan(50);
  });

  it('suaviza sin apagar la firma ni cambiarle el color', () => {
    const before = stroke([30, 50, 170]);
    const after = adaptInk(before, { blur: 0.12, black: 20 }, 5);
    expect(cover(after) / cover(before)).toBeGreaterThan(1);
    expect(cover(after) / cover(before)).toBeLessThan(1.3);
    const at = (20 * 40 + 20) * 4;
    expect(after.data[at + 2] - after.data[at]).toBeGreaterThan(110);
    expect(after.data[(20 * 40 + 16) * 4 + 3]).toBeGreaterThan(0);
  });
});
