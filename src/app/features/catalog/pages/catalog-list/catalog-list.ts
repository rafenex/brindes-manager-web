import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { Category, CategoryService } from '../../../categories/services/category.service';
import { ProductService } from '../../../products/services/product.service';
import { CatalogPage, CatalogPricingFilter, CatalogProduct, CatalogQueryOptions, CatalogService, CatalogSortDirection, CatalogSortField, CatalogSource, CatalogVariant } from '../../services/catalog.service';
import { CatalogSharingService, ShareCompanySummary } from '../../services/catalog-sharing.service';
import { SupplierService } from '../../../suppliers/services/supplier.service';
import { CatalogPricingDialog } from '../catalog-pricing/catalog-pricing';
import { ShareProductsDialog } from '../../components/share-products-dialog/share-products-dialog';
import { ManageSharesDialog } from '../../components/manage-shares-dialog/manage-shares-dialog';
import { InstagramPostModal } from '../../../products/components/instagram-post-modal/instagram-post-modal';
import { ProductSavedPosts } from '../../../products/components/product-saved-posts/product-saved-posts';

registerLocaleData(localePt, 'pt-BR');

interface CatalogRequest {
  page: number;
  size: number;
  query: string;
  source: CatalogSource;
  priced: CatalogPricingFilter;
  supplierId: number | null;
  categoryId: number | null;
  companyId: number | null;
  sort: { field: CatalogSortField; direction: CatalogSortDirection } | null;
}

