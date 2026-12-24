import { finalize } from 'rxjs';
import { Component, EventEmitter, Input, OnInit, Output, Optional, inject } from '@angular/core';
import { MessageService } from 'primeng/api';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { Supplier, SupplierService } from '../../../suppliers/services/supplier.service';
import { ProductImages } from './product-images';
import { InstagramPostModal } from '../../components/instagram-post-modal/instagram-post-modal';
import { ProductSavedPosts } from '../../components/product-saved-posts/product-saved-posts';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TableModule } from 'primeng/table';
import { FilterService } from 'primeng/api';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { CreateProductRequest, EditorRequest, EditorVariant, ProductService } from '../../services/product.service';

import {
  CategoryDropdown,
  CategoryService,
} from '../../../categories/services/category.service';

@Component({
  selector: 'app-product-form',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    ProductImages,
    InstagramPostModal,
    ProductSavedPosts,
    CurrencyPipe,
    DecimalPipe,
    ButtonModule,
    DialogModule,
    TableModule,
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
  companyId: number | null = null;
  shared = false;
  canEditCore = true;
  editTarget: 'LOCAL' | 'CORE' = 'LOCAL';
  readonly editTargetOptions = [
    { label: 'Personalização local desta empresa', value: 'LOCAL' as const },
    { label: 'Núcleo central compartilhado (reflete nas empresas vinculadas)', value: 'CORE' as const },
  ];

  categoryOptions: {
    label: string;
    value: number | string;
    disabled: boolean;
  }[] = [];

  loading = false;
  saving = false;
  suppliersLoading = false;
  productLoaded = false;
  integrated = false;
  imageUrls: string[] = [];
  simpleVariant: EditorVariant | null = null;
  revision?: string;
  simpleStock: number | null = null;
  variants: EditorVariant[] = [];
  variationsOpen = false;
  editingVariantIndex: number | null = null;
  variantDraft: EditorVariant | null = null;
  isNewVariant = false;
  loadingCategories = false;
  categoriesReady = false;
  categoryFilter = '';
  saveError = '';
  categoriesError = '';
  seoTitleCustom = false;
  seoDescriptionCustom = false;
  seoSlugCustom = false;
  seoSlugLocked = false;
  generatingSeo = false;
  seoError = '';
  instagramPostOpen = false;
  savedPostsRefresh = 0;
  private categories: CategoryDropdown[] = [];

  form;
  private readonly supplierService = inject(SupplierService);
  suppliers: Supplier[] = [];
  supplierLoadFailed = false;

  get activeSuppliers(): Supplier[] {
    return this.suppliers.filter(supplier => supplier.active);
  }

  get supplierName(): string {
    return this.suppliers.find(supplier => supplier.id === this.form.controls.supplierId.value)?.name ?? 'XBZ';
  }

  constructor(
    private readonly fb: FormBuilder,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    filterService: FilterService,
    @Optional() private readonly messages?: MessageService,
  ) {
    const contains = filterService.filters['contains'];
    filterService.register('contains', (value: string | null, filter: string | null, locale?: string) =>
      contains(value, this.normalizeCategoryName(filter ?? ''), locale));
    this.form = this.fb.group({
      reference: ['', Validators.required],
      name: ['', Validators.required],
      description: [''],
      sourcePrice: [null as number | null, Validators.min(0)],
      basePrice: [
        null as number | null,
        [Validators.required, Validators.min(0)],
      ],
      categoryId: [null as number | string | null, Validators.required],
      supplierId: [null as number | null, Validators.required],
      seoTitle: ['', Validators.maxLength(70)],
      seoDescription: ['', Validators.maxLength(320)],
      seoSlug: ['', [Validators.maxLength(200), Validators.pattern(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/)]],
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
      const cid = this.route.snapshot.queryParamMap?.get('companyId');
      this.companyId = cid ? Number(cid) : null;
    }
    this.loadCategories();
    this.suppliersLoading = true;
    const suppliers$ = this.companyId !== null
      ? this.supplierService.findAll(this.companyId)
      : this.supplierService.findAll();
    suppliers$.pipe(finalize(() => this.suppliersLoading = false)).subscribe({
      next: suppliers => this.suppliers = suppliers,
      error: () => this.supplierLoadFailed = true,
    });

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
    return !this.loading && this.categoriesReady &&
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

    const editor$ = this.companyId !== null
      ? this.productService.editor(this.productId, this.companyId)
      : this.productService.editor(this.productId);
    editor$.subscribe({
      next: (product) => {
        this.integrated = product.source !== 'MANUAL';
        this.shared = Boolean(product.shared || product.sharingScope === 'SHARED');
        this.canEditCore = product.canEditCore !== undefined ? Boolean(product.canEditCore) : !this.shared;
        this.editTarget = 'LOCAL';
        if (this.integrated) {
          this.form.controls.basePrice.clearValidators();
          this.form.controls.categoryId.clearValidators();
          this.form.controls.supplierId.clearValidators();
          this.form.controls.sourcePrice.disable();
        }
        this.imageUrls = product.imageUrls;
        this.simpleVariant = product.simpleVariant;
        this.revision = product.revision;
        this.simpleStock = product.simpleVariant?.stock ?? null;
        this.variants = product.variants;
        this.seoTitleCustom = Boolean(product.seoTitleCustom);
        this.seoDescriptionCustom = Boolean(product.seoDescriptionCustom);
        this.seoSlugCustom = Boolean(product.seoSlugCustom);
        this.seoSlugLocked = Boolean(product.seoSlugLocked);
        if (this.seoSlugLocked) {
          this.form.controls.seoSlug.disable({ emitEvent: false });
        } else {
          this.form.controls.seoSlug.enable({ emitEvent: false });
        }
        this.form.patchValue({
          reference: product.reference,
          name: product.name,
          description: product.description ?? '',
          basePrice: product.salePrice,
          sourcePrice: product.sourcePrice ?? null,
          categoryId: product.categoryId,
          supplierId: product.supplierId,
          seoTitle: product.seoTitle ?? '',
          seoDescription: product.seoDescription ?? '',
          seoSlug: product.seoSlug ?? '',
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
    if (this.saving || this.loading || this.form.invalid || (this.productId && !this.productLoaded)) {
      return;
    }

    const value = this.form.getRawValue();
    const reference = (value.reference ?? '').trim();
    const name = (value.name ?? '').trim();
    const category = value.categoryId;
    if (!reference || !name) {
      this.saveError = 'Informe a referência e o nome do produto.';
      return;
    }

    if (this.draft) {
      if (value.basePrice === null || category === null || value.supplierId === null) return;
      const basic = { reference, name, description: value.description ?? '', basePrice: value.basePrice, supplierId: value.supplierId };
      this.draftConfirmed.emit(typeof category === 'number'
        ? { ...basic, categoryId: category } : { ...basic, newCategoryName: category });
      return;
    }

    const request: EditorRequest = {
      reference, name, description: value.description,
      salePrice: value.basePrice,
      supplierId: value.supplierId,
      ...(!this.integrated && { sourcePrice: value.sourcePrice }),
      categoryId: typeof category === 'number' ? category : null,
      ...(typeof category === 'string' && { newCategoryName: category }),
      imageUrls: this.cleanUrls(this.imageUrls),
      simpleVariantId: this.simpleVariant?.id,
      revision: this.revision,
      simpleStock: this.simpleStock,
      variants: this.variants.map(({ id, reference, color, size, stock, imageUrls, commercialName }) =>
        ({ id, reference, color, size, stock, imageUrls: this.cleanUrls(imageUrls), commercialName })),
      seoTitle: (value.seoTitle ?? '').trim() || null,
      seoDescription: (value.seoDescription ?? '').trim() || null,
      ...(this.seoSlugLocked ? {} : { seoSlug: (value.seoSlug ?? '').trim() || null }),
      seoTitleCustom: this.seoTitleCustom,
      seoDescriptionCustom: this.seoDescriptionCustom,
      seoSlugCustom: this.seoSlugCustom,
      ...(this.shared && { editTarget: this.canEditCore ? this.editTarget : 'LOCAL' }),
    };

    this.saving = true;
    this.saveError = '';
    const saveProduct = this.companyId !== null
      ? this.productService.saveEditor(request, this.productId, this.companyId)
      : this.productService.saveEditor(request, this.productId);
    saveProduct.pipe(finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.messages?.add({ severity: 'success', summary: 'Produto salvo' });
        this.router.navigate(['/products']);
      },
      error: (error: HttpErrorResponse) => {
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

  get markupPercent(): number | null {
    const { sourcePrice, basePrice } = this.form.getRawValue();
    if (sourcePrice === null || sourcePrice <= 0 || basePrice === null || basePrice < 0) {
      return null;
    }
    return (basePrice - sourcePrice) / sourcePrice * 100;
  }

  applyMarkup(value: number | null): void {
    const cost = this.form.getRawValue().sourcePrice;
    if (value === null || !Number.isFinite(value) || value < 0 || cost === null || cost <= 0) return;
    const price = cost * (1 + value / 100);
    if (price < 1e16) this.form.controls.basePrice.setValue(Math.round((price + Number.EPSILON) * 100) / 100);
  }

  closeVariations(): void {
    this.variationsOpen = false;
    this.editingVariantIndex = null;
    this.variantDraft = null;
    this.isNewVariant = false;
  }

  addVariant(): void {
    this.isNewVariant = true;
    this.editingVariantIndex = null;
    this.variantDraft = { reference: '', color: '', size: '', stock: null, imageUrls: [] };
  }

  editVariant(index: number): void {
    const source = this.variants[index];
    if (!source) return;
    this.isNewVariant = false;
    this.editingVariantIndex = index;
    this.variantDraft = { ...source, imageUrls: [...(source.imageUrls ?? [])] };
  }

  cancelVariantEdit(): void {
    this.editingVariantIndex = null;
    this.variantDraft = null;
    this.isNewVariant = false;
  }

  saveVariantDraft(): void {
    if (!this.variantDraft) return;
    const saved: EditorVariant = {
      ...this.variantDraft,
      imageUrls: [...(this.variantDraft.imageUrls ?? [])],
    };
    if (this.isNewVariant) {
      if (this.simpleVariant?.integrated && !this.variants.length) {
        this.variants = [{ ...this.simpleVariant }, saved];
        this.simpleVariant = null;
      } else {
        this.variants = [...this.variants, saved];
      }
    } else if (this.editingVariantIndex !== null) {
      this.variants = this.variants.map((item, idx) => (idx === this.editingVariantIndex ? saved : item));
    }
    this.cancelVariantEdit();
  }

  removeVariant(index: number): void {
    this.variants = this.variants.filter((_, idx) => idx !== index);
    this.cancelVariantEdit();
    if (this.integrated) {
      const prices = this.variants.flatMap(variant => variant.sourcePrice == null ? [] : [variant.sourcePrice]);
      this.form.controls.sourcePrice.setValue(prices.length ? Math.max(...prices) : null);
    }
  }

  private cleanUrls(urls: string[]): string[] {
    return urls.map(url => url.trim()).filter(Boolean);
  }

  onSeoFieldEdited(field: 'title' | 'description' | 'slug'): void {
    if (field === 'title') this.seoTitleCustom = true;
    if (field === 'description') this.seoDescriptionCustom = true;
    if (field === 'slug' && !this.seoSlugLocked) this.seoSlugCustom = true;
  }

  generateSeo(): void {
    const value = this.form.getRawValue();
    const reference = (value.reference ?? '').trim();
    const name = (value.name ?? '').trim();
    if (!reference && !name) {
      this.seoError = 'Informe o nome ou a referência do produto antes de gerar o SEO.';
      return;
    }
    this.seoError = '';
    this.generatingSeo = true;
    const category = value.categoryId;
    const colors = Array.from(new Set(
      this.variants.map(v => (v.color ?? '').trim()).filter(Boolean)
    ));
    this.productService.suggestSeo({
      productId: this.productId,
      reference,
      name,
      description: value.description,
      categoryId: typeof category === 'number' ? category : null,
      newCategoryName: typeof category === 'string' ? category : null,
      colors,
    }).pipe(finalize(() => this.generatingSeo = false)).subscribe({
      next: suggestion => {
        this.form.controls.seoTitle.setValue(suggestion.seoTitle);
        this.form.controls.seoDescription.setValue(suggestion.seoDescription);
        this.seoTitleCustom = false;
        this.seoDescriptionCustom = false;
        if (!this.seoSlugLocked) {
          this.form.controls.seoSlug.setValue(suggestion.seoSlug);
          this.seoSlugCustom = false;
        }
      },
      error: () => {
        this.seoError = 'Não foi possível gerar a sugestão de SEO agora.';
      },
    });
  }

  get seoTitleLength(): number {
    return (this.form.controls.seoTitle.value ?? '').trim().length;
  }

  get seoDescriptionLength(): number {
    return (this.form.controls.seoDescription.value ?? '').trim().length;
  }

  get seoDescriptionOverRecommended(): boolean {
    return this.seoDescriptionLength > 160;
  }

  get seoPreviewTitle(): string {
    const seoTitle = (this.form.controls.seoTitle.value ?? '').trim();
    if (seoTitle) return seoTitle;
    const name = (this.form.controls.name.value ?? '').trim();
    const reference = (this.form.controls.reference.value ?? '').trim();
    if (name && reference) return `${name} - ${reference}`;
    return name || 'Título SEO do produto';
  }

  get seoPreviewSlug(): string {
    const slug = (this.form.controls.seoSlug.value ?? '').trim();
    return slug || 'url-amigavel-do-produto';
  }

  get seoPreviewDescription(): string {
    const desc = (this.form.controls.seoDescription.value ?? '').trim();
    return desc || 'A meta description do produto aparecerá aqui nos resultados de busca.';
  }

  cancel(): void {
    if (this.draft) {
      this.draftCancelled.emit();
      return;
    }
    this.router.navigate(['/products']);
  }
}
