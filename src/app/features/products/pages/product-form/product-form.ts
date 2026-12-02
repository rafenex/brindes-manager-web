import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { FilterService } from 'primeng/api';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { CreateProductRequest, ProductService } from '../../services/product.service';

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
  @Input() draft: Partial<CreateProductRequest> | null = null;
  @Input() draftCategories: readonly string[] = [];
  @Output() readonly draftConfirmed = new EventEmitter<CreateProductRequest>();
  @Output() readonly draftCancelled = new EventEmitter<void>();
  productId: number | null = null;

  categoryOptions: {
    label: string;
    value: number | string;
    disabled: boolean;
  }[] = [];

  loading = false;
  productLoaded = false;
  integrated = false;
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
  }

  ngOnInit(): void {
    if (this.draft) {
      this.form.controls.reference.addValidators([Validators.pattern(/\S/), Validators.maxLength(50)]);
      this.form.controls.name.addValidators([Validators.pattern(/\S/), Validators.maxLength(150)]);
      this.form.controls.description.addValidators(Validators.maxLength(500));
      this.form.patchValue({ ...this.draft,
        categoryId: this.draft.categoryId ?? this.draft.newCategoryName ?? null });
    } else {
      const id = this.route.snapshot.paramMap.get('id');
      this.productId = id ? Number(id) : null;
    }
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
    return this.categories.find((category) =>
      this.normalizeCategoryName(category.name).toLowerCase() === name);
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
    this.categoryOptions = this.categories.map((category) => {
      return {
        label: category.active ? category.name : `${category.name} (Inativa)`,
        value: category.id,
        disabled: !category.active,
      };
    });
    const selected = this.form.controls.categoryId.value;
    if (typeof selected === 'string') {
      this.categoryOptions.push({ label: `${selected} (nova categoria)`, value: selected, disabled: false });
    }
    for (const name of this.draftCategories) {
      if (name !== selected && !this.categories.some(category =>
        this.normalizeCategoryName(category.name).toLowerCase() === name.toLowerCase())) {
        this.categoryOptions.push({ label: `${name} (nova categoria)`, value: name, disabled: false });
      }
    }
  }

  loadProduct(): void {
    if (!this.productId) {
      return;
    }

    this.loading = true;

    this.productService.findById(this.productId).subscribe({
      next: (product) => {
        this.integrated = product.source === 'XBZ';
        if (this.integrated) {
          this.form.controls.reference.disable();
          this.form.controls.name.disable();
          this.form.controls.description.disable();
          this.form.controls.basePrice.disable();
          this.form.controls.categoryId.clearValidators();
        }
        this.form.patchValue({
          reference: product.reference,
          name: product.name,
          description: product.description ?? '',
          basePrice: product.basePrice,
          categoryId: product.categoryId,
        });
        this.productLoaded = true;

        this.loading = false;
      },
      error: () => {
        this.saveError = 'Não foi possível carregar o produto.';
        this.loading = false;
      },
    });
  }

  save(): void {
    if (this.form.invalid || this.loading || (this.productId && !this.productLoaded)) {
      return;
    }

    const value = this.form.getRawValue();
    if (this.productId && this.integrated) {
      this.saveIntegratedCategory(this.productId,
        typeof value.categoryId === 'number' ? value.categoryId : null);
      return;
    }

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

    const creation: CreateProductRequest = typeof category === 'number'
      ? { ...request, categoryId: category } : { ...request, newCategoryName: category };
    if (this.draft) {
      this.draftConfirmed.emit(creation);
      return;
    }

    this.loading = true;
    this.saveError = '';
    const saveProduct = this.productId && typeof category === 'number'
      ? this.productService.update(this.productId, { ...request, categoryId: category })
      : this.productService.create(creation);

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
        const categoryConflict = !Array.isArray(messages) || !messages.length ||
          messages.some(message => typeof message === 'string' && message.startsWith('Já existe uma categoria'));
        if (error.status === 409 && typeof category === 'string' && categoryConflict) {
          this.saveError = 'Já existe uma categoria com esse nome. Selecione uma categoria ativa ou informe outro nome.';
          this.form.controls.categoryId.reset();
          this.categoryFilter = '';
          this.updateCategoryOptions();
          this.loadCategories();
        }
      },
    });
  }

  private saveIntegratedCategory(id: number, categoryId: number | null): void {
    this.loading = true;
    this.saveError = '';
    this.productService.updateCategory(id, categoryId).subscribe({
      next: () => this.router.navigate(['/products']),
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.saveError = error.error?.messages?.[0] ?? 'Não foi possível salvar a categoria do produto.';
      },
    });
  }

  cancel(): void {
    if (this.draft) {
      this.draftCancelled.emit();
      return;
    }
    this.router.navigate(['/products']);
  }
}
