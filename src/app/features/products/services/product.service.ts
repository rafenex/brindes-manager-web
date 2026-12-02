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
  createdAt: string;
  updatedAt: string;
}

export interface ProductRequest {
  reference: string;
  name: string;
  description: string;
  basePrice: number;
  categoryId: number;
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

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly apiUrl = '/api/products';

  constructor(private readonly http: HttpClient) {}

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
