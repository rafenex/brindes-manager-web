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
  marginPercent: number | null;
  variants: PricingVariant[];
}

export type PricingInput = { marginPercent: number } | { variantId: number; salePrice: number };

export interface CatalogSyncSummary {
  completedAt: string;
  productCount: number;
  unconfirmedVariantCount: number;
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
  marginPercent: number | null;
  imageUrls?: string[] | null;
  variants: CatalogVariant[];
  publicationStatus?: PublicationState;
  publicationError?: string | null;
  publicationBlockReason?: string | null;
  canWithdraw?: boolean;
}

export interface CatalogQueryOptions {
  orderSelection?: boolean;
  supplierId?: number | null;
  categoryId?: number | null;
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
      },
    });
  }

  publishInStore(id: number, withdraw: boolean) {
    const action = withdraw ? 'retirar' : 'publicar';
    return this.http.post<unknown>(`/api/catalog/${id}/loja-integrada/${action}`, null);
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
