import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import {
  InstagramPostContext,
  InstagramPostService,
  ProductInstagramPost,
} from '../../services/instagram-post.service';
import { InstagramPostModal } from './instagram-post-modal';

describe('InstagramPostModal', () => {
  let serviceSpy: jasmine.SpyObj<InstagramPostService>;

  const sampleContext: InstagramPostContext = {
    productId: 10,
    productName: 'Garrafa Térmica ER143B',
    productReference: 'ER143B',
    companyName: 'DVR Brindes',
    catalogPhotos: [
      { url: 'https://cdn.test/er143b-main.jpg', label: 'Galeria principal', source: 'PRODUCT_GALLERY' },
      { url: 'https://cdn.test/er143b-azul.jpg', label: 'Azul', source: 'VARIANT' },
    ],
    scenarios: [],
    quota: {
      dailyLimit: 0,
      usedToday: 0,
      remainingToday: 2147483647,
      usageDate: '2026-12-06',
      resetsAt: '2026-12-07T00:00:00-03:00',
      paidGenerationEnabled: false,
      unlimited: true,
    },
  };

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<InstagramPostService>('InstagramPostService', [
      'getContext',
      'generate',
      'regenerateImage',
      'savePost',
    ]);
    serviceSpy.getContext.and.returnValue(of(sampleContext));

    await TestBed.configureTestingModule({
      imports: [InstagramPostModal, NoopAnimationsModule],
      providers: [
        { provide: InstagramPostService, useValue: serviceSpy },
        MessageService,
      ],
    }).compileComponents();
  });

  it('renders only Descreva o post without scenario selector or Adicionar cenario and generates preview for ER143B azul', () => {
    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const text = (fixture.nativeElement.textContent as string) || '';

    expect(text).toContain('Descreva o post');
    expect(text).not.toContain('Cenário do post');
    expect(text).not.toContain('+ Adicionar cenário');
    expect(comp.quotaUnlimited()).toBeTrue();
    expect(comp.canGenerate()).toBeFalse(); // exige descrição preenchida

    serviceSpy.generate.and.returnValue(
      of({
        imageBase64: 'AAAA',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        caption: 'ER143B azul personalizada para sua marca. Peça orçamento com DVR Brindes.',
        captionGenerated: true,
        captionWarning: null,
        scenarioId: 0,
        scenarioName: 'Post personalizado',
        referenceImageUrl: 'https://cdn.test/er143b-azul.jpg',
        quota: { ...sampleContext.quota, usedToday: 1 },
      })
    );

    comp.selectedPhotoUrl.set('https://cdn.test/er143b-azul.jpg');
    comp.postDescription.set('ER143B azul sobre mesa clara, com chaves e contrato ao lado.');
    expect(comp.canGenerate()).toBeTrue();
    comp.generate();

    expect(serviceSpy.generate).toHaveBeenCalledWith(10, {
      referenceImageUrl: 'https://cdn.test/er143b-azul.jpg',
      postDescription: 'ER143B azul sobre mesa clara, com chaves e contrato ao lado.',
      postDetails: 'ER143B azul sobre mesa clara, com chaves e contrato ao lado.',
    });
    expect(comp.preview()?.imageBase64).toBe('AAAA');
    expect(comp.captionDraft()).toBe('ER143B azul personalizada para sua marca. Peça orçamento com DVR Brindes.');
    expect(serviceSpy.savePost).not.toHaveBeenCalled();
  });

  it('preserves edited caption on regenerateImage and keeps previous image when regeneration fails', () => {
    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    comp.postDescription.set('Mesa clara de madeira com luz natural.');
    serviceSpy.generate.and.returnValue(
      of({
        imageBase64: 'IMG_1',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        caption: 'Legenda original',
        captionGenerated: true,
        captionWarning: null,
        scenarioId: 0,
        scenarioName: 'Post personalizado',
        referenceImageUrl: 'https://cdn.test/er143b-main.jpg',
        quota: { ...sampleContext.quota, usedToday: 1 },
      })
    );
    comp.generate();
    comp.captionDraft.set('Legenda editada manualmente');

    // Falha na regeneração mantém imagem anterior e legenda editada
    serviceSpy.regenerateImage.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 502, error: { messages: ['Erro temporário'] } }))
    );
    comp.regenerateImage();
    expect(comp.preview()?.imageBase64).toBe('IMG_1');
    expect(comp.captionDraft()).toBe('Legenda editada manualmente');
    expect(comp.generationError()).toBe('Erro temporário');

    // Sucesso na regeneração troca somente a imagem e preserva legenda editada
    serviceSpy.regenerateImage.and.returnValue(
      of({
        imageBase64: 'IMG_2',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        quota: { ...sampleContext.quota, usedToday: 2 },
      })
    );
    comp.regenerateImage();
    expect(comp.preview()?.imageBase64).toBe('IMG_2');
    expect(comp.captionDraft()).toBe('Legenda editada manualmente');
  });

  it('shows exact Gemini fallback warning and allows explicit savePost', () => {
    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    comp.postDescription.set('Mesa clara minimalista.');
    serviceSpy.generate.and.returnValue(
      of({
        imageBase64: 'IMG_OK',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        caption: '',
        captionGenerated: false,
        captionWarning: 'Não conseguimos gerar a legenda. Você pode escrevê-la aqui.',
        scenarioId: 0,
        scenarioName: 'Post personalizado',
        referenceImageUrl: 'https://cdn.test/er143b-main.jpg',
        quota: { ...sampleContext.quota, usedToday: 1 },
      })
    );

    comp.generate();
    expect(comp.preview()?.captionWarning).toBe('Não conseguimos gerar a legenda. Você pode escrevê-la aqui.');

    const savedPost: ProductInstagramPost = {
      id: 77,
      productId: 10,
      imageUrl: 'https://pub.r2.dev/post.jpg',
      caption: 'Minha legenda manual',
      scenarioName: 'Post personalizado',
      referenceImageUrl: 'https://cdn.test/er143b-main.jpg',
      postDetails: 'Mesa clara minimalista.',
      createdByName: 'Rafael',
      createdAt: '2026-12-06T22:45:00-03:00',
    };
    serviceSpy.savePost.and.returnValue(of(savedPost));
    const emitSpy = spyOn(comp.postSaved, 'emit');

    comp.captionDraft.set('Minha legenda manual');
    comp.savePost();

    expect(serviceSpy.savePost).toHaveBeenCalledTimes(1);
    expect(comp.preview()?.saved).toBeTrue();
    expect(emitSpy).toHaveBeenCalledWith(savedPost);
  });
});
