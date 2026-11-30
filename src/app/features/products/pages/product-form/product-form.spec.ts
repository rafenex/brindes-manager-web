import { HttpErrorResponse } from '@angular/common/http';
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
    products = jasmine.createSpyObj<ProductService>('ProductService', ['create']);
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
});
