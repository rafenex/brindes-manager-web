import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface MySiteAppearance {
  companyName: string;
  publicDomain: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  tagline: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  businessHours: string | null;
  whatsapp: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
}

export interface MySiteBanner {
  id?: number | null;
  imageUrl: string;
  title: string | null;
  linkUrl: string | null;
  sortOrder: number;
  active: boolean;
}

export interface MySiteCategoryHighlight {
  id: number;
  name: string;
  imageUrl: string | null;
  publishedProductCount: number;
  featured: boolean;
  sortOrder: number;
}

export interface MySiteProductHighlight {
  productId: number;
  reference: string;
  name: string;
  categoryName: string | null;
  imageUrl: string | null;
  featured: boolean;
  featuredOrder: number;
}

export interface MySiteConfigResponse {
  appearance: MySiteAppearance;
  banners: MySiteBanner[];
  categories: MySiteCategoryHighlight[];
  products: MySiteProductHighlight[];
}

export interface UpdateMySiteAppearanceRequest {
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  tagline: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  businessHours: string | null;
  whatsapp: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
}

export interface HighlightOrderInput {
  id: number;
  featured: boolean;
  sortOrder: number;
}

@Injectable({ providedIn: 'root' })
export class MySiteService {
  private readonly apiUrl = '/api/my-site';

  constructor(private readonly http: HttpClient) {}

  getConfig(): Observable<MySiteConfigResponse> {
    return this.http.get<MySiteConfigResponse>(this.apiUrl);
  }

  updateAppearance(payload: UpdateMySiteAppearanceRequest): Observable<MySiteAppearance> {
    return this.http.put<MySiteAppearance>(`${this.apiUrl}/appearance`, payload);
  }

  updateBanners(banners: Array<{ imageUrl: string; title: string | null; linkUrl: string | null; active: boolean }>): Observable<MySiteBanner[]> {
    return this.http.put<MySiteBanner[]>(`${this.apiUrl}/banners`, { banners });
  }

  updateHighlights(categories: HighlightOrderInput[], products: HighlightOrderInput[]): Observable<MySiteConfigResponse> {
    return this.http.put<MySiteConfigResponse>(`${this.apiUrl}/highlights`, { categories, products });
  }
}
