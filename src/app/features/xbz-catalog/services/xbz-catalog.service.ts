import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { XbzQuota } from '../../suppliers/services/xbz-settings.service';

export interface XbzSyncSummary {
  completedAt: string;
  productCount: number;
  unconfirmedVariantCount: number;
}

export interface XbzCatalogVariant {
  codigoXbz: string;
  name: string | null;
  description: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  category: string | null;
  subcategory: string | null;
  imageUrl: string | null;
  height: number | null;
  width: number | null;
  depth: number | null;
  confirmationStatus: 'PRESENT' | 'UNCONFIRMED' | 'CONFIRMED_ABSENT';
  available: boolean | null;
  stockQuantity: number | null;
  sourcePrice: number | null;
}

export interface XbzCatalogProduct {
  codigoAmigavel: string;
  name: string;
  variants: XbzCatalogVariant[];
}

export interface XbzCatalogPage {
  items: XbzCatalogProduct[];
  page: number;
  size: number;
  totalItems: number;
  lastSync: XbzSyncSummary | null;
}

@Injectable({ providedIn: 'root' })
export class XbzCatalogService {
  private readonly http = inject(HttpClient);

  sync(id: string) {
    return this.http.post<{ lastSync: XbzSyncSummary; quota: XbzQuota }>(
      `/api/suppliers/${encodeURIComponent(id)}/xbz/catalog/sync`, null);
  }

  query(page: number, size: number, q = '') {
    return this.http.get<XbzCatalogPage>('/api/xbz/catalog', { params: { page, size, q } });
  }
}
