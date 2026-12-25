/**
 * LibreOffice WASM Converter Wrapper
 *
 * Uses @matbee/libreoffice-converter package for document conversion.
 * Handles progress tracking and provides simpler API.
 */

import { WorkerBrowserConverter } from '@matbee/libreoffice-converter/browser';
import type { InputFormat } from '@matbee/libreoffice-converter/browser';

import { trText } from '../i18n/i18n.js';

const LIBREOFFICE_LOCAL_PATH = import.meta.env.BASE_URL + 'libreoffice-wasm/';

export interface LoadProgress {
  phase: 'loading' | 'initializing' | 'converting' | 'complete' | 'ready';
  percent: number;
  message: string;
}

export type ProgressCallback = (progress: LoadProgress) => void;

// Singleton for converter instance
let converterInstance: LibreOfficeConverter | null = null;

const GZIP_MAGIC_FIRST = 0x1f;
const GZIP_MAGIC_SECOND = 0x8b;

/**
 * Cloudflare Pages no acepta archivos de más de 25 MiB. La compilación propia
 * los divide (scripts/personal-postbuild.mjs) y aquí se vuelven a unir.
 */
async function fetchWhole(url: string): Promise<Response> {
  if (!__SPLIT_LARGE_FILES__) return fetch(url);
  const index = await fetch(`${url}.parts.json`);
  if (!index.ok) return index;
  const { parts, size } = (await index.json()) as {
    parts: number;
    size: number;
  };
  const responses = await Promise.all(
    Array.from({ length: parts }, (_, i) => fetch(`${url}.part${i}`))
  );
  const failed = responses.find((response) => !response.ok);
  if (failed) return failed;
  const blob = new Blob(
    await Promise.all(responses.map((response) => response.blob()))
  );
  if (blob.size !== size) {
    throw new Error(`${url}: ${blob.size} / ${size}`);
  }
  return new Response(blob);
}

async function fetchAsDecompressedUrl(
  url: string,
  mimeType: string
): Promise<string> {
  const response = await fetchWhole(url);
  if (!response.ok) {
    throw new Error(
      trText('Failed to fetch {{url}}: HTTP {{status}}', {
        url,
        status: response.status,
      })
    );
  }

  let blob = await response.blob();
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === GZIP_MAGIC_FIRST && head[1] === GZIP_MAGIC_SECOND) {
    const decompressed = blob
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    blob = await new Response(decompressed).blob();
  }

  return URL.createObjectURL(new Blob([blob], { type: mimeType }));
}

const MAX_ATTEMPTS = 4;
const START_TIMEOUT_MS = 20_000;
const CONVERT_TIMEOUT_MS = 30_000;
const CONVERT_MS_PER_MB = 20_000;

const stalledMessage = (): string =>
  document.documentElement.lang.startsWith('es')
    ? 'El conversor no respondió. Recarga la página e inténtalo de nuevo.'
    : 'The converter did not respond. Reload the page and try again.';

