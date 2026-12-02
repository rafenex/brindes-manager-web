import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Subject, tap } from 'rxjs';
import { XbzQuota } from '../../suppliers/services/xbz-settings.service';

export type CatalogSource = 'MANUAL' | 'XBZ' | '';

export interface CatalogSyncSummary {
  completedAt: string;
  productCount: number;
  unconfirmedVariantCount: number;
}

export interface CatalogVariant {
  id: number;
  externalCode: string | null;
  reference: string | null;
  name: string | null;
  description: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  sourceCategory: string | null;
  sourceSubcategory: string | null;
  imageUrl: string | null;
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

export interface CatalogProduct {
  id: number;
  source: 'MANUAL' | 'XBZ';
  reference: string;
  name: string | null;
  description: string | null;
  active: boolean;
  categoryName: string | null;
  marginPercent: number | null;
  variants: CatalogVariant[];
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

  query(page: number, size: number, q = '', source: CatalogSource = '') {
    return this.http.get<CatalogPage>('/api/catalog', {
      params: source ? { page, size, q, source } : { page, size, q },
    });
  }

  sync(supplierId: string) {
    return this.http.post<CatalogSyncResult>(
      `/api/suppliers/${encodeURIComponent(supplierId)}/xbz/catalog/sync`, null)
      .pipe(tap(() => this.syncCompleted.next()));
  }
}
