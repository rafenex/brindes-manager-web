import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface XbzQuota {
  used: number;
  remaining: number;
  limit: number;
}

export interface XbzSettings {
  authenticationCnpj: string | null;
  hasToken: boolean;
  quota: XbzQuota;
}

export type XbzOutcome = 'CONNECTED' | 'AUTHENTICATION_REJECTED' | 'ACCESS_DENIED_OR_QUOTA'
  | 'PROVIDER_ERROR' | 'COMMUNICATION_ERROR';

@Injectable({ providedIn: 'root' })
export class XbzSettingsService {
  private readonly http = inject(HttpClient);

  read(id: string) {
    return this.http.get<XbzSettings>(this.url(id));
  }

  save(id: string, authenticationCnpj: string, token: string) {
    return this.http.put<XbzSettings>(this.url(id), { authenticationCnpj, token });
  }

  test(id: string) {
    return this.http.post<{ outcome: XbzOutcome; quota: XbzQuota }>(this.url(id) + '/test', null);
  }

  private url(id: string): string {
    return `/api/suppliers/${encodeURIComponent(id)}/xbz`;
  }
}
