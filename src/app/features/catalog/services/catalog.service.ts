import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Subject, tap } from 'rxjs';
import type { XbzQuota } from '../../integrations/xbz/xbz-settings.service';

export type CatalogSource = 'MANUAL' | 'XBZ' | '';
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

export interface CatalogLinkedCompany {
  id: number;
  name: string;
  code: string | null;
  published: boolean;
}

export interface CatalogProduct {
  id: number;
  source: 'MANUAL' | 'XBZ';
  reference: string;
  name: string | null;
  description: string | null;
  active: boolean;
  categoryId: number | null;
  categoryName: string | null;
  markupPercent: number | null;
  imageUrls?: string[] | null;
  variants: CatalogVariant[];
  ownSitePublished?: boolean;
  sharingScope?: 'EXCLUSIVE' | 'SHARED';
  shared?: boolean;
  linkedCompanies?: CatalogLinkedCompany[];
  canEditCore?: boolean;
}

export type CatalogSortField = 'product' | 'originPrice' | 'salePrice' | 'stock';
export type CatalogSortDirection = 'asc' | 'desc';

export interface CatalogQueryOptions {
  orderSelection?: boolean;
  supplierId?: number | null;
  categoryId?: number | null;
  companyId?: number | null;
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

@Injectable({ providedIn: 'root' })
export class CatalogService {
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
        ...(options?.companyId != null && { companyId: options.companyId }),
        ...(options?.sort && { sort: options.sort }),
        ...(options?.direction && { direction: options.direction }),
      },
    });
  }

  publishOnOwnSite(id: number, withdraw: boolean, options?: { updatePrice?: boolean; salePrice?: number | null }) {
    const action = withdraw ? 'retirar' : 'publicar';
    return this.http.post<{ productId: number; ownSitePublished: boolean; ownSitePublishedAt: string | null }>(
      `/api/catalog/${id}/site-proprio/${action}`, withdraw ? null : (options ?? null));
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
