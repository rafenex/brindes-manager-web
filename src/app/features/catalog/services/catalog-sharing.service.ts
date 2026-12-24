import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export type CategoryStrategy = 'MATCH_OR_CREATE' | 'FIXED_CATEGORY';

export interface ShareCompanySummary {
  id: number;
  name: string;
  code: string | null;
}

export interface ProductCompanyLink {
  companyId: number;
  companyName: string;
  companyCode: string | null;
  active: boolean;
  ownSitePublished: boolean;
  grantedAt: string | null;
}

export interface ProductSharesResponse {
  productId: number;
  source: 'MANUAL' | 'XBZ';
  sharingScope: 'EXCLUSIVE' | 'SHARED';
  ownerCompanyId: number | null;
  links: ProductCompanyLink[];
}

export interface ShareTargetRequest {
  companyId: number;
  supplierId?: number | null;
  newSupplierName?: string | null;
  categoryStrategy: CategoryStrategy;
  targetCategoryId?: number | null;
}

export interface ShareProductsRequest {
  sourceCompanyId: number;
  productIds: number[];
  promoteCuratedContent?: boolean;
  copySourcePrice: boolean;
  copySalePrice: boolean;
  copyMarkup: boolean;
  targets: ShareTargetRequest[];
}

export interface ShareItemResult {
  productId: number;
  productReference: string | null;
  productName: string | null;
  targetCompanyId: number;
  targetCompanyName: string | null;
  status: 'SHARED' | 'IGNORED' | 'ERROR';
  message: string;
}

export interface ShareProductsResult {
  sourceCompanyId: number;
  sourceCompanyName: string;
  sharedCount: number;
  ignoredCount: number;
  errorCount: number;
  items: ShareItemResult[];
}

export interface UnlinkProductsRequest {
  productIds: number[];
  targetCompanyIds: number[];
}

export interface UnlinkItemResult {
  productId: number;
  targetCompanyId: number;
  status: 'UNLINKED' | 'IGNORED' | 'ERROR';
  message: string;
}

export interface UnlinkProductsResult {
  unlinkedCount: number;
  ignoredCount: number;
  errorCount: number;
  items: UnlinkItemResult[];
}

@Injectable({ providedIn: 'root' })
export class CatalogSharingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/catalog/shares';

  listCompanies() {
    return this.http.get<ShareCompanySummary[]>(`${this.baseUrl}/companies`);
  }

  getProductShares(productId: number) {
    return this.http.get<ProductSharesResponse>(`${this.baseUrl}/${productId}`);
  }

  share(request: ShareProductsRequest) {
    return this.http.post<ShareProductsResult>(this.baseUrl, request);
  }

  unlink(request: UnlinkProductsRequest) {
    return this.http.post<UnlinkProductsResult>(`${this.baseUrl}/unlink`, request);
  }

  deleteCentralProduct(productId: number) {
    return this.http.delete<void>(`${this.baseUrl}/central/${productId}`);
  }
}
