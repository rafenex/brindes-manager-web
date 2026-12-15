import {
  buildCustomizationElementsFromLegacy,
  createWhiteBackgroundRemovedCanvas,
  CustomizationElement,
  hitTestTopmostElement,
  isAcceptedLogoFile,
  removeWhiteBackgroundFromImageData,
  RenderableImageSource,
  renderLogoComposition,
  renderMultiElementComposition,
} from './logo-canvas.util';

describe('logo-canvas.util', () => {
  it('accepts only PNG and JPG files', () => {
    expect(isAcceptedLogoFile(new File(['a'], 'logo.png', { type: 'image/png' }))).toBeTrue();
    expect(isAcceptedLogoFile(new File(['a'], 'logo.jpg', { type: 'image/jpeg' }))).toBeTrue();
    expect(isAcceptedLogoFile(new File(['a'], 'logo.jpeg', { type: 'image/jpeg' }))).toBeTrue();
    expect(isAcceptedLogoFile(new File(['a'], 'logo.webp', { type: 'image/webp' }))).toBeFalse();
    expect(isAcceptedLogoFile(new File(['a'], 'logo.svg', { type: 'image/svg+xml' }))).toBeFalse();
    expect(isAcceptedLogoFile(new File(['a'], 'doc.pdf', { type: 'application/pdf' }))).toBeFalse();
  });

  it('removes border-connected white and near-white pixels while preserving isolated internal white details', () => {
    // 10x10 image:
    // - Outer border (0..1 and 8..9): pure white (255,255,255) and near-white (246,245,243)
    // - Ring (2..7 except center 4..5): dark red (180, 20, 20)
    // - Isolated center (4..5, 4..5): pure white (255, 255, 255) inside the red ring
    const width = 10;
    const height = 10;
    const data = new Uint8ClampedArray(width * height * 4);

    const setPixel = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    };

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const isRing = x >= 2 && x <= 7 && y >= 2 && y <= 7;
        const isInnerWhite = x >= 4 && x <= 5 && y >= 4 && y <= 5;
        if (isInnerWhite) {
          setPixel(x, y, 255, 255, 255, 255);
        } else if (isRing) {
          setPixel(x, y, 180, 20, 20, 255);
        } else if ((x + y) % 2 === 0) {
          setPixel(x, y, 255, 255, 255, 255);
        } else {
          setPixel(x, y, 246, 245, 243, 255); // near-white JPEG background pixel
        }
      }
    }

    const original = new ImageData(data, width, height);
    const result = removeWhiteBackgroundFromImageData(original);

    const alphaAt = (img: ImageData, x: number, y: number) => img.data[(y * width + x) * 4 + 3];

    // Border white & near-white pixels became transparent
    expect(alphaAt(result, 0, 0)).toBe(0);
    expect(alphaAt(result, 1, 0)).toBe(0);
    expect(alphaAt(result, 9, 9)).toBe(0);

    // Colored ring remained opaque
    expect(alphaAt(result, 2, 2)).toBe(255);
    expect(alphaAt(result, 7, 7)).toBe(255);

    // Isolated white details inside the ring stayed completely opaque!
    expect(alphaAt(result, 4, 4)).toBe(255);
    expect(alphaAt(result, 5, 5)).toBe(255);

    // Original ImageData was not mutated (enabling undo)
    expect(alphaAt(original, 0, 0)).toBe(255);
  });

  it('preserves PNG transparency when composing over a blue pen photo', () => {
    // Blue pen photo canvas (40x40 solid blue)
    const penCanvas = document.createElement('canvas');
    penCanvas.width = 40;
    penCanvas.height = 40;
    const penCtx = penCanvas.getContext('2d')!;
    penCtx.fillStyle = 'rgb(0, 90, 200)';
    penCtx.fillRect(0, 0, 40, 40);

    // Transparent PNG logo canvas (20x20): transparent border, green square in center (6..13)
    const logoCanvas = document.createElement('canvas');
    logoCanvas.width = 20;
    logoCanvas.height = 20;
    const logoCtx = logoCanvas.getContext('2d')!;
    logoCtx.clearRect(0, 0, 20, 20);
    logoCtx.fillStyle = 'rgb(20, 180, 40)';
    logoCtx.fillRect(6, 6, 8, 8);

    // Compose onto output canvas
    const outCanvas = document.createElement('canvas');
    outCanvas.width = 40;
    outCanvas.height = 40;
    const outCtx = outCanvas.getContext('2d')!;

    renderLogoComposition(outCtx, penCanvas, 40, 40, logoCanvas, 20, 20, {
      posX: 0.5,
      posY: 0.5,
      scale: 0.5,
      rotation: 0,
    });

    // Corner outside logo center (transparent PNG area) must still be blue pen color
    const cornerPixel = outCtx.getImageData(12, 12, 1, 1).data;
    expect(cornerPixel[0]).toBeLessThan(15);
    expect(cornerPixel[2]).toBeGreaterThan(180);

    // Center pixel must be green logo color
    const centerPixel = outCtx.getImageData(20, 20, 1, 1).data;
    expect(centerPixel[1]).toBeGreaterThan(160);
    expect(centerPixel[2]).toBeLessThan(60);
  });

  it('creates a cutout canvas from an opaque JPG-like canvas without mutating source', () => {
    const source = document.createElement('canvas');
    source.width = 12;
    source.height = 12;
    const ctx = source.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 12, 12);
    ctx.fillStyle = '#111111';
    ctx.fillRect(3, 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(5, 5, 2, 2);

    const cutout = createWhiteBackgroundRemovedCanvas(source);
    const cutoutCtx = cutout.getContext('2d')!;

    expect(cutoutCtx.getImageData(0, 0, 1, 1).data[3]).toBe(0);
    expect(cutoutCtx.getImageData(5, 5, 1, 1).data[3]).toBe(255);
    expect(ctx.getImageData(0, 0, 1, 1).data[3]).toBe(255);
  });

  it('selects topmost element when overlapping and renders in layer order', () => {
    const base = document.createElement('canvas');
    base.width = 100;
    base.height = 100;
    const baseCtx = base.getContext('2d')!;
    baseCtx.fillStyle = '#000000';
    baseCtx.fillRect(0, 0, 100, 100);

    const red = document.createElement('canvas');
    red.width = 20;
    red.height = 20;
    red.getContext('2d')!.fillStyle = 'rgb(220, 20, 20)';
    red.getContext('2d')!.fillRect(0, 0, 20, 20);

    const green = document.createElement('canvas');
    green.width = 20;
    green.height = 20;
    green.getContext('2d')!.fillStyle = 'rgb(20, 200, 40)';
    green.getContext('2d')!.fillRect(0, 0, 20, 20);

    const elements: CustomizationElement[] = [
      { id: 'img-bottom', type: 'IMAGE', posX: 0.5, posY: 0.5, scale: 0.4, rotation: 0 },
      { id: 'img-top', type: 'IMAGE', posX: 0.5, posY: 0.5, scale: 0.4, rotation: 0 },
    ];
    const sources = new Map<string, RenderableImageSource>([
      ['img-bottom', { source: red, width: 20, height: 20 }],
      ['img-top', { source: green, width: 20, height: 20 }],
    ]);

    const out = document.createElement('canvas');
    out.width = 100;
    out.height = 100;
    const outCtx = out.getContext('2d')!;

    // Hit test at center must select img-top (later in array)
    const hit = hitTestTopmostElement(outCtx, 50, 50, 100, 100, elements, sources);
    expect(hit?.id).toBe('img-top');

    // Composition renders img-top over img-bottom (center pixel is green)
    renderMultiElementComposition(outCtx, base, 100, 100, elements, sources, 0);
    const center = outCtx.getImageData(50, 50, 1, 1).data;
    expect(center[1]).toBeGreaterThan(170);
    expect(center[0]).toBeLessThan(60);
  });

  it('reconstructs unified elements from legacy single logo and custom texts', () => {
    const reconstructed = buildCustomizationElementsFromLegacy({
      logoImageUrl: 'https://cdn.test/logo.png',
      logoPosX: 0.4,
      logoPosY: 0.3,
      logoScale: 0.5,
      logoRotation: 10,
      logoWhiteBgMode: 'BACKGROUND',
      customTexts: [
        { id: 't1', text: 'Olá', posX: 0.5, posY: 0.8, fontSize: 0.06, color: '#FFFFFF', rotation: 0 },
      ],
    });
    expect(reconstructed.length).toBe(2);
    expect(reconstructed[0].type).toBe('IMAGE');
    expect(reconstructed[0].imageUrl).toBe('https://cdn.test/logo.png');
    expect(reconstructed[0].whiteBgMode).toBe('BACKGROUND');
    expect(reconstructed[1].type).toBe('TEXT');
    expect(reconstructed[1].text).toBe('Olá');
  });
});
