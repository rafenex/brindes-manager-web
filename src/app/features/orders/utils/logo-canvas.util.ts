export interface LogoTransform {
  posX: number;
  posY: number;
  scale: number;
  rotation: number;
}

export interface WhiteBackgroundRemovalOptions {
  /** Minimum channel intensity (0-255) for a pixel to be treated as white/near-white. */
  threshold?: number;
  /** Maximum RGB channel spread (max - min) to ensure near-white neutrality. */
  maxChroma?: number;
  /** Apply 1px edge softening on light neutral pixels directly touching removed background. */
  feather?: boolean;
}

export const DEFAULT_LOGO_TRANSFORM: LogoTransform = {
  posX: 0.5,
  posY: 0.5,
  scale: 0.35,
  rotation: 0,
};

const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);
const ACCEPTED_EXTENSIONS = /\.(png|jpe?g)$/i;

export function isAcceptedLogoFile(file: File | null | undefined): boolean {
  if (!file) {
    return false;
  }
  const type = (file.type || '').toLowerCase();
  if (ACCEPTED_MIME_TYPES.has(type)) {
    return true;
  }
  return ACCEPTED_EXTENSIONS.test(file.name || '');
}

/**
 * Removes white and near-white pixels connected to the four outer edges of the image
 * using 4-connected BFS flood-fill. Isolated white regions inside the artwork are preserved.
 */
export function removeWhiteBackgroundFromImageData(
  source: ImageData,
  options: WhiteBackgroundRemovalOptions = {},
): ImageData {
  const threshold = options.threshold ?? 235;
  const maxChroma = options.maxChroma ?? 26;
  const feather = options.feather ?? true;

  const { width, height } = source;
  const output = new ImageData(new Uint8ClampedArray(source.data), width, height);
  const data = output.data;
  const totalPixels = width * height;
  if (totalPixels === 0) {
    return output;
  }

  const visited = new Uint8Array(totalPixels);
  const removed = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const isBorderWhiteOrTransparent = (pixelIndex: number): boolean => {
    const offset = pixelIndex * 4;
    const a = data[offset + 3];
    if (a <= 10) {
      return true;
    }
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    return min >= threshold && (max - min) <= maxChroma;
  };

  const enqueue = (x: number, y: number): void => {
    const idx = y * width + x;
    if (visited[idx] || !isBorderWhiteOrTransparent(idx)) {
      return;
    }
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  // Seed flood-fill exclusively from the four outer borders
  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    removed[idx] = 1;
    data[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < width) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < height) enqueue(x, y + 1);
  }

  // Optional 1px anti-alias softening strictly on direct neighbors of removed background pixels
  if (feather) {
    const featherMin = Math.max(195, threshold - 35);
    const featherChroma = maxChroma + 10;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (removed[idx]) {
          continue;
        }
        const touchesRemoved =
          (x > 0 && removed[idx - 1] === 1) ||
          (x + 1 < width && removed[idx + 1] === 1) ||
          (y > 0 && removed[idx - width] === 1) ||
          (y + 1 < height && removed[idx + width] === 1);
        if (!touchesRemoved) {
          continue;
        }
        const offset = idx * 4;
        const a = data[offset + 3];
        if (a === 0) {
          continue;
        }
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
        const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
        if (min >= featherMin && (max - min) <= featherChroma) {
          const factor = (threshold - min) / Math.max(1, threshold - featherMin);
          data[offset + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
        }
      }
    }
  }

  return output;
}

export function createWhiteBackgroundRemovedCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  options?: WhiteBackgroundRemovalOptions,
): HTMLCanvasElement {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const processed = removeWhiteBackgroundFromImageData(imageData, options);
  ctx.putImageData(processed, 0, 0);
  return canvas;
}

export function renderLogoComposition(
  ctx: CanvasRenderingContext2D,
  baseImage: CanvasImageSource,
  baseWidth: number,
  baseHeight: number,
  logoSource: CanvasImageSource | null,
  logoWidth: number,
  logoHeight: number,
  transform: LogoTransform,
): void {
  ctx.clearRect(0, 0, baseWidth, baseHeight);
  ctx.drawImage(baseImage, 0, 0, baseWidth, baseHeight);

  if (!logoSource || logoWidth <= 0 || logoHeight <= 0) {
    return;
  }

  const drawWidth = baseWidth * transform.scale;
  const drawHeight = drawWidth * (logoHeight / logoWidth);
  const centerX = baseWidth * transform.posX;
  const centerY = baseHeight * transform.posY;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logoSource, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  ctx.restore();
}

export function exportComposedImageFile(
  baseImage: HTMLImageElement,
  logoSource: HTMLImageElement | HTMLCanvasElement,
  logoWidth: number,
  logoHeight: number,
  transform: LogoTransform,
  filename = 'item-logo-composto.png',
): Promise<File> {
  const maxDim = 1600;
  let width = baseImage.naturalWidth || 800;
  let height = baseImage.naturalHeight || 800;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Canvas 2D context unavailable'));
  }

  renderLogoComposition(ctx, baseImage, width, height, logoSource, logoWidth, logoHeight, transform);

  return new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Não foi possível exportar a imagem composta.'));
        return;
      }
      resolve(new File([blob], filename, { type: 'image/png' }));
    }, 'image/png');
  });
}
