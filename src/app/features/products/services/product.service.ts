import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Product {
  id: number;
  reference: string;
  name: string;
  description: string | null;
  basePrice: number | null;
  active: boolean;
  categoryId: number | null;
  categoryName: string | null;
  source: 'MANUAL' | 'XBZ';
  supplierId: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRequest {
  reference: string;
  name: string;
  description: string;
  basePrice: number;
  categoryId: number;
  supplierId: number;
}

export interface ProductDropdown {
  id: number;
  reference: string;
  name: string;
  basePrice: number;
  active: boolean;
}

export type CreateProductRequest = Omit<ProductRequest, 'categoryId'> & (
  | { categoryId: number; newCategoryName?: never }
  | { categoryId?: never; newCategoryName: string }
);

export interface EditorVariant {
  id?: number;
  commercialName?: string | null;
  reference: string | null;
  color: string | null;
  size: string | null;
  stock: number | null;
  imageUrls: string[];
  integrated?: boolean;
  sourcePrice?: number | null;
}

export interface EditorRequest {
  reference: string;
  name: string;
  description: string | null;
  categoryId: number | null;
  supplierId: number | null;
  newCategoryName?: string;
  salePrice: number | null;
  sourcePrice?: number | null;
  imageUrls: string[];
  simpleVariantId?: number;
  revision?: string;
  simpleStock: number | null;
  variants: EditorVariant[];
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoSlug?: string | null;
  seoTitleCustom?: boolean;
  seoDescriptionCustom?: boolean;
  seoSlugCustom?: boolean;
  editTarget?: 'LOCAL' | 'CORE';
}

export interface EditorProduct extends Omit<EditorRequest, 'simpleStock'> {
  id: number;
  source: 'MANUAL' | 'XBZ';
  simpleVariant: EditorVariant | null;
  revision: string;
  markupPercent?: number | null;
  seoSlugLocked?: boolean;
  sharingScope?: 'EXCLUSIVE' | 'SHARED';
  shared?: boolean;
  canEditCore?: boolean;
}

export interface SeoSuggestRequest {
  productId?: number | null;
  reference: string;
  name: string;
  description?: string | null;
  categoryId?: number | null;
  newCategoryName?: string | null;
  colors?: string[];
}

export interface SeoSuggestion {
  seoTitle: string;
  seoDescription: string;
  seoSlug: string;
}

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly apiUrl = '/api/products';

  constructor(private readonly http: HttpClient) {}

  editor(id: number, companyId?: number | null): Observable<EditorProduct> {
    if (companyId != null) {
      return this.http.get<EditorProduct>(`${this.apiUrl}/editor/${id}`, { params: { companyId } });
    }
    return this.http.get<EditorProduct>(`${this.apiUrl}/editor/${id}`);
  }

  saveEditor(request: EditorRequest, id: number | null, companyId?: number | null): Observable<EditorProduct> {
    if (id === null) {
      return this.http.post<EditorProduct>(`${this.apiUrl}/editor`, request);
    }
    if (companyId != null) {
      return this.http.put<EditorProduct>(`${this.apiUrl}/editor/${id}`, request, { params: { companyId } });
    }
    return this.http.put<EditorProduct>(`${this.apiUrl}/editor/${id}`, request);
  }

  suggestSeo(request: SeoSuggestRequest): Observable<SeoSuggestion> {
    return this.http.post<SeoSuggestion>(`${this.apiUrl}/seo/suggest`, request);
  }

  findAll(categoryId?: number): Observable<Product[]> {
    if (categoryId) {
      return this.http.get<Product[]>(this.apiUrl, {
        params: {
          categoryId,
        },
      });
    }

    return this.http.get<Product[]>(this.apiUrl);
  }

  findById(id: number): Observable<Product> {
    return this.http.get<Product>(`${this.apiUrl}/${id}`);
  }

  create(request: CreateProductRequest): Observable<Product> {
    return this.http.post<Product>(this.apiUrl, request);
  }

  update(id: number, request: ProductRequest): Observable<Product> {
    return this.http.put<Product>(`${this.apiUrl}/${id}`, request);
  }

  updateCategory(id: number, categoryId: number | null): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/${id}/category`, { categoryId });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  findAllDropdown(): Observable<ProductDropdown[]> {
    return this.http.get<ProductDropdown[]>(`${this.apiUrl}/dropdown`);
  }
}
