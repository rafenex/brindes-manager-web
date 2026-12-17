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
import { MenuModule } from 'primeng/menu';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { Observable, Subject, catchError, exhaustMap, finalize, of, switchMap, timer } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { Category, CategoryService } from '../../../categories/services/category.service';
import { ProductService } from '../../../products/services/product.service';
import { BatchHistory, BatchOperation, BatchPreview, BatchProgress, CatalogPage, CatalogPricingFilter, CatalogProduct, CatalogQueryOptions, CatalogService, CatalogSortDirection, CatalogSortField, CatalogSource, CatalogVariant } from '../../services/catalog.service';
import { SupplierService } from '../../../suppliers/services/supplier.service';
import { CatalogPricingDialog } from '../catalog-pricing/catalog-pricing';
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
  sort: { field: CatalogSortField; direction: CatalogSortDirection } | null;
}

@Component({
  selector: 'app-catalog-list',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, RouterLink, ButtonModule,
    DialogModule, InputTextModule, MenuModule, PaginatorModule, SelectModule, TableModule, TooltipModule, CatalogPricingDialog,
    InstagramPostModal, ProductSavedPosts],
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
  readonly pricingToPublish = signal(false);
  readonly pricingToOwnSite = signal(false);
  readonly size = signal(20);
  readonly sort = signal<CatalogRequest['sort']>(null);
  readonly results = signal<CatalogPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly selected = signal<CatalogProduct | null>(null);
  readonly instagramPostProductId = signal<number | null>(null);
  readonly savedPostsRefresh = signal(0);
  readonly publishing = signal<number | null>(null);
  readonly ownSitePublishing = signal<number | null>(null);
  readonly batchSelection = signal<ReadonlySet<number>>(new Set());
  readonly batchItems = signal<CatalogProduct[]>([]);
  readonly batchModalVisible = signal(false);
  readonly batchAction = signal<string | null>(null);
  readonly batchBusy = computed(() => this.batchAction() !== null);
  readonly historyLoading = signal(false);
  readonly historyError = signal(false);
  readonly progressLoading = signal(false);
  readonly progressError = signal(false);
  readonly categoriesLoading = signal(false);
  readonly suppliersLoading = signal(false);
  readonly deactivating = signal<number | null>(null);
  readonly withdrawing = signal(false);
  readonly batchJob = signal<BatchProgress | null>(null);
  readonly batchVisible = signal(false);
  readonly batchMarkup = signal<number | null>(null);
  readonly batchPublicationPreview = signal<{ ids: number[]; data: BatchPreview; operation?: BatchOperation; markup?: number } | null>(null);
  readonly batchHistory = signal<BatchHistory[]>([]);
  readonly publicationDetail = signal('');
  readonly markupError = computed(() => {
    const markup = this.batchMarkup();
    if (markup === null) return 'Informe um acréscimo.';
    if (!Number.isFinite(markup) || markup < 0) return 'Informe um acréscimo não negativo.';
    return Number(markup.toFixed(4)) !== markup ? 'Use até quatro casas decimais.' : '';
  });
  readonly operationLabel = { PUBLISH: 'Publicar', UPDATE: 'Atualizar', WITHDRAW: 'Retirar' };
  readonly operationResult = { PUBLISH: 'publicados', UPDATE: 'atualizados', WITHDRAW: 'retirados' };
  readonly batchMenu = (['PUBLISH', 'UPDATE', 'WITHDRAW'] as const).map(operation => ({
    label: this.operationLabel[operation] + ' em lote',
    command: () => this.previewBatch(operation === 'PUBLISH' ? undefined : operation),
  }));
  readonly batchStatus = {
    ACTIVE: 'Em processamento', PAUSED: 'Pausado', CANCELED: 'Cancelado', DONE: 'Concluído',
  };
  private readonly trackedBatch = new Subject<number | undefined | null>();
  private readonly publicationLabels = {
    NOT_PUBLISHED: 'Não publicado',
    PUBLISHED: 'Publicado',
    WITHDRAWN: 'Retirado',
    FAILED: 'Falha na publicação',
  };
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
    { label: 'Loja Integrada', value: 'LOJA_INTEGRADA' },
  ];
  readonly pricingOptions = [
    { label: 'Todos', value: '' },
    { label: 'Precificados', value: 'true' },
    { label: 'Não precificados', value: 'false' },
  ];

  ngOnInit(): void {
    this.trackedBatch.pipe(
      switchMap(id => id !== null ? timer(0, 2000).pipe(exhaustMap(() =>
        this.service.batchProgress(id ?? this.batchJob()?.id).pipe(catchError(() => {
          this.progressLoading.set(false);
          this.progressError.set(true);
          return of(undefined);
        }))))
        : of(undefined)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(progress => {
      if (progress === undefined) return;
      this.progressLoading.set(false);
      this.progressError.set(false);
      const previous = this.batchJob();
      this.batchJob.set(progress);
      if (previous && progress && previous.published !== progress.published) this.retry();
    });
    this.requests.pipe(
      switchMap(({ page, size, query, source, priced, supplierId, categoryId, sort }) => {
        const options: CatalogQueryOptions = {
          ...(this.orderSelection() && { orderSelection: true }),
          ...(supplierId !== null && { supplierId }),
          ...(categoryId !== null && { categoryId }),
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
        this.syncBatchItems(result.items);
        this.saveState();
      }
      this.error.set(result === null);
      this.loading.set(false);
    });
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
    this.categories.findAll().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.categoriesLoading.set(false))).subscribe({
      next: categories => this.categoriesList.set(categories),
      error: () => this.categoriesError.set(true),
    });
  }

  loadSuppliers(): void {
    if (this.suppliersLoading()) return;
    this.suppliersLoading.set(true);
    this.supplierError.set(false);
    this.suppliers.findAll().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.suppliersLoading.set(false))).subscribe({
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
    this.clearBatchSelection();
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
    this.clearBatchSelection();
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
    this.clearBatchSelection();
    this.load(0);
  }

  changePricingFilter(priced: CatalogPricingFilter): void {
    this.priced.set(priced);
    this.clearBatchSelection();
    this.load(0);
  }

  closePricing(): void {
    this.pricingProduct.set(null);
    this.pricingToPublish.set(false);
    this.pricingToOwnSite.set(false);
  }

  pricingSaved(): void {
    const product = this.pricingProduct();
    const shouldPublishStore = this.pricingToPublish();
    const shouldPublishOwnSite = this.pricingToOwnSite();
    this.closePricing();
    this.messages.add({ severity: 'success', summary: 'Precificação salva' });
    if (shouldPublishOwnSite && product) {
      this.executePublishOnOwnSite(product, false);
      return;
    }
    if (shouldPublishStore && product) {
      this.executePublishInStore(product, false);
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

  toggleBatchSelection(ids: number[], selected: boolean): void {
    this.batchSelection.update(current => {
      const next = new Set(current);
      ids.forEach(id => selected ? next.add(id) : next.delete(id));
      return next;
    });
  }

  pageSelected(): boolean {
    const products = this.results()?.items ?? [];
    return products.length > 0 && products.every(product => this.batchSelection().has(product.id));
  }

  togglePageSelection(checked: boolean): void {
    this.toggleBatchSelection((this.results()?.items ?? []).map(product => product.id), checked);
  }

  clearBatchSelection(): void {
    this.batchSelection.set(new Set());
  }

  addSelectedToBatch(): void {
    const selectedIds = this.batchSelection();
    if (!selectedIds.size) return;
    const currentItems = this.results()?.items ?? [];
    const toAdd = currentItems.filter(item => selectedIds.has(item.id));
    if (!toAdd.length) return;
    this.batchItems.update(existing => {
      const seen = new Set(existing.map(item => item.id));
      const next = [...existing];
      toAdd.forEach(item => {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          next.push(item);
        }
      });
      return next;
    });
    this.clearBatchSelection();
  }

  openBatchModal(): void {
    this.batchModalVisible.set(true);
  }

  closeBatchModal(): void {
    this.batchModalVisible.set(false);
  }

  removeFromBatch(productId: number): void {
    this.batchItems.update(items => items.filter(item => item.id !== productId));
  }

  clearBatch(): void {
    this.batchItems.set([]);
  }

  previewBatchFromModal(operation?: BatchOperation): void {
    const ids = this.batchItems().map(item => item.id);
    if (!ids.length) return;
    this.batchMarkup.set(null);
    const request = operation ? this.service.batchPreview(ids, undefined, operation) : this.service.batchPreview(ids);
    this.runBatch('preview', request, data => this.batchPublicationPreview.set({ ids, data, operation }));
  }

  private syncBatchItems(items: CatalogProduct[]): void {
    const byId = new Map(items.map(item => [item.id, item]));
    this.batchItems.update(current => current.map(item => byId.get(item.id) ?? item));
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
        selection: [...this.batchSelection()],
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
      if (state.source !== undefined) this.source.set(state.source);
      if (state.priced !== undefined) this.priced.set(state.priced);
      if (state.sort !== undefined) this.sort.set(state.sort);
      if (Array.isArray(state.selection)) this.batchSelection.set(new Set(state.selection));
      return typeof state.page === 'number' && state.page >= 0 ? state.page : 0;
    } catch {
      return 0;
    }
  }

  selectFiltered(): void {
    this.runBatch('selection', this.service.batchSelection(this.appliedSearch, this.source(), this.priced(),
      this.supplierId(), this.categoryId()), ids => this.batchSelection.set(new Set(ids)));
  }

  previewBatch(operation?: BatchOperation): void {
    const ids = [...this.batchSelection()];
    this.batchMarkup.set(null);
    const request = operation ? this.service.batchPreview(ids, undefined, operation) : this.service.batchPreview(ids);
    this.runBatch('preview', request, data => this.batchPublicationPreview.set({ ids, data, operation }));
  }

  setBatchMarkup(markup: number | null): void {
    this.batchMarkup.set(markup);
    this.batchPublicationPreview.update(preview => preview ? { ...preview, markup: undefined } : null);
  }

  calculateBatchPrices(): void {
    const preview = this.batchPublicationPreview();
    const markup = this.batchMarkup();
    if (!preview || markup === null || this.markupError()) return;
    this.runBatch('prices', this.service.batchPreview(preview.ids, markup),
      data => this.batchPublicationPreview.set({ ids: preview.ids, data, markup }));
  }

  confirmBatch(): void {
    const preview = this.batchPublicationPreview();
    if (!preview?.data.eligible || (preview.data.unpriced > 0 && preview.markup === undefined)) return;
    const request = preview.operation
      ? this.service.startBatch(preview.ids, undefined, preview.operation)
      : this.service.startBatch(preview.ids, preview.markup);
    this.runBatch('confirm', request, progress => {
      this.batchPublicationPreview.set(null);
      this.batchJob.set(progress);
      this.messages.add({ severity: 'success', summary: 'Lote iniciado', detail: 'Acompanhe o processamento no histórico de lotes.' });
      this.retry();
      this.showBatch();
    });
  }

  showBatch(): void {
    this.batchVisible.set(true);
    this.progressLoading.set(!this.batchJob());
    this.progressError.set(false);
    this.trackedBatch.next(this.batchJob()?.id);
    if (this.historyLoading()) return;
    this.historyLoading.set(true);
    this.historyError.set(false);
    this.service.batchHistory().pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.historyLoading.set(false))).subscribe({
      next: history => this.batchHistory.set(history),
      error: () => this.historyError.set(true),
    });
  }

  viewBatch(id: number): void {
    this.progressLoading.set(true);
    this.progressError.set(false);
    this.batchJob.set(null);
    this.trackedBatch.next(id);
  }

  closeBatch(): void {
    this.batchVisible.set(false);
    this.trackedBatch.next(null);
    this.batchJob.set(null);
  }

  controlBatch(action: string): void {
    const job = this.batchJob();
    if (job) this.runBatch(action, this.service.controlBatch(job.id, action), progress => this.batchJob.set(progress));
  }

  private runBatch<T>(action: string, request: Observable<T>, next: (result: T) => void): void {
    if (this.batchBusy()) return;
    this.batchAction.set(action);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.batchAction.set(null))).subscribe({
      next,
      error: error => {
        this.messages.add({ severity: 'error', summary: 'A operação em lote falhou',
          detail: error.error?.messages?.[0] ?? error.error?.detail ?? 'Tente novamente.' });
      },
    });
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

  publicationLabel(product: CatalogProduct): string {
    return this.publicationLabels[product.publicationStatus ?? 'NOT_PUBLISHED'];
  }

  canPriceAndPublish(product: CatalogProduct): boolean {
    return product.active
      && product.source === 'XBZ'
      && !!product.publicationBlockReason?.startsWith('Informe o preço de venda');
  }

  publishInStore(product: CatalogProduct, withdraw = false): void {
    if (!this.isAdmin() || this.orderSelection() || this.publishing() !== null) return;
    if (!withdraw && this.canPriceAndPublish(product)) {
      this.pricingToPublish.set(true);
      this.pricingProduct.set(product);
      return;
    }
    if (!withdraw && (!product.active || product.publicationBlockReason)) return;

    this.confirmation.confirm({
      header: withdraw ? 'Retirar da Loja Integrada' : 'Publicar na Loja Integrada',
      message: withdraw ? 'Retirar ' + product.reference + ' da loja?' : 'Publicar ' + product.reference + ' na loja?',
      acceptLabel: withdraw ? 'Retirar' : 'Publicar',
      rejectLabel: 'Cancelar',
      accept: () => this.executePublishInStore(product, withdraw),
    });
  }

  private executePublishInStore(product: CatalogProduct, withdraw: boolean): void {
    if (this.publishing() !== null) return;
    this.withdrawing.set(withdraw);
    this.publishing.set(product.id);
    this.service.publishInStore(product.id, withdraw)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.publishing.set(null)))
      .subscribe({
        next: result => {
          this.messages.add({ severity: 'success', summary: withdraw ? 'Produto retirado' : 'Produto publicado' });
          for (const warning of result?.warnings ?? []) {
            this.messages.add({ severity: 'warn', summary: 'Imagens na Loja Integrada', detail: warning, sticky: true });
          }
          this.load(this.currentPage);
        },
        error: error => {
          this.messages.add({ severity: 'error', summary: 'Loja Integrada',
            detail: error.error?.messages?.[0] ?? 'Não foi possível concluir a operação.' });
          this.load(this.currentPage);
        },
      });
  }

  publishOnOwnSite(product: CatalogProduct): void {
    const withdraw = Boolean(product.ownSitePublished);
    if (!this.isAdmin() || this.orderSelection() || this.ownSitePublishing() !== null) return;
    if (!withdraw) {
      if (!product.active) return;
      this.pricingToPublish.set(false);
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
      this.router.navigate(['/products', product.id, 'edit']);
    }
  }

  deactivate(product: CatalogProduct): void {
    if (!this.canManage(product) || this.deactivating() !== null) {
      return;
    }
    this.confirmation.confirm({
      header: 'Desativar produto',
      message: 'O produto deixará de ser oferecido em novos pedidos, mas continuará consultável no catálogo.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desativar',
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
      supplierId: this.supplierId(), categoryId: this.categoryId(), sort: this.sort() });
  }
}
