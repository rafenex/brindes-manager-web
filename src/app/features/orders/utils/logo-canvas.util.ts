export type WhiteBgRemovalMode = 'NONE' | 'BACKGROUND' | 'ALL_WHITE';
export type ProductRotation = 0 | 90 | 180 | 270;
export type CustomizationElementType = 'IMAGE' | 'TEXT';

export const MAX_CUSTOMIZATION_IMAGES = 5;
export const MAX_CUSTOMIZATION_TEXTS = 20;

export interface CustomizationElement {
  id: string;
  type: CustomizationElementType;
  imageUrl?: string | null;
  fileName?: string | null;
  posX: number;
  posY: number;
  scale?: number | null;
  rotation: number;
  removeWhiteBg?: boolean | null;
  whiteBgMode?: WhiteBgRemovalMode | null;
  text?: string | null;
  fontSize?: number | null;
  color?: string | null;
  fontFamily?: string | null;
  cropX?: number | null;
  cropY?: number | null;
  cropW?: number | null;
  cropH?: number | null;
  leadingIcon?: 'NONE' | 'PHONE' | 'MOBILE' | 'WHATSAPP' | null;
}

export interface RenderableImageSource {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export function normalizeProductRotation(value?: number | null): ProductRotation {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  const mod = ((Math.round(value) % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) {
    return mod;
  }
  return 0;
}

export function rotatedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  productRotation: ProductRotation,
): { width: number; height: number } {
  const w = Math.max(1, naturalWidth || 800);
  const h = Math.max(1, naturalHeight || 800);
  return productRotation === 90 || productRotation === 270
    ? { width: h, height: w }
    : { width: w, height: h };
}

function normalizeAngle180(deg: number): number {
  let next = deg;
  while (next > 180) next -= 360;
  while (next < -180) next += 360;
  return next;
}

/**
 * Rotates logo and text overlays by one 90-degree step (+1 clockwise, -1 counter-clockwise)
 * so every applied element stays locked to its visual position and orientation on the product.
 */
export function rotateOverlayByStep90(
  direction: 1 | -1,
  oldBaseWidth: number,
  oldBaseHeight: number,
  transform: LogoTransform,
  texts: LogoTextItem[],
): { transform: LogoTransform; texts: LogoTextItem[] } {
  const aspectRatio = Math.max(0.1, oldBaseWidth / Math.max(1, oldBaseHeight));
  const mapPoint = (x: number, y: number) =>
    direction === 1 ? { x: 1 - y, y: x } : { x: y, y: 1 - x };
  const angleDelta = direction === 1 ? 90 : -90;

  const nextLogoPos = mapPoint(transform.posX, transform.posY);
  const nextTransform: LogoTransform = {
    posX: nextLogoPos.x,
    posY: nextLogoPos.y,
    scale: Math.max(0.05, Math.min(2.0, transform.scale * aspectRatio)),
    rotation: normalizeAngle180(transform.rotation + angleDelta),
  };

  const nextTexts = texts.map(t => {
    const p = mapPoint(t.posX, t.posY);
    return {
      ...t,
      posX: p.x,
      posY: p.y,
      fontSize: Math.max(0.02, Math.min(0.25, t.fontSize * aspectRatio)),
      rotation: normalizeAngle180((t.rotation || 0) + angleDelta),
    };
  });

  return { transform: nextTransform, texts: nextTexts };
}

export interface LogoTransform {
  posX: number;
  posY: number;
  scale: number;
  rotation: number;
}

export interface LogoTextItem {
  id: string;
  text: string;
  posX: number;
  posY: number;
  fontSize: number;
  color: string;
  rotation: number;
  fontFamily?: string | null;
}

export const TEXT_COLOR_SWATCHES = ['#111827', '#FFFFFF', '#1E3A8A', '#B91C1C', '#047857', '#D97706'];
export const DEFAULT_TEXT_FONT = 'Arial, Helvetica, sans-serif';

export function resolveWhiteBgMode(
  mode?: string | null,
  legacyRemoveWhiteBg?: boolean | null,
): WhiteBgRemovalMode {
  if (mode === 'ALL_WHITE' || mode === 'BACKGROUND' || mode === 'NONE') {
    return mode;
  }
  return legacyRemoveWhiteBg ? 'BACKGROUND' : 'NONE';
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

/**
 * Removes ALL white and near-white pixels across the entire logo (including enclosed
 * white regions inside letters and symbols), applying smooth edge anti-aliasing and
 * white halo decontamination while preserving the logo's original colors.
 */
export function removeAllWhiteFromImageData(
  source: ImageData,
  options: WhiteBackgroundRemovalOptions = {},
): ImageData {
  const threshold = options.threshold ?? 235;
  const maxChroma = options.maxChroma ?? 26;
  const feather = options.feather ?? true;
  const featherMin = Math.max(175, threshold - 50);
  const featherChroma = maxChroma + 18;

  const { width, height } = source;
  const output = new ImageData(new Uint8ClampedArray(source.data), width, height);
  const data = output.data;
  const totalPixels = width * height;

  for (let i = 0; i < totalPixels; i++) {
    const offset = i * 4;
    const a = data[offset + 3];
    if (a <= 10) {
      data[offset + 3] = 0;
      continue;
    }

    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const chroma = max - min;

    if (min >= threshold && chroma <= maxChroma) {
      data[offset + 3] = 0;
      continue;
    }

    if (feather && min >= featherMin && chroma <= featherChroma) {
      const lumFactor = Math.max(0, Math.min(1, (threshold - min) / Math.max(1, threshold - featherMin)));
      const chromaFactor = chroma <= maxChroma
        ? 0
        : Math.max(0, Math.min(1, (chroma - maxChroma) / Math.max(1, featherChroma - maxChroma)));
      const keepAlpha = Math.max(lumFactor, chromaFactor);
      const nextAlpha = Math.round(a * keepAlpha);
      data[offset + 3] = nextAlpha;

      // Decontaminate white fringe on semi-transparent anti-aliased edges
      if (nextAlpha > 0 && keepAlpha < 0.98) {
        const inv = 1 - keepAlpha;
        data[offset] = Math.max(0, Math.min(255, Math.round((r - 255 * inv) / keepAlpha)));
        data[offset + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * inv) / keepAlpha)));
        data[offset + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * inv) / keepAlpha)));
      }
    }
  }

  return output;
}

