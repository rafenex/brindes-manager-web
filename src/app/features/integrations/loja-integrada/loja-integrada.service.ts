import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface LojaIntegradaStatus {
  configured: boolean;
  expiresOn: string | null;
  validity: 'NOT_CONFIGURED' | 'UNKNOWN' | 'WITHIN_DATE' | 'EXPIRED';
  lastTest: 'CONNECTED' | 'REJECTED' | 'RATE_LIMITED' | 'UNAVAILABLE' | null;
  lastTestAt: string | null;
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

  test() {
    return this.http.post<LojaIntegradaStatus>(this.url + '/test', null);
  }
}
