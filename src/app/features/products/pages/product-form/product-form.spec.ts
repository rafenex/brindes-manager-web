import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { FilterService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { CategoryService } from '../../../categories/services/category.service';
import { ProductService } from '../../services/product.service';
import { ProductForm } from './product-form';

describe('ProductForm category selection', () => {
  let form: ProductForm;
  let products: jasmine.SpyObj<ProductService>;
  let categories: jasmine.SpyObj<CategoryService>;

  beforeEach(() => {
    products = jasmine.createSpyObj<ProductService>('ProductService', ['create', 'findById', 'update', 'updateCategory']);
    categories = jasmine.createSpyObj<CategoryService>('CategoryService', ['findAllDropdown']);
    categories.findAllDropdown.and.returnValue(of([
      { id: 1, name: 'Canecas', active: true },
      { id: 2, name: 'Camisetas', active: false },
    ]));
    form = new ProductForm(new FormBuilder(), products, categories,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute, new FilterService());
    form.loadCategories();
    form.form.patchValue({ reference: 'P1', name: 'Produto', basePrice: 10 });
  });

  it('preserves selection by ID and suppresses creation for exact names', () => {
    for (const name of [' canecas ', ' CAMISETAS ']) {
      form.categoryFilter = name;
      expect(form.canCreateCategory).toBeFalse();
    }
    products.create.and.returnValue(of());
    form.form.controls.categoryId.setValue(1);
    form.save();
    expect(products.create).toHaveBeenCalledOnceWith({
      reference: 'P1', name: 'Produto', basePrice: 10, description: '', categoryId: 1,
    });
  });

  it('saves an explicitly confirmed name and refreshes options on conflict', () => {
    form.categoryFilter = ' Caneca personalizada ';
    form.save();
    expect(products.create).not.toHaveBeenCalled();
    expect(form.confirmCategory()).toBeTrue();
    expect(products.create).not.toHaveBeenCalled();
    products.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    form.save();
    expect(products.create).toHaveBeenCalledOnceWith({
      reference: 'P1', name: 'Produto', basePrice: 10, description: '',
      newCategoryName: 'Caneca personalizada',
    });
    expect(categories.findAllDropdown).toHaveBeenCalledTimes(2);
    expect(form.form.value).toEqual(jasmine.objectContaining({ reference: 'P1', categoryId: null }));
    expect(form.saveError).toContain('Já existe uma categoria');
  });

  it('loads integrated data as read-only and submits only the category, including a removal', () => {
    products.findById.and.returnValue(of({
      id: 7, reference: 'XBZ-7', name: 'Caneca', description: 'Descrição do fornecedor',
      basePrice: null, active: true, categoryId: 1, categoryName: 'Canecas',
      source: 'XBZ', createdAt: '', updatedAt: '',
    }));
    products.updateCategory.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    form.productId = 7;
    form.loadProduct();

    expect(form.form.controls.reference.disabled).toBeTrue();
    expect(form.form.controls.name.disabled).toBeTrue();
    expect(form.form.controls.description.disabled).toBeTrue();
    expect(form.form.controls.basePrice.disabled).toBeTrue();
    expect(form.form.controls.categoryId.enabled).toBeTrue();

    form.save();
    expect(products.updateCategory).toHaveBeenCalledWith(7, 1);
    form.form.controls.categoryId.setValue(null);
    form.save();
    expect(products.updateCategory).toHaveBeenCalledWith(7, null);
    expect(products.update).not.toHaveBeenCalled();
    expect(products.create).not.toHaveBeenCalled();
  });

  it('keeps a new category selected when the product reference conflicts', () => {
    form.categoryFilter = 'Caneca personalizada';
    expect(form.confirmCategory()).toBeTrue();
    const message = 'Já existe um produto com a referência P1';
    products.create.and.returnValue(throwError(() =>
      new HttpErrorResponse({ status: 409, error: { messages: [message] } })));

    form.save();

    expect(form.saveError).toBe(message);
    expect(form.form.controls.categoryId.value).toBe('Caneca personalizada');
    expect(categories.findAllDropdown).toHaveBeenCalledTimes(1);
  });
});

describe('ProductForm template', () => {
  let products: jasmine.SpyObj<ProductService>;

  beforeEach(async () => {
    products = jasmine.createSpyObj<ProductService>('ProductService', ['findById']);
    products.findById.and.returnValue(of());
    await TestBed.configureTestingModule({
      imports: [ProductForm],
      providers: [
        provideNoopAnimations(),
        { provide: CategoryService, useValue: { findAllDropdown: () => of([
          { id: 1, name: 'Canecas', active: true },
        ]) } },
        { provide: ProductService, useValue: products },
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '4' }) } } },
      ],
    }).compileComponents();
  });

  it('preserves the new product fields and ignores the order route ID', () => {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.componentRef.setInput('draft', {
      reference: 'P1', name: 'Produto', basePrice: 10, categoryId: 1,
    });
    fixture.detectChanges();
    expect(products.findById).not.toHaveBeenCalled();
    const root: HTMLElement = fixture.nativeElement;
    expect(Array.from(root.querySelectorAll('label'), label => label.htmlFor))
      .toEqual(['reference', 'name', 'basePrice', 'categoryId']);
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

  it('loads by route ID and shows description in the full product form', () => {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.detectChanges();
    expect(products.findById).toHaveBeenCalledOnceWith(4);
    expect(fixture.nativeElement.querySelector('textarea#description')).not.toBeNull();
  });
});
