import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ManagedImageSrcDirective } from './managed-image-src.directive';
import { ImageService } from '../services/image.service';

@Component({
  standalone: true,
  imports: [ManagedImageSrcDirective],
  template: `<img [appManagedImageSrc]="managedUrl" [fallbackSrc]="fallbackSrc" alt="preview" />`,
})
class HostComponent {
  managedUrl: string | null = null;
  fallbackSrc: string | null = null;
}

describe('ManagedImageSrcDirective', () => {
  let imageService: jasmine.SpyObj<ImageService>;

  beforeEach(async () => {
    imageService = jasmine.createSpyObj<ImageService>('ImageService', ['fetchManagedContent']);
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: ImageService, useValue: imageService }],
    }).compileComponents();
  });

  it('loads managed image via authenticated ImageService and sets object URL', () => {
    const blob = new Blob(['png'], { type: 'image/png' });
    imageService.fetchManagedContent.and.returnValue(of(blob));

    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.managedUrl = 'https://api.exemplo.com.br/api/public/storage/companies/1/private/previa.png';
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(imageService.fetchManagedContent).toHaveBeenCalledOnceWith(
      'https://api.exemplo.com.br/api/public/storage/companies/1/private/previa.png',
    );
    expect(img.src).toContain('blob:');
    fixture.destroy();
  });

  it('uses fallbackSrc directly when managedUrl is absent or authenticated fetch fails', () => {
    imageService.fetchManagedContent.and.returnValue(throwError(() => new Error('403')));

    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.managedUrl = null;
    fixture.componentInstance.fallbackSrc = 'https://cdn.xbzbrindes.com.br/foto.jpg';
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(imageService.fetchManagedContent).not.toHaveBeenCalled();
    expect(img.src).toBe('https://cdn.xbzbrindes.com.br/foto.jpg');

    fixture.componentInstance.managedUrl = 'https://api.exemplo.com.br/api/public/storage/companies/1/private/fail.png';
    fixture.detectChanges();
    expect(imageService.fetchManagedContent).toHaveBeenCalledTimes(1);
    expect(img.src).toBe('https://cdn.xbzbrindes.com.br/foto.jpg');
    fixture.destroy();
  });
});