/** Dice si la tarea terminó a tiempo. Si falló, deja pasar su error. */
async function settledWithin(
  task: Promise<unknown>,
  ms: number
): Promise<boolean> {
  let timer = 0;
  const late = new Promise<false>((resolve) => {
    timer = window.setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([task.then(() => true as const), late]);
  } finally {
    window.clearTimeout(timer);
    task.catch((): void => {});
  }
}

export class LibreOfficeConverter {
  private converter: WorkerBrowserConverter | null = null;
  private initialized = false;
  private initializing = false;
  private basePath: string;
  private createConverter!: () => WorkerBrowserConverter;

  constructor(basePath?: string) {
    this.basePath = basePath || LIBREOFFICE_LOCAL_PATH;
  }

  async initialize(onProgress?: ProgressCallback): Promise<void> {
    if (this.initialized) return;

    if (this.initializing) {
      while (this.initializing) {
        await new Promise((r) => setTimeout(r, 100));
      }
      return;
    }

    this.initializing = true;
    let progressCallback = onProgress; // Store original callback

    try {
      progressCallback?.({
        phase: 'loading',
        percent: 0,
        message: trText('Loading conversion engine...'),
      });

      const [sofficeWasmUrl, sofficeDataUrl] = await Promise.all([
        fetchAsDecompressedUrl(
          `${this.basePath}soffice.wasm.gz`,
          'application/wasm'
        ),
        fetchAsDecompressedUrl(
          `${this.basePath}soffice.data.gz`,
          'application/octet-stream'
        ),
      ]);

      this.createConverter = () =>
        new WorkerBrowserConverter({
          sofficeJs: `${this.basePath}soffice.js`,
          sofficeWasm: sofficeWasmUrl,
          sofficeData: sofficeDataUrl,
          sofficeWorkerJs: `${this.basePath}soffice.worker.js`,
          browserWorkerJs: `${this.basePath}browser.worker.global.js`,
          verbose: false,
          onProgress: (info: {
            phase: string;
            percent: number;
            message: string;
          }) => {
            if (progressCallback && !this.initialized) {
              const simplifiedMessage = trText(
                'Loading conversion engine ({{percent}}%)...',
                { percent: Math.round(info.percent) }
              );
              progressCallback({
                phase: info.phase as LoadProgress['phase'],
                percent: info.percent,
                message: simplifiedMessage,
              });
            }
          },
          onReady: () => {
            console.log('[LibreOffice] Ready!');
          },
          onError: (error: Error) => {
            console.error('[LibreOffice] Error:', error);
          },
        });
      this.converter = this.createConverter();

      // El motor a veces se queda pegado al arrancar: se cierra y se repite.
      for (let attempt = 1; ; attempt += 1) {
        const started = await settledWithin(
          this.converter.initialize(),
          START_TIMEOUT_MS * attempt
        );
        if (started) break;
        this.terminate();
        if (attempt === MAX_ATTEMPTS) throw new Error(stalledMessage());
        console.warn('[LibreOffice] Stalled while starting, restarting');
        this.converter = this.createConverter();
      }
      this.initialized = true;

      // Call completion message
      progressCallback?.({
        phase: 'ready',
        percent: 100,
        message: trText('Conversion engine ready!'),
      });

      // Null out the callback to prevent any late-firing progress updates
      progressCallback = undefined;
    } finally {
      this.initializing = false;
    }
  }

  isReady(): boolean {
    return this.initialized && this.converter !== null;
  }

  async convertToPdf(file: File): Promise<Blob> {
    if (!this.converter) {
      throw new Error(trText('Converter not initialized'));
    }

    console.log(`[LibreOffice] Converting ${file.name} to PDF...`);
    console.log(
      `[LibreOffice] File type: ${file.type}, Size: ${file.size} bytes`
    );

    try {
      console.log(`[LibreOffice] Reading file as ArrayBuffer...`);
      const arrayBuffer = await file.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      console.log(`[LibreOffice] File loaded, ${uint8Array.length} bytes`);

      console.log(`[LibreOffice] Calling converter.convert() with buffer...`);
      const startTime = Date.now();

      // Detect input format - critical for CSV to apply import filters
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      console.log(`[LibreOffice] Detected format from extension: ${ext}`);

      const result = await this.convertWithRestart(
        uint8Array,
        ext as InputFormat,
        file.name
      );

      const duration = Date.now() - startTime;
      console.log(
        `[LibreOffice] Conversion complete! Duration: ${duration}ms, Size: ${result.data.length} bytes`
      );

      // Create a copy to avoid SharedArrayBuffer type issues
      const data = new Uint8Array(result.data);
      return new Blob([data], { type: result.mimeType });
    } catch (error) {
      console.error(`[LibreOffice] Conversion FAILED for ${file.name}:`, error);
      console.error(`[LibreOffice] Error details:`, {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  /**
   * Convierte y, si el motor se queda pegado, lo reinicia y repite. El plazo
   * crece con el tamaño del archivo y con cada intento.
   */
  private async convertWithRestart(
    data: Uint8Array,
    inputFormat: InputFormat,
    fileName: string
  ) {
    const base =
      CONVERT_TIMEOUT_MS + (data.length / 1024 / 1024) * CONVERT_MS_PER_MB;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      if (!this.converter) await this.initialize();
      const conversion = this.converter!.convert(
        data.slice(),
        { outputFormat: 'pdf', inputFormat },
        fileName
      );
      if (await settledWithin(conversion, base * attempt)) return conversion;
      console.warn('[LibreOffice] Stalled while converting, restarting');
      this.terminate();
    }
    throw new Error(stalledMessage());
  }

  /** Cierra el motor sin esperar respuesta, porque pegado no contesta. */
  private terminate(): void {
    const stuck = this.converter as unknown as { worker: Worker | null } | null;
    stuck?.worker?.terminate();
    this.converter = null;
    this.initialized = false;
  }

  async wordToPdf(file: File): Promise<Blob> {
    return this.convertToPdf(file);
  }

  async pptToPdf(file: File): Promise<Blob> {
    return this.convertToPdf(file);
  }

  async excelToPdf(file: File): Promise<Blob> {
    return this.convertToPdf(file);
  }

  async destroy(): Promise<void> {
    if (this.converter) {
      await this.converter.destroy();
    }
    this.converter = null;
    this.initialized = false;
  }
}

export function getLibreOfficeConverter(
  basePath?: string
): LibreOfficeConverter {
  if (!converterInstance) {
    converterInstance = new LibreOfficeConverter(basePath);
  }
  return converterInstance;
}
