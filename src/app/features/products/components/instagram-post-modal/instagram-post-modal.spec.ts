import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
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
      { url: 'https://cdn.test/er143b-rosa.jpg', label: 'Rosa', source: 'VARIANT' },
    ],
    scenarios: [
      {
        id: 1,
        name: 'Imobiliária · Entrega de chaves',
        description: 'Corretora presenteia cliente com o brinde na entrega das chaves.',
        isDefault: true,
      },
    ],
    quota: {
      dailyLimit: 3,
      usedToday: 0,
      remainingToday: 3,
      usageDate: '2026-12-06',
      resetsAt: '2026-12-07T00:00:00-03:00',
      paidGenerationEnabled: false,
    },
  };

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<InstagramPostService>('InstagramPostService', [
      'getContext',
      'generate',
      'regenerateImage',
      'savePost',
      'createScenario',
      'updateScenario',
      'deleteScenario',
    ]);
    serviceSpy.getContext.and.returnValue(of(sampleContext));

    await TestBed.configureTestingModule({
      imports: [InstagramPostModal, NoopAnimationsModule],
      providers: [
        { provide: InstagramPostService, useValue: serviceSpy },
        MessageService,
        ConfirmationService,
      ],
    }).compileComponents();
  });

  it('loads context, creates custom scenario selecting it automatically, and generates preview', () => {
    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.context()?.catalogPhotos.length).toBe(2);
    expect(comp.quota()?.remainingToday).toBe(3);

    serviceSpy.createScenario.and.returnValue(
      of({
        id: 99,
        name: 'Clínica · Kit Paciente',
        description: 'Recepcionista entrega o brinde ao paciente.',
        isDefault: false,
      })
    );

    comp.openNewScenarioForm();
    comp.scenarioNameDraft.set('Clínica · Kit Paciente');
    comp.scenarioDescriptionDraft.set('Recepcionista entrega o brinde ao paciente.');
    comp.saveScenario();

    expect(comp.selectedScenarioId()).toBe(99);
    expect(comp.scenarios().some(s => s.id === 99)).toBeTrue();

    serviceSpy.generate.and.returnValue(
      of({
        imageBase64: 'AAAA',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        caption: 'Peça seu orçamento com DVR Brindes.',
        captionGenerated: true,
        captionWarning: null,
        scenarioId: 99,
        scenarioName: 'Clínica · Kit Paciente',
        referenceImageUrl: 'https://cdn.test/er143b-rosa.jpg',
        quota: { ...sampleContext.quota, usedToday: 1, remainingToday: 2 },
      })
    );

    comp.selectedPhotoUrl.set('https://cdn.test/er143b-rosa.jpg');
    comp.postDetails.set('Luz natural suave');
    comp.generate();

    expect(comp.preview()?.imageBase64).toBe('AAAA');
    expect(comp.captionDraft()).toBe('Peça seu orçamento com DVR Brindes.');
    expect(comp.quota()?.remainingToday).toBe(2);
    expect(serviceSpy.savePost).not.toHaveBeenCalled();
  });

  it('preserves edited caption on regenerateImage and keeps previous image when regeneration fails', () => {
    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    serviceSpy.generate.and.returnValue(
      of({
        imageBase64: 'IMG_1',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        caption: 'Legenda original',
        captionGenerated: true,
        captionWarning: null,
        scenarioId: 1,
        scenarioName: 'Imobiliária · Entrega de chaves',
        referenceImageUrl: 'https://cdn.test/er143b-main.jpg',
        quota: { ...sampleContext.quota, usedToday: 1, remainingToday: 2 },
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
        quota: { ...sampleContext.quota, usedToday: 2, remainingToday: 1 },
      })
    );
    comp.regenerateImage();
    expect(comp.preview()?.imageBase64).toBe('IMG_2');
    expect(comp.captionDraft()).toBe('Legenda editada manualmente');
    expect(comp.quota()?.remainingToday).toBe(1);
  });

  it('shows exact Gemini fallback warning and allows explicit savePost', () => {
    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    serviceSpy.generate.and.returnValue(
      of({
        imageBase64: 'IMG_OK',
        imageContentType: 'image/jpeg',
        width: 1024,
        height: 1280,
        caption: '',
        captionGenerated: false,
        captionWarning: 'Não conseguimos gerar a legenda. Você pode escrevê-la aqui.',
        scenarioId: 1,
        scenarioName: 'Imobiliária · Entrega de chaves',
        referenceImageUrl: 'https://cdn.test/er143b-main.jpg',
        quota: { ...sampleContext.quota, usedToday: 1, remainingToday: 2 },
      })
    );

    comp.generate();
    expect(comp.preview()?.captionWarning).toBe('Não conseguimos gerar a legenda. Você pode escrevê-la aqui.');

    const savedPost: ProductInstagramPost = {
      id: 77,
      productId: 10,
      imageUrl: 'https://pub.r2.dev/post.jpg',
      caption: 'Minha legenda manual',
      scenarioName: 'Imobiliária · Entrega de chaves',
      referenceImageUrl: 'https://cdn.test/er143b-main.jpg',
      postDetails: null,
      createdByName: 'Rafael',
      createdAt: '2026-12-06T17:30:00-03:00',
    };
    serviceSpy.savePost.and.returnValue(of(savedPost));
    const emitSpy = spyOn(comp.postSaved, 'emit');

    comp.captionDraft.set('Minha legenda manual');
    comp.savePost();

    expect(serviceSpy.savePost).toHaveBeenCalledTimes(1);
    expect(comp.preview()?.saved).toBeTrue();
    expect(emitSpy).toHaveBeenCalledWith(savedPost);
  });

  it('does not render scenario description paragraph below selector when switching between default and custom scenarios', () => {
    serviceSpy.getContext.and.returnValue(
      of({
        ...sampleContext,
        scenarios: [
          ...sampleContext.scenarios,
          {
            id: 2,
            name: 'Clínica · Kit Paciente',
            description: 'Descrição exclusiva do cenário personalizado da clínica.',
            isDefault: false,
          },
        ],
      })
    );

    const fixture = TestBed.createComponent(InstagramPostModal);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const getText = () => (fixture.nativeElement.textContent as string) || '';

    // Cenário padrão selecionado inicialmente: descrição não aparece abaixo do seletor
    expect(comp.selectedScenarioId()).toBe(1);
    expect(fixture.nativeElement.querySelector('.scenario-preview-desc')).toBeNull();
    expect(getText()).not.toContain('Corretora presenteia cliente com o brinde na entrega das chaves.');

    // Alterna para cenário personalizado: descrição também não aparece abaixo do seletor
    comp.selectedScenarioId.set(2);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.scenario-preview-desc')).toBeNull();
    expect(getText()).not.toContain('Descrição exclusiva do cenário personalizado da clínica.');

    // Ao abrir edição do cenário personalizado, a descrição continua disponível no formulário
    comp.openEditScenarioForm();
    fixture.detectChanges();
    expect(comp.scenarioDescriptionDraft()).toBe('Descrição exclusiva do cenário personalizado da clínica.');
  });
});
