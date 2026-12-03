import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { Category, CategoryService } from '../../../categories/services/category.service';
import { ProductService } from '../../../products/services/product.service';
import { CatalogPage, CatalogPricingFilter, CatalogProduct, CatalogQueryOptions, CatalogService, CatalogSource, CatalogVariant } from '../../services/catalog.service';
import { SupplierService } from '../../../suppliers/services/supplier.service';
import { CatalogPricingDialog } from '../catalog-pricing/catalog-pricing';

registerLocaleData(localePt, 'pt-BR');

interface CatalogRequest {
  page: number;
  size: number;
  query: string;
  source: CatalogSource;
  priced: CatalogPricingFilter;
  supplierId: number | null;
  categoryId: number | null;
}

@Component({
  selector: 'app-catalog-list',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, RouterLink, ButtonModule,
    DialogModule, InputTextModule, PaginatorModule, SelectModule, TableModule, CatalogPricingDialog],
  templateUrl: './catalog-list.html',
  styleUrl: './catalog-list.scss',
})
export class CatalogList implements OnInit {
  private readonly service = inject(CatalogService);
  private readonly auth = inject(AuthService);
  private readonly products = inject(ProductService);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requests = new Subject<CatalogRequest>();
  readonly orderSelection = input(false);
  readonly allowProductDraft = input(true);
  readonly variantSelected = output<{ product: CatalogProduct; variant: CatalogVariant }>();
  readonly productDraftRequested = output<string>();
  readonly supplierId = signal<number | null>(null);
  readonly supplierOptions = signal<{ label: string; value: number | null }[]>([]);
  readonly supplierError = signal(false);
  readonly categoryId = signal<number | null>(null);
  readonly categoriesError = signal(false);
  private readonly categoriesList = signal<Category[]>([]);
  readonly categoryOptions = computed(() => [
    { label: 'Todas', value: null as number | null },
    ...this.categoriesList()
      .map(category => ({ label: category.name, value: category.id as number | null })),
  ]);
  private readonly suppliers = inject(SupplierService);
  private readonly categories = inject(CategoryService);
  private appliedSearch = '';
  private currentPage = 0;

  readonly search = signal('');
  readonly source = signal<CatalogSource>('');
  readonly priced = signal<CatalogPricingFilter>('');
  readonly pricingProduct = signal<CatalogProduct | null>(null);
  readonly size = signal(20);
  readonly results = signal<CatalogPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly selected = signal<CatalogProduct | null>(null);
  readonly publishing = signal<number | null>(null);
  private readonly publicationLabels = {
    NOT_PUBLISHED: 'Não publicado',
    PUBLISHED: 'Publicado',
    WITHDRAWN: 'Retirado',
    FAILED: 'Falha na publicação',
  };
  readonly failedImages = signal<ReadonlySet<string>>(new Set());
  readonly sourceOptions = [
    { label: 'Todos', value: '' },
    { label: 'Manual', value: 'MANUAL' },
    { label: 'Integrado', value: 'XBZ' },
    { label: 'Loja Integrada', value: 'LOJA_INTEGRADA' },
  ];
  readonly pricingOptions = [
    { label: 'Todos', value: '' },
    { label: 'Precificados', value: 'true' },
    { label: 'Não precificados', value: 'false' },
  ];

