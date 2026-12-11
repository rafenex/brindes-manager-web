import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { FilterService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { CategoryService } from '../../../categories/services/category.service';
import { ProductService } from '../../services/product.service';
import { SupplierService } from '../../../suppliers/services/supplier.service';
import { ImageService } from '../../../../shared/services/image.service';
import { ProductForm } from './product-form';
import { ProductImages } from './product-images';

describe('ProductForm category selection', () => {
  let form: ProductForm;
  let products: jasmine.SpyObj<ProductService>;
  let categories: jasmine.SpyObj<CategoryService>;

  beforeEach(() => {
    products = jasmine.createSpyObj<ProductService>('ProductService', ['saveEditor', 'editor']);
    categories = jasmine.createSpyObj<CategoryService>('CategoryService', ['findAllDropdown']);
    categories.findAllDropdown.and.returnValue(of([
      { id: 1, name: 'Canecas', active: true },
      { id: 2, name: 'Camisetas', active: false },
    ]));
    TestBed.configureTestingModule({ providers: [{ provide: SupplierService, useValue: {} }] });
    form = TestBed.runInInjectionContext(() => new ProductForm(new FormBuilder(), products, categories,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute, new FilterService()));
    form.loadCategories();
    form.form.patchValue({ reference: 'P1', name: 'Produto', basePrice: 10, supplierId: 1 });
  });

  it('preserves selection by ID and suppresses creation for exact names', () => {
    for (const name of [' canecas ', ' CAMISETAS ']) {
      form.categoryFilter = name;
      expect(form.canCreateCategory).toBeFalse();
    }
    products.saveEditor.and.returnValue(of());
    form.form.controls.categoryId.setValue(1);
    form.save();
    expect(products.saveEditor).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      reference: 'P1', name: 'Produto', salePrice: 10, description: '', categoryId: 1,
    }), null);
  });

  it('saves an explicitly confirmed name and refreshes options on conflict', () => {
    form.categoryFilter = ' Caneca personalizada ';
    form.save();
    expect(products.saveEditor).not.toHaveBeenCalled();
    expect(form.confirmCategory()).toBeTrue();
    expect(products.saveEditor).not.toHaveBeenCalled();
    products.saveEditor.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    form.save();
    expect(products.saveEditor).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      reference: 'P1', name: 'Produto', salePrice: 10, description: '',
      newCategoryName: 'Caneca personalizada',
    }), null);
    expect(categories.findAllDropdown).toHaveBeenCalledTimes(2);
    expect(form.form.value).toEqual(jasmine.objectContaining({ reference: 'P1', categoryId: null }));
    expect(form.saveError).toContain('Já existe uma categoria');
  });

  it('edits an integrated product with galleries, variants and one sale price', () => {
    products.editor.and.returnValue(of({
      id: 7, reference: 'XBZ-7', name: 'Caneca', description: null,
      salePrice: null, sourcePrice: 20, supplierId: 1, categoryId: 1, source: 'XBZ', imageUrls: [], simpleVariant: null, revision: 'one',
      variants: [{ id: 3, reference: 'AZUL', color: 'Azul', size: null, stock: 5, imageUrls: [], integrated: true }],
    }));
    products.saveEditor.and.returnValue(of());
    form.productId = 7;
    form.loadProduct();

    expect(form.form.controls.reference.enabled).toBeTrue();
    expect(form.form.controls.sourcePrice.disabled).toBeTrue();
    form.form.patchValue({ categoryId: null, basePrice: 25 });
    expect(form.markupPercent).toBe(25);
    form.imageUrls = ['https://example.test/a.png'];
    form.variants[0].size = 'M';
    form.addVariant();
    form.variantDraft!.reference = 'LOCAL';
    form.variantDraft!.stock = 7;
    form.saveVariantDraft();
    form.save();

    expect(products.saveEditor).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      salePrice: 25, categoryId: null, imageUrls: ['https://example.test/a.png'],
      variants: [jasmine.objectContaining({ id: 3, size: 'M' }),
        jasmine.objectContaining({ reference: 'LOCAL', stock: 7 })],
    }), 7);
    expect(products.saveEditor.calls.mostRecent().args[0].sourcePrice).toBeUndefined();
  });

  it('shows a margin for an optional manual cost and clears it when the cost is removed', () => {
    form.form.patchValue({ sourcePrice: 8, basePrice: 10 });
    expect(form.form.controls.sourcePrice.enabled).toBeTrue();
    expect(form.markupPercent).toBe(25);
    form.applyMarkup(150);
    expect(form.form.controls.basePrice.value).toBe(20);
    form.form.controls.sourcePrice.setValue(null);
    expect(form.markupPercent).toBeNull();
    form.form.patchValue({ sourcePrice: 8, basePrice: 0 });
    expect(form.markupPercent).toBe(-100);
  });
  it('keeps a new category selected when the product reference conflicts', () => {
    form.categoryFilter = 'Caneca personalizada';
    expect(form.confirmCategory()).toBeTrue();
    const message = 'Já existe um produto com a referência P1';
    products.saveEditor.and.returnValue(throwError(() =>
      new HttpErrorResponse({ status: 409, error: { messages: [message] } })));

    form.save();

    expect(form.saveError).toBe(message);
    expect(form.form.controls.categoryId.value).toBe('Caneca personalizada');
    expect(categories.findAllDropdown).toHaveBeenCalledTimes(1);
  });
});

