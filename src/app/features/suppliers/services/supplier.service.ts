import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export type SupplierIntegrationType = 'MANUAL' | 'XBZ';

export interface Supplier {
  id: number;
  name: string;
  cnpj: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  notes: string | null;
  integrationType: SupplierIntegrationType;
  active: boolean;
  hasProducts: boolean;
  createdAt: string;
  updatedAt: string | null;
}

export type SupplierRequest = Pick<Supplier,
  'name' | 'cnpj' | 'phone' | 'email' | 'website' | 'notes' | 'integrationType'>;

@Injectable({ providedIn: 'root' })
export class SupplierService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/suppliers';

  findAll(companyId?: number | null) {
    if (companyId != null) {
      return this.http.get<Supplier[]>(this.url, { params: { companyId } });
    }
    return this.http.get<Supplier[]>(this.url);
  }

  findById(id: string) {
    return this.http.get<Supplier>(`${this.url}/${encodeURIComponent(id)}`);
  }

  create(request: SupplierRequest) {
    return this.http.post<Supplier>(this.url, request);
  }

  update(id: string, request: SupplierRequest) {
    return this.http.put<Supplier>(`${this.url}/${encodeURIComponent(id)}`, request);
  }

  updateStatus(id: number, active: boolean) {
    return this.http.patch<Supplier>(`${this.url}/${id}/status`, { active });
  }

  errorMessage(error: HttpErrorResponse, fallback: string): string {
    if ((error.status === 400 || error.status === 409) && Array.isArray(error.error?.messages)) {
      return error.error.messages.join(' ') || fallback;
    }
    return fallback;
  }
}
