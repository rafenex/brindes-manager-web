import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ImageService } from '../../../../shared/services/image.service';
import { OrderItemLogoEditor } from './order-item-logo-editor';
import { OrderItemLogoPersonalization } from '../../services/order.service';

async function createPngBlob(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

describe('OrderItemLogoEditor', () => {
  let fixture: ComponentFixture<OrderItemLogoEditor>;
  let component: OrderItemLogoEditor;
  let imageService: jasmine.SpyObj<ImageService>;

  beforeEach(async () => {
    imageService = jasmine.createSpyObj<ImageService>('ImageService', [
      'fetchVariantPhoto',
      'fetchManagedContent',
      'upload',
    ]);

    await TestBed.configureTestingModule({
      imports: [OrderItemLogoEditor],
      providers: [{ provide: ImageService, useValue: imageService }],
    }).compileComponents();
  });

  it('loads blue pen photo via backend proxy, applies JPG logo, toggles white background removal & undo, and exports composed image', async () => {
    const bluePenBlob = await createPngBlob(120, 80, (ctx) => {
      ctx.fillStyle = '#0d47a1';
      ctx.fillRect(0, 0, 120, 80);
    });
    const jpgLikeLogoBlob = await createPngBlob(40, 40, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 40, 40);
      ctx.fillStyle = '#d32f2f';
      ctx.fillRect(8, 8, 24, 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(16, 16, 8, 8);
    });

    imageService.fetchVariantPhoto.and.returnValue(of(bluePenBlob));
    let uploadCounter = 0;
    imageService.upload.and.callFake(() => {
      uploadCounter += 1;
      const url = uploadCounter === 1
        ? 'https://r2.example.test/companies/1/logo-orig.jpg'
        : 'https://r2.example.test/companies/1/pen-composed.png';
      return of({
        id: uploadCounter,
        url,
        contentType: 'image/png',
        sizeBytes: 1024,
        width: 120,
        height: 80,
        createdAt: '2026-12-11T10:00:00Z',
      });
    });

    fixture = TestBed.createComponent(OrderItemLogoEditor);
    component = fixture.componentInstance;
    component.variantId = 77;
    component.productLabel = 'PEN-AZ - Caneta Azul';
    fixture.detectChanges();

    // Wait for async image load
    await new Promise((r) => setTimeout(r, 80));
    fixture.detectChanges();

    expect(imageService.fetchVariantPhoto).toHaveBeenCalledWith(77);
    expect(component.baseImage).not.toBeNull();

    // Select JPG logo file
    const logoFile = new File([jpgLikeLogoBlob], 'cliente-logo.jpg', { type: 'image/jpeg' });
    await component.onFileSelected({ target: { files: [logoFile], value: 'x' } } as unknown as Event);
    fixture.detectChanges();

    expect(component.hasLogo).toBeTrue();
    expect(component.removeWhiteBg).toBeFalse();

    // Remove white background in browser Canvas
    component.toggleRemoveWhiteBackground();
    expect(component.removeWhiteBg).toBeTrue();
    expect(component.cutoutLogoCanvas).not.toBeNull();

    const cutoutCtx = component.cutoutLogoCanvas!.getContext('2d')!;
    expect(cutoutCtx.getImageData(0, 0, 1, 1).data[3]).toBe(0); // outer white removed
    expect(cutoutCtx.getImageData(20, 20, 1, 1).data[3]).toBe(255); // inner white preserved

    // Undo white background removal
    component.toggleRemoveWhiteBackground();
    expect(component.removeWhiteBg).toBeFalse();

    // Re-apply white background removal, adjust scale & rotation, then confirm
    component.toggleRemoveWhiteBackground();
    component.onScaleSliderChange(45);
    component.onRotationSliderChange(18);

    let emitted: OrderItemLogoPersonalization | null | undefined;
    component.confirmed.subscribe((val) => (emitted = val));

    await component.confirm();

    expect(imageService.upload).toHaveBeenCalledTimes(2);
    expect(emitted).toEqual(jasmine.objectContaining({
      composedImageUrl: 'https://r2.example.test/companies/1/pen-composed.png',
      logoImageUrl: 'https://r2.example.test/companies/1/logo-orig.jpg',
      logoPosX: 0.5,
      logoPosY: 0.5,
      logoScale: 0.45,
      logoRotation: 18,
      logoRemoveWhiteBg: true,
      logoWhiteBgMode: 'BACKGROUND',
      productRotation: 0,
    }));
    expect(emitted?.customizationElements?.length).toBe(1);
    expect(emitted?.customizationElements?.[0].type).toBe('IMAGE');
    expect(emitted?.customizationElements?.[0].whiteBgMode).toBe('BACKGROUND');
  });

  it('restores original logo, transform, and white background removal state when reopening', async () => {
    const bluePenBlob = await createPngBlob(100, 100, (ctx) => {
      ctx.fillStyle = '#1565c0';
      ctx.fillRect(0, 0, 100, 100);
    });
    const savedLogoBlob = await createPngBlob(30, 30, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 30, 30);
      ctx.fillStyle = '#2e7d32';
      ctx.fillRect(6, 6, 18, 18);
    });

    imageService.fetchVariantPhoto.and.returnValue(of(bluePenBlob));
    imageService.fetchManagedContent.and.returnValue(of(savedLogoBlob));

    fixture = TestBed.createComponent(OrderItemLogoEditor);
    component = fixture.componentInstance;
    component.variantId = 77;
    component.initialPersonalization = {
      composedImageUrl: 'https://r2.example.test/companies/1/old-composed.png',
      logoImageUrl: 'https://r2.example.test/companies/1/logo-orig.png',
      logoPosX: 0.42,
      logoPosY: 0.61,
      logoScale: 0.38,
      logoRotation: -20,
      logoRemoveWhiteBg: true,
    };
    fixture.detectChanges();

    await new Promise((r) => setTimeout(r, 80));
    fixture.detectChanges();

    expect(imageService.fetchManagedContent).toHaveBeenCalledWith(
      'https://r2.example.test/companies/1/logo-orig.png',
    );
    expect(component.hasLogo).toBeTrue();
    expect(component.transform).toEqual({
      posX: 0.42,
      posY: 0.61,
      scale: 0.38,
      rotation: -20,
    });
    expect(component.removeWhiteBg).toBeTrue();
    expect(component.cutoutLogoCanvas).not.toBeNull();

    // Removing artwork and confirming emits null
    let emitted: OrderItemLogoPersonalization | null | undefined;
    component.confirmed.subscribe((val) => (emitted = val));
    component.removeArtwork();
    await component.confirm();
    expect(emitted).toBeNull();
  });

  it('supports multiple images and texts with individual white removal and preserves layer order', async () => {
    const baseBlob = await createPngBlob(120, 80, (ctx) => {
      ctx.fillStyle = '#0d47a1';
      ctx.fillRect(0, 0, 120, 80);
    });
    const imgBlob1 = await createPngBlob(30, 30, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 30, 30);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(6, 6, 18, 18);
    });
    const imgBlob2 = await createPngBlob(30, 30, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 30, 30);
      ctx.fillStyle = '#047857';
      ctx.fillRect(6, 6, 18, 18);
    });

    imageService.fetchVariantPhoto.and.returnValue(of(baseBlob));
    let uploadCounter = 0;
    imageService.upload.and.callFake(() => {
      uploadCounter += 1;
      return of({
        id: uploadCounter,
        url: `https://r2.example.test/companies/1/upload-${uploadCounter}.png`,
        contentType: 'image/png',
        sizeBytes: 512,
        width: 120,
        height: 80,
        createdAt: '2026-12-12T10:00:00Z',
      });
    });

    fixture = TestBed.createComponent(OrderItemLogoEditor);
    component = fixture.componentInstance;
    component.variantId = 88;
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 80));
    fixture.detectChanges();

    // Add Image 1 -> Text 1 -> Image 2
    const file1 = new File([imgBlob1], 'logo-1.png', { type: 'image/png' });
    const file2 = new File([imgBlob2], 'logo-2.png', { type: 'image/png' });
    await component.onFileSelected({ target: { files: [file1], value: 'a' } } as unknown as Event);
    const img1Id = component.elements[0].id;
    component.toggleRemoveWhite(); // remove white ONLY on image 1

    component.chooseAddText();
    component.updateSelectedTextContent('Brinde 2026');

    await component.onFileSelected({ target: { files: [file2], value: 'b' } } as unknown as Event);
    const img2Id = component.elements[2].id;

    expect(component.elements.length).toBe(3);
    expect(component.elements[0].whiteBgMode).toBe('BACKGROUND');
    expect(component.elements[2].whiteBgMode).toBe('NONE');

    // Select image 1 and confirm image 2 remains NONE
    component.selectElement(img1Id);
    expect(component.selectedImageWhiteBgMode).toBe('BACKGROUND');
    component.selectElement(img2Id);
    expect(component.selectedImageWhiteBgMode).toBe('NONE');

    let emitted: OrderItemLogoPersonalization | null | undefined;
    component.confirmed.subscribe((val) => (emitted = val));
    await component.confirm();

    expect(imageService.upload).toHaveBeenCalledTimes(3); // img1 + img2 + composed
    expect(emitted?.customizationElements?.length).toBe(3);
    expect(emitted?.customizationElements?.map((e) => e.type)).toEqual(['IMAGE', 'TEXT', 'IMAGE']);
    expect(emitted?.customizationElements?.[0].whiteBgMode).toBe('BACKGROUND');
    expect(emitted?.customizationElements?.[2].whiteBgMode).toBe('NONE');
  });
});