export function createAllWhiteRemovedCanvas(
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
  const processed = removeAllWhiteFromImageData(imageData, options);
  ctx.putImageData(processed, 0, 0);
  return canvas;
}

export function createProcessedLogoCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  mode: WhiteBgRemovalMode,
  options?: WhiteBackgroundRemovalOptions,
): HTMLCanvasElement | null {
  if (mode === 'BACKGROUND') {
    return createWhiteBackgroundRemovedCanvas(source, options);
  }
  if (mode === 'ALL_WHITE') {
    return createAllWhiteRemovedCanvas(source, options);
  }
  return null;
}

export function measureLogoTextBox(
  ctx: CanvasRenderingContext2D,
  item: LogoTextItem,
  baseWidth: number,
  baseHeight: number,
): { cx: number; cy: number; width: number; height: number; fontPx: number } {
  const fontPx = Math.max(8, Math.round(baseWidth * item.fontSize));
  const lines = (item.text || ' ').split('\n');
  ctx.save();
  ctx.font = `700 ${fontPx}px ${item.fontFamily || DEFAULT_TEXT_FONT}`;
  let maxLineWidth = 0;
  for (const line of lines) {
    const w = ctx.measureText(line || ' ').width;
    if (w > maxLineWidth) {
      maxLineWidth = w;
    }
  }
  ctx.restore();
  const lineHeight = fontPx * 1.18;
  const width = Math.max(24, maxLineWidth + 12);
  const height = Math.max(16, lines.length > 1 ? lineHeight * lines.length + 4 : fontPx * 1.25);
  return {
    cx: baseWidth * item.posX,
    cy: baseHeight * item.posY,
    width,
    height,
    fontPx,
  };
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
  texts: LogoTextItem[] = [],
  productRotation: ProductRotation = 0,
): void {
  ctx.clearRect(0, 0, baseWidth, baseHeight);
  if (productRotation === 0) {
    ctx.drawImage(baseImage, 0, 0, baseWidth, baseHeight);
  } else {
    ctx.save();
    ctx.translate(baseWidth / 2, baseHeight / 2);
    ctx.rotate((productRotation * Math.PI) / 180);
    if (productRotation === 90 || productRotation === 270) {
      ctx.drawImage(baseImage, -baseHeight / 2, -baseWidth / 2, baseHeight, baseWidth);
    } else {
      ctx.drawImage(baseImage, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);
    }
    ctx.restore();
  }

  if (logoSource && logoWidth > 0 && logoHeight > 0) {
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

  for (const item of texts) {
    const content = (item.text || '').trim();
    if (!content) {
      continue;
    }
    const fontPx = Math.max(10, Math.round(baseWidth * item.fontSize));
    ctx.save();
    ctx.translate(baseWidth * item.posX, baseHeight * item.posY);
    ctx.rotate(((item.rotation || 0) * Math.PI) / 180);
    ctx.font = `700 ${fontPx}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = item.color || '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(content, 0, 0);
    ctx.restore();
  }
}

export function exportComposedImageFile(
  baseImage: HTMLImageElement,
  logoSource: HTMLImageElement | HTMLCanvasElement | null,
  logoWidth: number,
  logoHeight: number,
  transform: LogoTransform,
  filename = 'item-logo-composto.png',
  texts: LogoTextItem[] = [],
  productRotation: ProductRotation = 0,
): Promise<File> {
  const maxDim = 1600;
  const dims = rotatedDimensions(baseImage.naturalWidth || 800, baseImage.naturalHeight || 800, productRotation);
  let width = dims.width;
  let height = dims.height;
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

  renderLogoComposition(ctx, baseImage, width, height, logoSource, logoWidth, logoHeight, transform, texts, productRotation);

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

export function rotateCustomizationElementsByStep90(
  direction: 1 | -1,
  oldBaseWidth: number,
  oldBaseHeight: number,
  elements: CustomizationElement[],
): CustomizationElement[] {
  const aspectRatio = Math.max(0.1, oldBaseWidth / Math.max(1, oldBaseHeight));
  const mapPoint = (x: number, y: number) =>
    direction === 1 ? { x: 1 - y, y: x } : { x: y, y: 1 - x };
  const angleDelta = direction === 1 ? 90 : -90;

  return elements.map((el) => {
    const p = mapPoint(el.posX, el.posY);
    if (el.type === 'IMAGE') {
      const baseScale = el.scale ?? DEFAULT_LOGO_TRANSFORM.scale;
      return {
        ...el,
        posX: p.x,
        posY: p.y,
        scale: Math.max(0.05, Math.min(2.0, baseScale * aspectRatio)),
        rotation: normalizeAngle180((el.rotation || 0) + angleDelta),
      };
    }
    const baseFont = el.fontSize ?? 0.055;
    return {
      ...el,
      posX: p.x,
      posY: p.y,
      fontSize: Math.max(0.02, Math.min(0.25, baseFont * aspectRatio)),
      rotation: normalizeAngle180((el.rotation || 0) + angleDelta),
    };
  });
}

export function getCustomizationElementBox(
  ctx: CanvasRenderingContext2D,
  el: CustomizationElement,
  baseWidth: number,
  baseHeight: number,
  imageSources: Map<string, RenderableImageSource>,
): { cx: number; cy: number; width: number; height: number; rotationRad: number } | null {
  if (el.type === 'IMAGE') {
    const img = imageSources.get(el.id);
    if (!img || img.width <= 0 || img.height <= 0) {
      return null;
    }
    const scale = el.scale ?? DEFAULT_LOGO_TRANSFORM.scale;
    const width = baseWidth * scale;
    const height = width * (img.height / img.width);
    return {
      cx: baseWidth * el.posX,
      cy: baseHeight * el.posY,
      width,
      height,
      rotationRad: ((el.rotation || 0) * Math.PI) / 180,
    };
  }
  const content = (el.text || '').trim();
  if (!content) {
    return null;
  }
  const box = measureLogoTextBox(
    ctx,
    {
      id: el.id,
      text: content,
      posX: el.posX,
      posY: el.posY,
      fontSize: el.fontSize ?? 0.055,
      color: el.color || '#111827',
      rotation: el.rotation || 0,
      fontFamily: el.fontFamily || DEFAULT_TEXT_FONT,
    },
    baseWidth,
    baseHeight,
  );
  return {
    cx: box.cx,
    cy: box.cy,
    width: box.width,
    height: box.height,
    rotationRad: ((el.rotation || 0) * Math.PI) / 180,
  };
}

export function hitTestTopmostElement(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseWidth: number,
  baseHeight: number,
  elements: CustomizationElement[],
  imageSources: Map<string, RenderableImageSource>,
): CustomizationElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    const box = getCustomizationElementBox(ctx, el, baseWidth, baseHeight, imageSources);
    if (!box) {
      continue;
    }
    const dx = x - box.cx;
    const dy = y - box.cy;
    const cos = Math.cos(-box.rotationRad);
    const sin = Math.sin(-box.rotationRad);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    const pad = el.type === 'TEXT' ? 6 : 0;
    if (
      Math.abs(localX) <= box.width / 2 + pad &&
      Math.abs(localY) <= box.height / 2 + pad
    ) {
      return el;
    }
  }
  return null;
}

export function renderMultiElementComposition(
  ctx: CanvasRenderingContext2D,
  baseImage: CanvasImageSource,
  baseWidth: number,
  baseHeight: number,
  elements: CustomizationElement[],
  imageSources: Map<string, RenderableImageSource>,
  productRotation: ProductRotation = 0,
): void {
  ctx.clearRect(0, 0, baseWidth, baseHeight);
  if (productRotation === 0) {
    ctx.drawImage(baseImage, 0, 0, baseWidth, baseHeight);
  } else {
    ctx.save();
    ctx.translate(baseWidth / 2, baseHeight / 2);
    ctx.rotate((productRotation * Math.PI) / 180);
    if (productRotation === 90 || productRotation === 270) {
      ctx.drawImage(baseImage, -baseHeight / 2, -baseWidth / 2, baseHeight, baseWidth);
    } else {
      ctx.drawImage(baseImage, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);
    }
    ctx.restore();
  }

  for (const el of elements) {
    if (el.type === 'IMAGE') {
      const img = imageSources.get(el.id);
      if (!img || img.width <= 0 || img.height <= 0) {
        continue;
      }
      const scale = el.scale ?? DEFAULT_LOGO_TRANSFORM.scale;
      const cx0 = el.cropX != null && el.cropY != null && el.cropW != null && el.cropH != null
        && el.cropW >= 0.05 && el.cropH >= 0.05
        ? { x: Math.max(0, Math.min(0.95, el.cropX)), y: Math.max(0, Math.min(0.95, el.cropY)), w: Math.max(0.05, Math.min(1, el.cropW)), h: Math.max(0.05, Math.min(1, el.cropH)) }
        : null;
      const sx = cx0 ? Math.round(cx0.x * img.width) : 0;
      const sy = cx0 ? Math.round(cx0.y * img.height) : 0;
      const sw = cx0 ? Math.max(1, Math.min(img.width - sx, Math.round(cx0.w * img.width))) : img.width;
      const sh = cx0 ? Math.max(1, Math.min(img.height - sy, Math.round(cx0.h * img.height))) : img.height;
      const drawWidth = baseWidth * scale;
      const drawHeight = drawWidth * (sh / sw);
      const centerX = baseWidth * el.posX;
      const centerY = baseHeight * el.posY;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(((el.rotation || 0) * Math.PI) / 180);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (cx0) {
        ctx.drawImage(img.source, sx, sy, sw, sh, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      } else {
        ctx.drawImage(img.source, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      }
      ctx.restore();
    } else if (el.type === 'TEXT') {
      const raw = (el.text || '').trim();
      if (!raw) {
        continue;
      }
      const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length === 0) {
        continue;
      }
      const fontPx = Math.max(8, Math.round(baseWidth * (el.fontSize ?? 0.055)));
      const lineHeight = fontPx * 1.18;
      ctx.save();
      ctx.translate(baseWidth * el.posX, baseHeight * el.posY);
      ctx.rotate(((el.rotation || 0) * Math.PI) / 180);
      ctx.font = `700 ${fontPx}px ${el.fontFamily || DEFAULT_TEXT_FONT}`;
      ctx.fillStyle = el.color || '#111827';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < lines.length; i++) {
        const yOffset = (i - (lines.length - 1) / 2) * lineHeight;
        ctx.fillText(lines[i], 0, yOffset);
      }
      ctx.restore();
    }
  }
}

export function exportMultiElementComposedBlob(
  baseImage: HTMLImageElement,
  elements: CustomizationElement[],
  imageSources: Map<string, RenderableImageSource>,
  productRotation: ProductRotation = 0,
): Promise<Blob> {
  const maxDim = 1600;
  const dims = rotatedDimensions(baseImage.naturalWidth || 800, baseImage.naturalHeight || 800, productRotation);
  let width = dims.width;
  let height = dims.height;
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

  renderMultiElementComposition(ctx, baseImage, width, height, elements, imageSources, productRotation);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Não foi possível exportar a imagem composta.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function exportMultiElementComposedFile(
  baseImage: HTMLImageElement,
  elements: CustomizationElement[],
  imageSources: Map<string, RenderableImageSource>,
  filename = 'item-logo-composto.png',
  productRotation: ProductRotation = 0,
): Promise<File> {
  const blob = await exportMultiElementComposedBlob(baseImage, elements, imageSources, productRotation);
  return new File([blob], filename, { type: 'image/png' });
}

export function buildCustomizationElementsFromLegacy(legacy: {
  customizationElements?: CustomizationElement[] | null;
  logoImageUrl?: string | null;
  logoPosX?: number | null;
  logoPosY?: number | null;
  logoScale?: number | null;
  logoRotation?: number | null;
  logoRemoveWhiteBg?: boolean | null;
  logoWhiteBgMode?: string | null;
  customTexts?: LogoTextItem[] | null;
}): CustomizationElement[] {
  if (legacy.customizationElements && legacy.customizationElements.length > 0) {
    return legacy.customizationElements.map((el, idx) => {
      if (el.type === 'IMAGE') {
        const mode = resolveWhiteBgMode(el.whiteBgMode, el.removeWhiteBg);
        return {
          id: el.id || `img-${idx + 1}`,
          type: 'IMAGE' as const,
          imageUrl: el.imageUrl ?? null,
          fileName: el.fileName ?? null,
          posX: Number.isFinite(el.posX) ? el.posX : DEFAULT_LOGO_TRANSFORM.posX,
          posY: Number.isFinite(el.posY) ? el.posY : DEFAULT_LOGO_TRANSFORM.posY,
          scale: Number.isFinite(el.scale) ? (el.scale as number) : DEFAULT_LOGO_TRANSFORM.scale,
          rotation: Number.isFinite(el.rotation) ? el.rotation : 0,
          removeWhiteBg: mode !== 'NONE',
          whiteBgMode: mode,
          cropX: Number.isFinite(el.cropX) ? (el.cropX as number) : null,
          cropY: Number.isFinite(el.cropY) ? (el.cropY as number) : null,
          cropW: Number.isFinite(el.cropW) ? (el.cropW as number) : null,
          cropH: Number.isFinite(el.cropH) ? (el.cropH as number) : null,
        };
      }
      return {
        id: el.id || `txt-${idx + 1}`,
        type: 'TEXT' as const,
        text: el.text || '',
        posX: Number.isFinite(el.posX) ? el.posX : 0.5,
        posY: Number.isFinite(el.posY) ? el.posY : 0.72,
        fontSize: Number.isFinite(el.fontSize) ? (el.fontSize as number) : 0.055,
        color: el.color || '#111827',
        rotation: Number.isFinite(el.rotation) ? el.rotation : 0,
        fontFamily: el.fontFamily || DEFAULT_TEXT_FONT,
        leadingIcon: el.leadingIcon ?? 'NONE',
      };
    });
  }

  const result: CustomizationElement[] = [];
  if (legacy.logoImageUrl) {
    const mode = resolveWhiteBgMode(legacy.logoWhiteBgMode, legacy.logoRemoveWhiteBg);
    result.push({
      id: 'img-1',
      type: 'IMAGE',
      imageUrl: legacy.logoImageUrl,
      fileName: null,
      posX: legacy.logoPosX ?? DEFAULT_LOGO_TRANSFORM.posX,
      posY: legacy.logoPosY ?? DEFAULT_LOGO_TRANSFORM.posY,
      scale: legacy.logoScale ?? DEFAULT_LOGO_TRANSFORM.scale,
      rotation: legacy.logoRotation ?? DEFAULT_LOGO_TRANSFORM.rotation,
      removeWhiteBg: mode !== 'NONE',
      whiteBgMode: mode,
    });
  }
  for (let i = 0; i < (legacy.customTexts?.length ?? 0); i++) {
    const t = legacy.customTexts![i];
    if (!t) continue;
    result.push({
      id: t.id || `txt-${i + 1}`,
      type: 'TEXT',
      text: t.text || '',
      posX: t.posX ?? 0.5,
      posY: t.posY ?? 0.72,
      fontSize: t.fontSize ?? 0.055,
      color: t.color || '#111827',
      rotation: t.rotation ?? 0,
    });
  }
  return result;
}