  ngOnInit(): void {
    this.requests.pipe(
      switchMap(({ page, size, query, source, priced, supplierId, categoryId }) => {
        const options: CatalogQueryOptions = {
          ...(this.orderSelection() && { orderSelection: true }),
          ...(supplierId !== null && { supplierId }),
          ...(categoryId !== null && { categoryId }),
        };
        const request$ = Object.keys(options).length
          ? this.service.query(page, size, query, source, priced, options)
          : this.service.query(page, size, query, source, priced);
        return request$.pipe(catchError(() => of(null)));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      if (result) this.results.set(result);
      this.error.set(result === null);
      this.loading.set(false);
    });
    this.loadCategories();
    this.loadSuppliers();
    this.service.synced$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadCategories();
      this.retry();
    });
    this.load(0);
  }

  loadCategories(): void {
    this.categoriesError.set(false);
    this.categories.findAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: categories => this.categoriesList.set(categories),
      error: () => this.categoriesError.set(true),
    });
  }

  loadSuppliers(): void {
    this.supplierError.set(false);
    this.suppliers.findAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: suppliers => this.supplierOptions.set([
        { label: 'Todos', value: null },
        ...suppliers.map(supplier => ({ label: supplier.name, value: supplier.id })),
      ]),
      error: () => this.supplierError.set(true),
    });
  }

  changeSupplier(id: number | null): void {
    this.supplierId.set(id);
    this.applySearch();
  }

  changeCategory(id: number | null): void {
    this.categoryId.set(id);
    this.load(0);
  }

  categoryLabel(product: CatalogProduct): string | null {
    return product.categoryName;
  }

  sourceLabel(source: CatalogProduct['source']): string {
    return source === 'MANUAL' ? 'Manual' : source === 'XBZ' ? 'Integrado' : 'Loja Integrada';
  }
  chooseVariant(product: CatalogProduct, variant: CatalogVariant): void {
    if (product.active && variant.active) {
      this.variantSelected.emit({ product, variant });
    }
  }

  applySearch(): void {
    this.appliedSearch = this.search().trim();
    this.load(0);
  }

  changeSource(source: CatalogSource): void {
    this.source.set(source);
    this.load(0);
  }

  changePricingFilter(priced: CatalogPricingFilter): void {
    this.priced.set(priced);
    this.load(0);
  }

  pricingSaved(): void {
    this.pricingProduct.set(null);
    this.messages.add({ severity: 'success', summary: 'Precificação salva' });
    this.load(this.priced() ? 0 : this.currentPage);
  }

  paginate(event: PaginatorState): void {
    this.size.set(event.rows ?? this.size());
    this.load(Math.floor((event.first ?? 0) / this.size()));
  }

  retry(): void {
    this.load(this.currentPage);
  }

  thumbnail(product: CatalogProduct): string | null {
    const failed = this.failedImages();
    return product.imageUrls?.find(url => url && !failed.has(url))
      ?? product.variants.find(variant => variant.imageUrl && !failed.has(variant.imageUrl))?.imageUrl
      ?? null;
  }

  imageFailed(url: string): void {
    this.failedImages.update(failed => new Set([...failed, url]));
  }

  publicationLabel(product: CatalogProduct): string {
    return this.publicationLabels[product.publicationStatus ?? 'NOT_PUBLISHED'];
  }

  publishInStore(product: CatalogProduct, withdraw = false): void {
    if (!this.isAdmin() || this.orderSelection() || this.publishing() !== null
        || (!withdraw && (!product.active || product.publicationBlockReason))) return;

    this.confirmation.confirm({
      header: withdraw ? 'Retirar da Loja Integrada' : 'Publicar na Loja Integrada',
      message: withdraw ? 'Retirar ' + product.reference + ' da loja?' : 'Publicar ' + product.reference + ' na loja?',
      acceptLabel: withdraw ? 'Retirar' : 'Publicar',
      rejectLabel: 'Cancelar',
      accept: () => {
        if (this.publishing() !== null) return;
        this.publishing.set(product.id);
        this.service.publishInStore(product.id, withdraw)
          .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.publishing.set(null)))
          .subscribe({
            next: () => {
              this.messages.add({ severity: 'success', summary: withdraw ? 'Produto retirado' : 'Produto publicado' });
              this.load(this.currentPage);
            },
            error: error => {
              this.messages.add({ severity: 'error', summary: 'Loja Integrada',
                detail: error.error?.messages?.[0] ?? 'Não foi possível concluir a operação.' });
              this.load(this.currentPage);
            },
          });
      },
    });
  }

  canManage(product: CatalogProduct): boolean {
    return product.source === 'MANUAL' && this.canEdit(product);
  }

  isAdmin(): boolean {
    return this.auth.isAdmin();
  }

  canEdit(product: CatalogProduct): boolean {
    return this.isAdmin() && (product.source === 'XBZ' || product.active) && product.variants.length > 0;
  }

  edit(product: CatalogProduct): void {
    if (this.canEdit(product)) {
      this.router.navigate(['/products', product.id, 'edit']);
    }
  }

  deactivate(product: CatalogProduct): void {
    if (!this.canManage(product)) {
      return;
    }
    this.confirmation.confirm({
      header: 'Desativar produto',
      message: 'O produto deixará de ser oferecido em novos pedidos, mas continuará consultável no catálogo.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desativar',
      rejectLabel: 'Cancelar',
      accept: () => this.products.delete(product.variants[0].id).subscribe({
        next: () => {
          this.messages.add({ severity: 'success', summary: 'Produto desativado', detail: product.reference });
          this.load(this.currentPage);
        },
        error: (error: { error?: { messages?: string[] } }) => {
          const messages = error.error?.messages;
          this.messages.add({
            severity: 'error',
            summary: 'Não foi possível desativar',
            detail: Array.isArray(messages) && messages.length
              ? messages.join(' ') : 'Tente novamente em instantes.',
          });
        },
      }),
    });
  }

  originPrice(product: CatalogProduct): number | null {
    return product.variants.find(variant => variant.sourcePrice !== null)?.sourcePrice ?? null;
  }

  salePrice(product: CatalogProduct): number | null {
    return product.variants.find(variant => variant.salePrice !== null)?.salePrice ?? null;
  }

  stock(product: CatalogProduct): number | null {
    const known = product.variants
      .map(variant => variant.stockQuantity)
      .filter((quantity): quantity is number => quantity !== null);
    return known.length ? known.reduce((total, quantity) => total + quantity, 0) : null;
  }

  supplier(product: CatalogProduct): string | null {
    const names = [...new Set(product.variants.map(variant => variant.supplierName).filter(Boolean))];
    return names.length ? names.join(', ') : null;
  }

  private load(page: number): void {
    this.currentPage = page;
    this.loading.set(true);
    this.error.set(false);
    if (this.orderSelection()) this.results.set(null);
    this.requests.next({ page, size: this.size(), query: this.appliedSearch, source: this.source(), priced: this.priced(),
      supplierId: this.supplierId(), categoryId: this.categoryId() });
  }
}
