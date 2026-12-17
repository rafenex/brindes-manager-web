import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CatalogSyncSummary } from '../../catalog/services/catalog.service';

export interface XbzQuota {
  used: number;
  remaining: number;
  limit: number;
}

export interface XbzStatus {
  supplierId: number | null;
  settings: {
    authenticationCnpj: string | null;
    hasToken: boolean;
    updatedAt: string | null;
    quota: XbzQuota;
    managedByServer?: boolean;
    configurationIncomplete?: boolean;
    configurationMessage?: string | null;
  } | null;
  lastSync: CatalogSyncSummary | null;
  lastOperation: { outcome: string; at: string } | null;
}

@Injectable({ providedIn: 'root' })
export class XbzSettingsService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/integrations/xbz';

  read() {
    return this.http.get<XbzStatus>(this.url);
  }

  remove() {
    return this.http.delete<void>(this.url);
  }

  save(authenticationCnpj: string, token: string) {
    return this.http.put<XbzStatus>(this.url, { authenticationCnpj, token });
  }
}
