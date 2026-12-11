import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ImageService } from '../../services/image.service';
import { ImageInput } from './image-input';

describe('ImageInput', () => {
  let imageService: jasmine.SpyObj<ImageService>;

  beforeEach(async () => {
    imageService = jasmine.createSpyObj<ImageService>('ImageService', ['upload', 'usage', 'delete']);
    await TestBed.configureTestingModule({
      imports: [ImageInput],
      providers: [
        provideNoopAnimations(),
        { provide: ImageService, useValue: imageService },
      ],
    }).compileComponents();
  });

  it('previews valid HTTP(S) external URLs and rejects non-HTTP schemes', () => {
    const fixture = TestBed.createComponent(ImageInput);
    fixture.componentRef.setInput('label', 'Logo');
    fixture.componentRef.setInput('url', 'https://cdn.example.com/logo.png');
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.hasValidPreview()).toBeTrue();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.src).toContain('https://cdn.example.com/logo.png');

    component.onUrlChange('file:///tmp/photo.png');
    fixture.detectChanges();
    expect(component.hasValidPreview()).toBeFalse();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
  });

  it('uploads a valid image file and updates url model + emits uploaded event', () => {
    imageService.upload.and.returnValue(of({
      id: 1,
      objectKey: 'companies/1/img.jpg',
      url: 'https://pub.r2.dev/companies/1/img.jpg',
      originalFilename: 'foto.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 2048,
      width: 800,
      height: 600,
      createdAt: '2026-01-01T00:00:00Z',
    }));

    const fixture = TestBed.createComponent(ImageInput);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const uploadedSpy = jasmine.createSpy('uploaded');
    component.uploaded.subscribe(uploadedSpy);

    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'foto.jpg', { type: 'image/jpeg' });
    const fakeInput = { files: [file], value: 'C:\\fakepath\\foto.jpg' } as unknown as HTMLInputElement;
    component.onFileSelected({ target: fakeInput } as unknown as Event, fakeInput);

    expect(imageService.upload).toHaveBeenCalledOnceWith(file);
    expect(component.url()).toBe('https://pub.r2.dev/companies/1/img.jpg');
    expect(uploadedSpy).toHaveBeenCalledOnceWith('https://pub.r2.dev/companies/1/img.jpg');
    expect(component.errorMessage).toBe('');
  });

  it('rejects files larger than 10 MB or unsupported MIME types before calling API', () => {
    const fixture = TestBed.createComponent(ImageInput);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    const hugeFile = new File([new Uint8Array(10)], 'huge.png', { type: 'image/png' });
    Object.defineProperty(hugeFile, 'size', { value: 11 * 1024 * 1024 });
    const fakeInput1 = { files: [hugeFile], value: 'huge.png' } as unknown as HTMLInputElement;
    component.onFileSelected({ target: fakeInput1 } as unknown as Event, fakeInput1);
    expect(component.errorMessage).toContain('10 MB');
    expect(imageService.upload).not.toHaveBeenCalled();

    const gifFile = new File([new Uint8Array(10)], 'anim.gif', { type: 'image/gif' });
    const fakeInput2 = { files: [gifFile], value: 'anim.gif' } as unknown as HTMLInputElement;
    component.onFileSelected({ target: fakeInput2 } as unknown as Event, fakeInput2);
    expect(component.errorMessage).toContain('Formato inválido');
    expect(imageService.upload).not.toHaveBeenCalled();
  });

  it('displays backend error message when upload fails', () => {
    imageService.upload.and.returnValue(
      throwError(() => new HttpErrorResponse({
        status: 507,
        error: { messages: ['Limite global de armazenamento atingido.'] },
      })),
    );

    const fixture = TestBed.createComponent(ImageInput);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'ok.png', { type: 'image/png' });
    const fakeInput = { files: [file], value: 'ok.png' } as unknown as HTMLInputElement;
    component.onFileSelected({ target: fakeInput } as unknown as Event, fakeInput);

    expect(component.errorMessage).toBe('Limite global de armazenamento atingido.');
  });

  it('clears url and emits removed event on remove', () => {
    const fixture = TestBed.createComponent(ImageInput);
    fixture.componentRef.setInput('url', 'https://cdn.example.com/a.jpg');
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const removedSpy = jasmine.createSpy('removed');
    component.removed.subscribe(removedSpy);

    component.onRemove();
    expect(component.url()).toBe('');
    expect(removedSpy).toHaveBeenCalledTimes(1);
  });
});