describe('ProductImages', () => {
  it('previews web URLs and preserves the main image order through edits and removals', () => {
    const imageService = jasmine.createSpyObj<ImageService>('ImageService', ['upload']);
    TestBed.configureTestingModule({
      imports: [ProductImages],
      providers: [
        provideNoopAnimations(),
        { provide: ImageService, useValue: imageService },
      ],
    });
    const fixture = TestBed.createComponent(ProductImages);
    fixture.componentRef.setInput('prefix', 'test-gallery');
    fixture.componentRef.setInput('label', 'Imagens');
    fixture.componentRef.setInput('urls', ['https://example.test/first.png', 'https://example.test/second.png']);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('img').length).toBe(2);
    const gallery = fixture.componentInstance;
    gallery.makeMain(1);
    gallery.change(1, 'https://example.test/edited.png');
    gallery.remove(0);
    expect(gallery.urls()).toEqual(['https://example.test/edited.png']);
  });
});

describe('ProductForm template', () => {
  let products: jasmine.SpyObj<ProductService>;

  beforeEach(async () => {
    products = jasmine.createSpyObj<ProductService>('ProductService', ['editor']);
    products.editor.and.returnValue(of());
    await TestBed.configureTestingModule({
      imports: [ProductForm],
      providers: [
        provideNoopAnimations(),
        { provide: CategoryService, useValue: { findAllDropdown: () => of([
          { id: 1, name: 'Canecas', active: true },
        ]) } },
        { provide: ProductService, useValue: products },
        { provide: ImageService, useValue: { upload: () => of() } },
        { provide: SupplierService, useValue: { findAll: () => of([]) } },
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '4' }) } } },
      ],
    }).compileComponents();
  });

  it('preserves the new product fields and ignores the order route ID', () => {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.componentRef.setInput('draft', {
      reference: 'P1', name: 'Produto', basePrice: 10, supplierId: 1, categoryId: 1,
    });
    fixture.detectChanges();
    expect(products.editor).not.toHaveBeenCalled();
    const root: HTMLElement = fixture.nativeElement;
    expect(Array.from(root.querySelectorAll('label'), label => label.htmlFor))
      .toEqual(['reference', 'name', 'basePrice', 'product-supplier', 'categoryId']);
    const padding = getComputedStyle(root.querySelector('.form-card')!);
    expect(parseFloat(padding.paddingLeft)).toBeGreaterThan(0);
    expect(parseFloat(padding.paddingRight)).toBeGreaterThan(0);
    expect(parseFloat(padding.paddingTop)).toBeGreaterThan(0);
    expect(parseFloat(padding.paddingBottom)).toBeGreaterThan(0);

    const confirmed = jasmine.createSpy('confirmed');
    fixture.componentInstance.draftConfirmed.subscribe(confirmed);
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(confirmed).toHaveBeenCalledWith(jasmine.objectContaining({
      reference: 'P1', name: 'Produto', categoryId: 1,
    }));
  });

  it('opens a compact table and edits only the selected variation', async () => {
    products.editor.and.returnValue(of({
      id: 4, source: 'XBZ', reference: 'CAN', name: 'Caneca', description: null,
      salePrice: 10, sourcePrice: 8, supplierId: 1, categoryId: 1, imageUrls: [],
      simpleVariant: null, revision: 'one',
      variants: [
        { reference: 'AZUL', color: 'Azul', size: 'M', stock: 5, imageUrls: [], integrated: true },
        { reference: 'VERDE', color: 'Verde', size: 'P', stock: 2, imageUrls: [] },
      ],
    }));
    const fixture = TestBed.createComponent(ProductForm);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('input#basePrice')).not.toBeNull();
    expect(root.querySelector('[id^="variant-reference-"]')).toBeNull();
    [...root.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Editar variações')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelectorAll('tbody tr').length).toBe(2);
    expect(dialog.querySelector('tbody')?.textContent).toContain('AZUL');
    dialog.querySelector<HTMLButtonElement>('button[aria-label="Editar variação 1"]')!.click();
    fixture.detectChanges();
    expect(dialog.querySelector<HTMLInputElement>('#variant-stock-draft')?.disabled).toBeTrue();
    expect(dialog.querySelector('#variant-reference-1')).toBeNull();
  });

  it('adds, cancels, edits, removes, and persists manual variations without image, size, or stock', async () => {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.variationsOpen = true;
    component.addVariant();
    expect(component.isNewVariant).toBeTrue();
    component.variantDraft!.reference = 'DESCARTADA';
    component.cancelVariantEdit();
    expect(component.variants.length).toBe(0);

    component.addVariant();
    component.variantDraft!.reference = 'CAN-VERM';
    component.variantDraft!.color = 'Vermelho';
    component.saveVariantDraft();
    expect(component.variants.length).toBe(1);
    expect(component.variants[0]).toEqual(jasmine.objectContaining({
      reference: 'CAN-VERM',
      color: 'Vermelho',
      size: '',
      stock: null,
      imageUrls: [],
    }));

    component.editVariant(0);
    expect(component.isNewVariant).toBeFalse();
    component.variantDraft!.color = 'Vermelho Rubi';
    component.saveVariantDraft();
    expect(component.variants[0].color).toBe('Vermelho Rubi');

    component.closeVariations();
    expect(component.variants).toEqual([
      jasmine.objectContaining({ reference: 'CAN-VERM', color: 'Vermelho Rubi', size: '', stock: null, imageUrls: [] }),
    ]);

    component.removeVariant(0);
    expect(component.variants.length).toBe(0);
  });

  it('loads by route ID and shows description in the full product form', () => {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.detectChanges();
    expect(products.editor).toHaveBeenCalledOnceWith(4);
    expect(fixture.nativeElement.querySelector('textarea#description')).not.toBeNull();
  });
});

