import jsQR from "jsqr";

// Reads the text out of a QR code in an image file, entirely in the browser.
//
// Photos are much harder than screenshots (the code is small, tilted, blurry, unevenly
// lit), and no single decoder handles all of them. So several are tried in order, from
// cheapest to most thorough, and the first one that finds a code wins:
//   1. the browser's built-in BarcodeDetector (Chrome on Android, some desktops)
//   2. jsQR (small and fast) on one copy of the image. This is all a clean screenshot needs.
//   3. ZXing compiled to WebAssembly (the engine behind most phone scanner apps). It is much
//      more tolerant of photos, but ~1 MB, so it is only downloaded when 1 and 2 fail.
//      The .wasm file is copied into public/ by scripts/copy-wasm.mjs (npm postinstall).
//   4. only if ZXing couldn't run (for example the .wasm file is missing): jsQR again on
//      smaller copies, because jsQR is sensitive to scale and a size that fails can be
//      followed by one that works.

// Image sizes (longest side, in pixels) jsQR is tried on
const JSQR_FIRST_SIZES = [2000];
const JSQR_RETRY_SIZES = [1400, 1000];
const ZXING_SIZE = 2000;
const ZXING_WASM_URL = "/zxing_reader.wasm";

// BarcodeDetector isn't in TypeScript's DOM types yet.
type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;

function loadImage(file: File): Promise<{ img: HTMLImageElement; release: () => void } | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const release = () => URL.revokeObjectURL(objectUrl);
    const img = new Image();
    img.onload = () => resolve({ img, release });
    img.onerror = () => {
      release();
      resolve(null);
    };
    img.src = objectUrl;
  });
}

// The image's pixels, shrunk so its longest side is at most maxSide (never enlarged).
// drawImage applies the photo's EXIF rotation, so sideways phone photos come out upright.
function pixelsAt(img: HTMLImageElement, maxSide: number): ImageData | null {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

async function readWithBrowser(img: HTMLImageElement): Promise<string | null> {
  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
  if (!Detector) return null;
  try {
    const found = await new Detector({ formats: ["qr_code"] }).detect(img);
    return found[0]?.rawValue ?? null;
  } catch {
    return null;
  }
}

function readWithJsQr(img: HTMLImageElement, sizes: number[]): string | null {
  const tried = new Set<number>();
  for (const size of sizes) {
    const pixels = pixelsAt(img, size);
    // a small image gives the same copy for several sizes: don't scan it twice
    if (!pixels || tried.has(pixels.width)) continue;
    tried.add(pixels.width);
    const result = jsQR(pixels.data, pixels.width, pixels.height);
    if (result) return result.data;
  }
  return null;
}

type ZXing = typeof import("zxing-wasm/reader");
let zxing: Promise<ZXing> | null = null;

function loadZXing(): Promise<ZXing> {
  if (!zxing) {
    zxing = import("zxing-wasm/reader").then(async (module) => {
      await module.prepareZXingModule({
        // serve the wasm from this site rather than a CDN
        overrides: {
          locateFile: (path, prefix) => (path.endsWith(".wasm") ? ZXING_WASM_URL : prefix + path),
        },
        fireImmediately: true,
      });
      return module;
    });
    // if loading failed, allow another try next time
    zxing.catch(() => {
      zxing = null;
    });
  }
  return zxing;
}

// ran is false when ZXing could not be used at all (as opposed to running and finding nothing).
async function readWithZXing(img: HTMLImageElement): Promise<{ ran: boolean; text: string | null }> {
  try {
    const pixels = pixelsAt(img, ZXING_SIZE);
    if (!pixels) return { ran: false, text: null };
    const { readBarcodes } = await loadZXing();
    const found = await readBarcodes(pixels, {
      formats: ["QRCode"],
      tryHarder: true,
      tryRotate: true,
      tryInvert: true,
      tryDownscale: true,
      maxNumberOfSymbols: 1,
    });
    return { ran: true, text: found[0]?.text || null };
  } catch (e) {
    console.error("ZXing could not run", e);
    return { ran: false, text: null };
  }
}

// Resolves null if there is no code (or the file can't be read as an image).
export async function decodeQrCode(file: File): Promise<string | null> {
  const loaded = await loadImage(file);
  if (!loaded) return null;

  try {
    const quick = (await readWithBrowser(loaded.img)) ?? readWithJsQr(loaded.img, JSQR_FIRST_SIZES);
    if (quick) return quick;

    const zxing = await readWithZXing(loaded.img);
    if (zxing.text || zxing.ran) return zxing.text;

    return readWithJsQr(loaded.img, JSQR_RETRY_SIZES);
  } finally {
    loaded.release();
  }
}
