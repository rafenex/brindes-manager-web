import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Subject, tap } from 'rxjs';
import type { XbzQuota } from '../../integrations/xbz/xbz-settings.service';

export type CatalogSource = 'MANUAL' | 'XBZ' | 'LOJA_INTEGRADA' | '';
export type CatalogPricingFilter = '' | 'true' | 'false';

export interface PricingVariant {
  id: number;
  name: string | null;
  reference: string;
  sourcePrice: number | null;
  salePrice: number | null;
}

export interface CatalogPricing {
  version: string;
  markupPercent: number | null;
  variants: PricingVariant[];
}

export type PricingInput = { markupPercent: number } | { variantId: number; salePrice: number };

export interface CatalogSyncSummary {
  completedAt: string;
  productCount: number;
  unconfirmedVariantCount: number;
  catalogProductCount: number;
  notReceivedProductCount: number;
}

export interface CatalogVariant {
  id: number;
  reference: string | null;
  name: string | null;
  description: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  sourceCategory: string | null;
  imageUrl: string | null;
  imageUrls?: string[] | null;
  size?: string | null;
  height: number | null;
  width: number | null;
  depth: number | null;
  active: boolean;
  sourcePrice: number | null;
  salePrice: number | null;
  stockQuantity: number | null;
  lastKnownStock?: number | null;
  available: boolean | null;
  confirmationStatus: 'PRESENT' | 'UNCONFIRMED' | 'CONFIRMED_ABSENT';
  supplierName: string | null;
}

export type PublicationState = 'NOT_PUBLISHED' | 'PUBLISHED' | 'WITHDRAWN' | 'FAILED';

export interface CatalogProduct {
  id: number;
  source: 'MANUAL' | 'XBZ' | 'LOJA_INTEGRADA';
  reference: string;
  name: string | null;
  description: string | null;
  active: boolean;
  categoryId: number | null;
  categoryName: string | null;
  markupPercent: number | null;
  imageUrls?: string[] | null;
  variants: CatalogVariant[];
  publicationStatus?: PublicationState;
  publicationError?: string | null;
  publicationBlockReason?: string | null;
  canWithdraw?: boolean;
  ownSitePublished?: boolean;
}

export type CatalogSortField = 'product' | 'originPrice' | 'salePrice' | 'stock';
export type CatalogSortDirection = 'asc' | 'desc';

export interface CatalogQueryOptions {
  orderSelection?: boolean;
  supplierId?: number | null;
  categoryId?: number | null;
  sort?: CatalogSortField;
  direction?: CatalogSortDirection;
}

export interface CatalogPage {
  items: CatalogProduct[];
  page: number;
  size: number;
  totalItems: number;
  lastSync: CatalogSyncSummary | null;
}

export interface CatalogSyncResult {
  lastSync: CatalogSyncSummary;
  quota: XbzQuota;
}

export type BatchOperation = 'PUBLISH' | 'UPDATE' | 'WITHDRAW';

export interface BatchPreview {
  unconfirmedStock?: { productId: number; reference: string }[];
  products?: { productId: number; reference: string }[];
  total: number;
  eligible: number;
  alreadyPublished: number;
  invalid: number;
  unpriced: number;
  prices: { productId: number; reference: string; salePrice: number }[];
  issues: BatchIssue[];
}

export interface BatchIssue { productId: number; reference: string; reason: string }
export interface BatchHistory { id: number; state: BatchProgress['state']; createdAt: string; operation?: BatchOperation }

export interface BatchProgress {
  operation?: BatchOperation;
  id: number;
  state: 'ACTIVE' | 'PAUSED' | 'CANCELED' | 'DONE';
  total: number;
  pending: number;
  published: number;
  skipped: number;
  failed: number;
  canceled: number;
  issues: BatchIssue[];
  warnings?: BatchIssue[];
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly batch = '/api/catalog/batch';
  private readonly http = inject(HttpClient);
  private readonly syncCompleted = new Subject<void>();
  readonly synced$ = this.syncCompleted.asObservable();

  query(page: number, size: number, q = '', source: CatalogSource = '', priced: CatalogPricingFilter = '',
    options?: CatalogQueryOptions) {
    const orderSelection = options?.orderSelection ?? false;
    return this.http.get<CatalogPage>('/api/catalog', {
      params: {
        page,
        size,
        q,
        ...(source && { source }),
        ...(priced && { priced }),
        ...(orderSelection && { orderSelection: true }),
        ...(options?.supplierId != null && { supplierId: options.supplierId }),
        ...(options?.categoryId != null && { categoryId: options.categoryId }),
        ...(options?.sort && { sort: options.sort }),
        ...(options?.direction && { direction: options.direction }),
      },
    });
  }

  publishInStore(id: number, withdraw: boolean) {
    const action = withdraw ? 'retirar' : 'publicar';
    return this.http.post<{ warnings?: string[] } | null>(`/api/catalog/${id}/loja-integrada/${action}`, null);
  }

  publishOnOwnSite(id: number, withdraw: boolean, options?: { updatePrice?: boolean; salePrice?: number | null }) {
    const action = withdraw ? 'retirar' : 'publicar';
    return this.http.post<{ productId: number; ownSitePublished: boolean; ownSitePublishedAt: string | null }>(
      `/api/catalog/${id}/site-proprio/${action}`, withdraw ? null : (options ?? null));
  }

  batchSelection(q: string, source: CatalogSource, priced: CatalogPricingFilter,
    supplierId: number | null, categoryId: number | null) {
    return this.http.get<number[]>(this.batch + '/selection', {
      params: { q, ...(source && { source }), ...(priced && { priced }),
        ...(supplierId !== null && { supplierId }), ...(categoryId !== null && { categoryId }) },
    });
  }

  batchHistory() {
    return this.http.get<BatchHistory[]>(this.batch + '/jobs');
  }

  batchPreview(ids: number[], markupPercent?: number, operation?: BatchOperation) {
    return this.http.post<BatchPreview>(this.batch + (operation ? '/preview/' + operation : '/preview'), { ids, markupPercent });
  }

  startBatch(ids: number[], markupPercent?: number, operation?: BatchOperation) {
    return this.http.post<BatchProgress>(this.batch + (operation ? '/jobs/start/' + operation : '/jobs'), { ids, markupPercent });
  }

  batchProgress(id?: number) {
    return this.http.get<BatchProgress | null>(this.batch + '/jobs/' + (id ?? 'latest'));
  }

  controlBatch(id: number, action: string) {
    return this.http.post<BatchProgress>(this.batch + '/jobs/' + id + '/' + action, null);
  }

  pricing(id: number) {
    return this.http.get<CatalogPricing>(`/api/catalog/${id}/pricing`);
  }

  previewPricing(id: number, version: string, input: PricingInput) {
    return this.http.post<CatalogPricing>(`/api/catalog/${id}/pricing`, { version, ...input });
  }

  savePricing(id: number, version: string, input: PricingInput) {
    return this.http.put<CatalogPricing>(`/api/catalog/${id}/pricing`, { version, ...input });
  }

  sync(supplierId: string) {
    return this.http.post<CatalogSyncResult>(
      `/api/suppliers/${encodeURIComponent(supplierId)}/xbz/catalog/sync`, null)
      .pipe(tap(() => this.syncCompleted.next()));
  }
}