describe('ProductForm SEO optimization', () => {
  let form: ProductForm;
  let products: jasmine.SpyObj<ProductService>;
  let categories: jasmine.SpyObj<CategoryService>;

  beforeEach(() => {
    products = jasmine.createSpyObj<ProductService>('ProductService', ['saveEditor', 'editor', 'suggestSeo']);
    categories = jasmine.createSpyObj<CategoryService>('CategoryService', ['findAllDropdown']);
    categories.findAllDropdown.and.returnValue(of([{ id: 1, name: 'Canecas', active: true }]));
    TestBed.configureTestingModule({ providers: [{ provide: SupplierService, useValue: {} }] });
    form = TestBed.runInInjectionContext(() => new ProductForm(new FormBuilder(), products, categories,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute, new FilterService()));
    form.loadCategories();
  });

  it('generates SEO suggestions and preserves locked slug for published products', () => {
    products.editor.and.returnValue(of({
      id: 12, reference: 'CN-450', name: 'Caneca Térmica 450ml', description: 'Parede dupla',
      salePrice: 59.9, sourcePrice: 30, supplierId: 1, categoryId: 1, source: 'MANUAL',
      imageUrls: [], simpleVariant: null, revision: 'rev-1', variants: [],
      seoTitle: 'Caneca Térmica 450ml Personalizada - CN-450',
      seoDescription: 'Caneca térmica para brindes corporativos.',
      seoSlug: 'caneca-termica-450ml-cn-450',
      seoTitleCustom: false, seoDescriptionCustom: false, seoSlugCustom: false,
      seoSlugLocked: true,
    }));
    products.suggestSeo.and.returnValue(of({
      seoTitle: 'Caneca Térmica 450ml Personalizada - CN-450',
      seoDescription: 'Caneca Térmica 450ml personalizada, ideal para brindes corporativos. Solicite seu orçamento!',
      seoSlug: 'nova-url-sugerida-cn-450',
    }));

    form.productId = 12;
    form.loadProduct();

    expect(form.seoSlugLocked).toBeTrue();
    expect(form.form.controls.seoSlug.disabled).toBeTrue();

    form.generateSeo();

    expect(form.form.controls.seoDescription.value).toContain('Solicite seu orçamento');
    // Locked published slug must NOT be overwritten by auto-generation
    expect(form.form.controls.seoSlug.value).toBe('caneca-termica-450ml-cn-450');
    expect(form.seoPreviewTitle).toContain('CN-450');
    expect(form.seoPreviewSlug).toBe('caneca-termica-450ml-cn-450');
  });

  it('flags meta description above 160 chars as recommended warning while allowing up to 320', () => {
    form.form.controls.seoDescription.setValue('A'.repeat(180));
    expect(form.seoDescriptionOverRecommended).toBeTrue();
    expect(form.form.controls.seoDescription.valid).toBeTrue();

    form.form.controls.seoTitle.setValue('A'.repeat(71));
    expect(form.form.controls.seoTitle.invalid).toBeTrue();
  });

  it('auto-fills SEO fields and live preview immediately on open without clicking generate', () => {
    products.editor.and.returnValue(of({
      id: 20, reference: 'SQUEEZE-10', name: 'Squeeze Alumínio 600ml', description: 'Squeeze leve',
      salePrice: 35, sourcePrice: 18, supplierId: 1, categoryId: 1, source: 'XBZ',
      imageUrls: [], simpleVariant: null, revision: 'rev-2', variants: [],
      seoTitle: 'Squeeze Alumínio 600ml Personalizado - SQUEEZE-10',
      seoDescription: 'Squeeze Alumínio 600ml personalizado, ideal para brindes corporativos. Solicite seu orçamento!',
      seoSlug: 'squeeze-aluminio-600ml-squeeze-10',
      seoTitleCustom: false, seoDescriptionCustom: false, seoSlugCustom: false,
      seoSlugLocked: false,
    }));

    form.productId = 20;
    form.loadProduct();

    expect(products.suggestSeo).not.toHaveBeenCalled();
    expect(form.form.controls.seoTitle.value).toBe('Squeeze Alumínio 600ml Personalizado - SQUEEZE-10');
    expect(form.form.controls.seoSlug.value).toBe('squeeze-aluminio-600ml-squeeze-10');
    expect(form.seoPreviewTitle).toBe('Squeeze Alumínio 600ml Personalizado - SQUEEZE-10');
    expect(form.seoTitleCustom).toBeFalse();
    expect(form.seoSlugLocked).toBeFalse();
  });
});
