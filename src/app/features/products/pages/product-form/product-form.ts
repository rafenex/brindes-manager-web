import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { FilterService } from 'primeng/api';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { ProductService } from '../../services/product.service';

import {
  CategoryDropdown,
  CategoryService,
} from '../../../categories/services/category.service';

@Component({
  selector: 'app-product-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    TextareaModule,
  ],
  templateUrl: './product-form.html',
  styleUrl: './product-form.scss',
  providers: [FilterService],
})
export class ProductForm implements OnInit {
  productId: number | null = null;

  categoryOptions: {
    label: string;
    value: number | string;
    disabled: boolean;
  }[] = [];

  loading = false;
  loadingCategories = false;
  categoriesReady = false;
  categoryFilter = '';
  saveError = '';
  categoriesError = '';
  private categories: CategoryDropdown[] = [];

  form;

  constructor(
    private readonly fb: FormBuilder,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    filterService: FilterService,
  ) {
    const contains = filterService.filters['contains'];
    filterService.register('contains', (value: string | null, filter: string | null, locale?: string) =>
      contains(value, this.normalizeCategoryName(filter ?? ''), locale));
    this.form = this.fb.group({
      reference: ['', Validators.required],
      name: ['', Validators.required],
      description: [''],
      basePrice: [
        null as number | null,
        [Validators.required, Validators.min(0)],
      ],
      categoryId: [null as number | string | null, Validators.required],
    });

    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.productId = Number(id);
    }
  }

  ngOnInit(): void {
    this.loadCategories();

    if (this.productId) {
      this.loadProduct();
    }
  }

  loadCategories(): void {
    this.loadingCategories = true;
    this.categoriesReady = false;
    this.categoriesError = '';

    this.categoryService.findAllDropdown().subscribe({
      next: (categories) => {
        this.categories = categories;
        this.updateCategoryOptions();
        this.categoriesReady = true;
        this.loadingCategories = false;
      },
      error: () => {
        this.categoriesError = 'Não foi possível carregar as categorias.';
        this.loadingCategories = false;
      },
    });
  }

  get categoryName(): string {
    return this.normalizeCategoryName(this.categoryFilter);
  }

  get matchingCategory(): CategoryDropdown | undefined {
    const name = this.categoryName.toLowerCase();
    return this.categories.find((category) => this.normalizeCategoryName(category.name).toLowerCase() === name);
  }

  private normalizeCategoryName(name: string): string {
    return name.replace(/^ +| +$/g, '');
  }

  get canCreateCategory(): boolean {
    return !this.productId && !this.loading && this.categoriesReady &&
      !!this.categoryName.trim() && this.categoryName.length <= 100 && !this.matchingCategory;
  }

  confirmCategory(): boolean {
    if (!this.canCreateCategory) {
      return false;
    }

    this.form.controls.categoryId.setValue(this.categoryName);
    this.updateCategoryOptions();
    this.saveError = '';
    return true;
  }

  updateCategoryOptions(): void {
    this.categoryOptions = this.categories.map((category) => ({
      label: category.active ? category.name : `${category.name} (Inativa)`,
      value: category.id,
      disabled: !category.active,
    }));
    const selected = this.form.controls.categoryId.value;
    if (typeof selected === 'string') {
      this.categoryOptions.push({ label: `${selected} (nova categoria)`, value: selected, disabled: false });
    }
  }

  loadProduct(): void {
    if (!this.productId) {
      return;
    }

    this.loading = true;

    this.productService.findById(this.productId).subscribe({
      next: (product) => {
        this.form.patchValue({
          reference: product.reference,
          name: product.name,
          description: product.description ?? '',
          basePrice: product.basePrice,
          categoryId: product.categoryId,
        });

        this.loading = false;
      },
      error: (error) => {
        console.error('Erro ao buscar produto:', error);
        this.loading = false;
      },
    });
  }

  save(): void {
    if (this.form.invalid || this.loading) {
      return;
    }

    const value = this.form.getRawValue();

    if (value.basePrice === null || value.categoryId === null) {
      return;
    }

    const request = {
      reference: value.reference ?? '',
      name: value.name ?? '',
      description: value.description ?? '',
      basePrice: value.basePrice,
    };

    const category = value.categoryId;
    if (this.productId && typeof category !== 'number') {
      return;
    }

    this.loading = true;
    this.saveError = '';
    const saveProduct = this.productId && typeof category === 'number'
      ? this.productService.update(this.productId, { ...request, categoryId: category })
      : this.productService.create(typeof category === 'number'
        ? { ...request, categoryId: category }
        : { ...request, newCategoryName: category });

    saveProduct.subscribe({
      next: () => {
        this.router.navigate(['/products']);
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        const messages = error.error?.messages;
        this.saveError = Array.isArray(messages) && messages.length
          ? messages.join(' ')
          : 'Não foi possível salvar o produto.';
        if (error.status === 409 && typeof category === 'string') {
          this.saveError = 'Já existe uma categoria com esse nome. Selecione uma categoria ativa ou informe outro nome.';
          this.form.controls.categoryId.reset();
          this.categoryFilter = '';
          this.updateCategoryOptions();
          this.loadCategories();
        }
      },
    });
  }

  cancel(): void {
    this.router.navigate(['/products']);
  }
}
