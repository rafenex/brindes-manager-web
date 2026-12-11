import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface LojaIntegradaImportSummary {
  importedAt: string;
  importedProducts: number;
  importedVariants: number;
  skipped: number;
}

export interface LojaIntegradaImportResult {
  importedAt: string;
  importedProducts: number;
  importedVariants: number;
  createdCategories: number;
  skippedExisting: number;
  skippedConflicts: number;
  skippedInvalid: number;
}

export interface LojaIntegradaStatus {
  configured: boolean;
  expiresOn: string | null;
  validity: 'NOT_CONFIGURED' | 'UNKNOWN' | 'WITHIN_DATE' | 'EXPIRED';
  lastTest: 'CONNECTED' | 'REJECTED' | 'RATE_LIMITED' | 'UNAVAILABLE' | 'INVALID_RESPONSE' | null;
  lastTestAt: string | null;
  lastConfiguredAt?: string | null;
  lastImport?: LojaIntegradaImportSummary | null;
  managedByServer?: boolean;
  configurationIncomplete?: boolean;
  configurationMessage?: string | null;
}

@Injectable({ providedIn: 'root' })
export class LojaIntegradaService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/integrations/loja-integrada';

  read() {
    return this.http.get<LojaIntegradaStatus>(this.url);
  }

  save(token: string | null, expiresOn: string | null) {
    return this.http.put<LojaIntegradaStatus>(this.url, { token, expiresOn });
  }

  remove() {
    return this.http.delete<void>(this.url);
  }

  testConnection() {
    return this.http.post<LojaIntegradaStatus>(`${this.url}/test`, null);
  }

  importProducts(supplierId: number) {
    return this.http.post<LojaIntegradaImportResult>(`${this.url}/import`, { supplierId });
  }

}