@Component({
  selector: 'app-catalog-list',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, RouterLink, ButtonModule,
    CheckboxModule, DialogModule, InputTextModule, PaginatorModule, SelectModule, TableModule, TooltipModule,
    CatalogPricingDialog, ShareProductsDialog, ManageSharesDialog, InstagramPostModal, ProductSavedPosts],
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
  private readonly sharing = inject(CatalogSharingService);
  private appliedSearch = '';
  private currentPage = 0;

  // Compartilhamento entre empresas (exclusivo SUPER_ADMIN — D07, C01, C02)
  readonly companies = signal<ShareCompanySummary[]>([]);
  readonly companiesLoading = signal(false);
  readonly sourceCompanyId = signal<number | null>(null);
  readonly sourceCompanyName = computed(() => {
    const id = this.sourceCompanyId();
    return this.companies().find(c => c.id === id)?.name ?? '';
  });
  readonly selectedProductsMap = signal<Map<number, CatalogProduct>>(new Map());
  readonly selectedProductsList = computed(() => [...this.selectedProductsMap().values()]);
  readonly shareDialogProducts = signal<CatalogProduct[]>([]);
  readonly shareDialogVisible = signal(false);
  readonly manageSharesProducts = signal<CatalogProduct[]>([]);
  readonly manageSharesVisible = signal(false);

  readonly search = signal('');
  readonly source = signal<CatalogSource>('');
  readonly priced = signal<CatalogPricingFilter>('');
  readonly pricingProduct = signal<CatalogProduct | null>(null);
  readonly pricingToOwnSite = signal(false);
  readonly size = signal(20);
  readonly sort = signal<CatalogRequest['sort']>(null);
  readonly results = signal<CatalogPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly selected = signal<CatalogProduct | null>(null);
  readonly instagramPostProductId = signal<number | null>(null);
  readonly savedPostsRefresh = signal(0);
  readonly ownSitePublishing = signal<number | null>(null);
  readonly categoriesLoading = signal(false);
  readonly suppliersLoading = signal(false);
  readonly deactivating = signal<number | null>(null);
  readonly failedImages = signal<ReadonlySet<string>>(new Set());
  readonly imagePreviewProductName = signal<string>('');
  readonly imagePreviewUrls = signal<string[]>([]);
  readonly imagePreviewIndex = signal(0);
  readonly imagePreviewVisible = computed(() => this.imagePreviewUrls().length > 0);
  readonly currentPreviewUrl = computed(() => this.imagePreviewUrls()[this.imagePreviewIndex()] ?? null);
  readonly sourceOptions = [
    { label: 'Todos', value: '' },
    { label: 'Manual', value: 'MANUAL' },
    { label: 'Integrado', value: 'XBZ' },
  ];
  readonly pricingOptions = [
    { label: 'Todos', value: '' },
    { label: 'Precificados', value: 'true' },
    { label: 'Não precificados', value: 'false' },
  ];

  ngOnInit(): void {
    this.requests.pipe(
      switchMap(({ page, size, query, source, priced, supplierId, categoryId, companyId, sort }) => {
        const options: CatalogQueryOptions = {
          ...(this.orderSelection() && { orderSelection: true }),
          ...(supplierId !== null && { supplierId }),
          ...(categoryId !== null && { categoryId }),
          ...(companyId !== null && { companyId }),
          ...(sort && { sort: sort.field, direction: sort.direction }),
        };
        const request$ = Object.keys(options).length
          ? this.service.query(page, size, query, source, priced, options)
          : this.service.query(page, size, query, source, priced);
        return request$.pipe(catchError(() => of(null)));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      if (result) {
        this.results.set(result);
        this.saveState();
      }
      this.error.set(result === null);
      this.loading.set(false);
    });
    if (this.isSuperAdmin() && !this.orderSelection()) {
      this.loadCompanies();
    }
    this.loadCategories();
    this.loadSuppliers();
    this.service.synced$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadCategories();
      this.retry();
    });
    const restoredPage = this.restoreState();
    this.load(restoredPage);
  }

  loadCategories(): void {
    if (this.categoriesLoading()) return;
    this.categoriesLoading.set(true);
    this.categoriesError.set(false);
    const cid = this.sourceCompanyId();
    const request$ = cid !== null ? this.categories.findAll(cid) : this.categories.findAll();
    request$.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.categoriesLoading.set(false))).subscribe({
      next: categories => this.categoriesList.set(categories),
      error: () => this.categoriesError.set(true),
    });
  }

  loadSuppliers(): void {
    if (this.suppliersLoading()) return;
    this.suppliersLoading.set(true);
    this.supplierError.set(false);
    const cid = this.sourceCompanyId();
    const request$ = cid !== null ? this.suppliers.findAll(cid) : this.suppliers.findAll();
    request$.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.suppliersLoading.set(false))).subscribe({
      next: suppliers => this.supplierOptions.set([
        { label: 'Todos', value: null },
        ...suppliers.map(supplier => ({ label: supplier.name, value: supplier.id })),
      ]),
      error: () => this.supplierError.set(true),
    });
  }

  loadCompanies(): void {
    if (this.companiesLoading()) return;
    this.companiesLoading.set(true);
    this.sharing.listCompanies()
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.companiesLoading.set(false)))
      .subscribe({
        next: list => {
          this.companies.set(list);
          if (this.sourceCompanyId() === null && list.length > 0) {
            const ownCompanyName = this.auth.getCompanyName?.() ?? '';
            const preferred = list.find(c => c.name === ownCompanyName) ?? list[0];
            this.sourceCompanyId.set(preferred.id);
          }
        },
        error: () => { /* falha silenciosa, mantém empresa padrão do token */ },
      });
  }

  changeSourceCompany(companyId: number | null): void {
    this.sourceCompanyId.set(companyId);
    this.categoryId.set(null);
    this.supplierId.set(null);
    this.clearSelection();
    this.loadCategories();
    this.loadSuppliers();
    this.load(0);
  }

  isSuperAdmin(): boolean {
    return Boolean(this.auth.isSuperAdmin?.());
  }

  isProductSelected(productId: number): boolean {
    return this.selectedProductsMap().has(productId);
  }

  toggleProductSelection(product: CatalogProduct, checked: boolean): void {
    const next = new Map(this.selectedProductsMap());
    if (checked) {
      next.set(product.id, product);
    } else {
      next.delete(product.id);
    }
    this.selectedProductsMap.set(next);
  }

  allPageSelected(): boolean {
    const items = this.results()?.items ?? [];
    return items.length > 0 && items.every(item => this.selectedProductsMap().has(item.id));
  }

  toggleSelectAllPage(checked: boolean): void {
    const items = this.results()?.items ?? [];
    const next = new Map(this.selectedProductsMap());
    for (const item of items) {
      if (checked) {
        next.set(item.id, item);
      } else {
        next.delete(item.id);
      }
    }
    this.selectedProductsMap.set(next);
  }

  clearSelection(): void {
    this.selectedProductsMap.set(new Map());
  }

  openShareSingle(product: CatalogProduct): void {
    if (!this.isSuperAdmin()) return;
    this.shareDialogProducts.set([product]);
    this.shareDialogVisible.set(true);
  }

  openShareBatch(): void {
    if (!this.isSuperAdmin() || !this.selectedProductsList().length) return;
    this.shareDialogProducts.set(this.selectedProductsList());
    this.shareDialogVisible.set(true);
  }

  openManageShares(product: CatalogProduct): void {
    if (!this.isSuperAdmin()) return;
    this.manageSharesProducts.set([product]);
    this.manageSharesVisible.set(true);
  }

  openUnlinkBatch(): void {
    if (!this.isSuperAdmin() || !this.selectedProductsList().length) return;
    this.manageSharesProducts.set(this.selectedProductsList());
    this.manageSharesVisible.set(true);
  }

  onShareCompleted(): void {
    this.clearSelection();
    this.load(this.currentPage);
  }

  onUnlinkCompleted(): void {
    this.clearSelection();
    this.load(this.currentPage);
  }

  sharingScopeLabel(product: CatalogProduct): string {
    return product.shared || product.sharingScope === 'SHARED' ? 'Compartilhado' : 'Exclusivo';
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
    return source === 'MANUAL' ? 'Manual' : 'Integrado';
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

  sortBy(field: CatalogSortField): void {
    const current = this.sort() ?? { field: 'product', direction: 'asc' };
    this.sort.set({ field, direction: current.field === field && current.direction === 'asc' ? 'desc' : 'asc' });
    this.load(0);
  }

  sortState(field: CatalogSortField): 'ascending' | 'descending' | null {
    const current = this.sort() ?? { field: 'product', direction: 'asc' };
    if (current.field !== field) return null;
    return current.direction === 'asc' ? 'ascending' : 'descending';
  }

  changeSource(source: CatalogSource): void {
    this.source.set(source);
    this.load(0);
  }

  changePricingFilter(priced: CatalogPricingFilter): void {
    this.priced.set(priced);
    this.load(0);
  }

  closePricing(): void {
    this.pricingProduct.set(null);
    this.pricingToOwnSite.set(false);
  }

  pricingSaved(): void {
    const product = this.pricingProduct();
    const shouldPublishOwnSite = this.pricingToOwnSite();
    this.closePricing();
    this.messages.add({ severity: 'success', summary: 'Precificação salva' });
    if (shouldPublishOwnSite && product) {
      this.executePublishOnOwnSite(product, false);
      return;
    }
    this.load(this.currentPage);
  }

  publishOwnSiteFromModal(options: { updatePrice?: boolean; salePrice?: number | null }): void {
    const product = this.pricingProduct();
    this.closePricing();
    if (!product) return;
    this.executePublishOnOwnSite(product, false, options);
  }

  private saveState(): void {
    try {
      sessionStorage.setItem('catalog-list-state', JSON.stringify({
        search: this.appliedSearch,
        supplierId: this.supplierId(),
        categoryId: this.categoryId(),
        source: this.source(),
        priced: this.priced(),
        sort: this.sort(),
        page: this.currentPage,
      }));
    } catch { /* ignore storage errors */ }
  }

  private restoreState(): number {
    try {
      const raw = sessionStorage.getItem('catalog-list-state');
      if (!raw) return 0;
      const state = JSON.parse(raw);
      if (typeof state.search === 'string') {
        this.search.set(state.search);
        this.appliedSearch = state.search;
      }
      if (state.supplierId !== undefined) this.supplierId.set(state.supplierId);
      if (state.categoryId !== undefined) this.categoryId.set(state.categoryId);
      if (state.source === 'MANUAL' || state.source === 'XBZ' || state.source === '') this.source.set(state.source);
      if (state.priced !== undefined) this.priced.set(state.priced);
      if (state.sort !== undefined) this.sort.set(state.sort);
      return typeof state.page === 'number' && state.page >= 0 ? state.page : 0;
    } catch {
      return 0;
    }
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

  productImages(product: CatalogProduct): string[] {
    const failed = this.failedImages();
    const seen = new Set<string>();
    const urls: string[] = [];
    const add = (url?: string | null) => {
      if (url && !failed.has(url) && !seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    };
    product.imageUrls?.forEach(add);
    product.variants.forEach(variant => {
      variant.imageUrls?.forEach(add);
      add(variant.imageUrl);
    });
    return urls;
  }

  openImagePreview(product: CatalogProduct, initialUrl?: string | null): void {
    const urls = this.productImages(product);
    if (!urls.length) return;
    this.imagePreviewProductName.set(product.name ?? '');
    this.imagePreviewUrls.set(urls);
    const index = initialUrl ? urls.indexOf(initialUrl) : 0;
    this.imagePreviewIndex.set(index >= 0 ? index : 0);
  }

  closeImagePreview(): void {
    this.imagePreviewUrls.set([]);
    this.imagePreviewIndex.set(0);
    this.imagePreviewProductName.set('');
  }

  previousPreviewImage(): void {
    const total = this.imagePreviewUrls().length;
    if (total <= 1) return;
    this.imagePreviewIndex.update(index => (index - 1 + total) % total);
  }

  nextPreviewImage(): void {
    const total = this.imagePreviewUrls().length;
    if (total <= 1) return;
    this.imagePreviewIndex.update(index => (index + 1) % total);
  }

  publishOnOwnSite(product: CatalogProduct): void {
    const withdraw = Boolean(product.ownSitePublished);
    if (!this.isAdmin() || this.orderSelection() || this.ownSitePublishing() !== null) return;
    if (!withdraw) {
      if (!product.active) return;
      this.pricingToOwnSite.set(true);
      this.pricingProduct.set(product);
      return;
    }
    this.executePublishOnOwnSite(product, true);
  }

  private executePublishOnOwnSite(
    product: CatalogProduct,
    withdraw: boolean,
    options?: { updatePrice?: boolean; salePrice?: number | null }
  ): void {
    if (this.ownSitePublishing() !== null) return;
    this.ownSitePublishing.set(product.id);
    this.service.publishOnOwnSite(product.id, withdraw, options)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.ownSitePublishing.set(null)))
      .subscribe({
        next: () => {
          this.messages.add({
            severity: 'success',
            summary: withdraw ? 'Retirado do site próprio' : 'Publicado no site próprio',
          });
          this.load(this.currentPage);
        },
        error: error => {
          this.messages.add({
            severity: 'error',
            summary: 'Site próprio',
            detail: error.error?.messages?.[0] ?? 'Não foi possível concluir a operação.',
          });
          this.load(this.currentPage);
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
      const cid = this.isSuperAdmin() ? this.sourceCompanyId() : null;
      if (cid !== null) {
        this.router.navigate(['/products', product.id, 'edit'], { queryParams: { companyId: cid } });
      } else {
        this.router.navigate(['/products', product.id, 'edit']);
      }
    }
  }

  deactivate(product: CatalogProduct): void {
    if (!this.canManage(product) || this.deactivating() !== null) {
      return;
    }
    const isShared = Boolean(product.shared || product.sharingScope === 'SHARED');
    this.confirmation.confirm({
      header: isShared ? 'Desvincular produto compartilhado' : 'Desativar produto',
      message: isShared
        ? 'O produto será desvinculado apenas desta empresa, preservando outras empresas vinculadas e o histórico de pedidos.'
        : 'O produto deixará de ser oferecido em novos pedidos, mas continuará consultável no catálogo.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: isShared ? 'Desvincular' : 'Desativar',
      rejectLabel: 'Cancelar',
      accept: () => {
        if (this.deactivating() !== null) return;
        this.deactivating.set(product.id);
        this.products.delete(product.variants[0].id)
          .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.deactivating.set(null))).subscribe({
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
          });
      },
    });
  }

  originPrice(product: CatalogProduct): number | null {
    return product.variants.find(variant => variant.sourcePrice !== null)?.sourcePrice ?? null;
  }

  salePrice(product: CatalogProduct): number | null {
    return product.variants.find(variant => variant.salePrice !== null)?.salePrice ?? null;
  }

  hasUnconfirmedStock(product: CatalogProduct): boolean {
    return product.variants.some(variant => variant.confirmationStatus === 'UNCONFIRMED');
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
      supplierId: this.supplierId(), categoryId: this.categoryId(), companyId: this.sourceCompanyId(), sort: this.sort() });
  }
}
