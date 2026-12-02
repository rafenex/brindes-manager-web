import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { XbzSettingsPanel } from './xbz-settings';

describe('XbzSettingsPanel', () => {
  const path = '/api/suppliers/42/xbz';
  const settings = {
    authenticationCnpj: '00000000000001', hasToken: true, quota: { used: 23, remaining: 1, limit: 24 },
  };

  function start() {
    TestBed.configureTestingModule({
      imports: [XbzSettingsPanel],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(XbzSettingsPanel);
    fixture.componentRef.setInput('supplierId', '42');
    fixture.detectChanges();
    return { fixture, panel: fixture.componentInstance, http: TestBed.inject(HttpTestingController) };
  }

  it('saves initial credentials without running the test, then clears the token field', () => {
    const { fixture, panel, http } = start();
    http.expectOne({ method: 'GET', url: path }).flush({
      authenticationCnpj: null, hasToken: false, quota: { used: 0, remaining: 24, limit: 24 },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Requisições restantes: 24');
    panel.save();
    http.expectNone(path);
    panel.form.setValue({ authenticationCnpj: settings.authenticationCnpj, token: 'fake-token' });
    panel.save();
    const put = http.expectOne({ method: 'PUT', url: path });
    expect(put.request.body.token).toBe('fake-token');
    put.flush(settings);
    expect(panel.form.controls.token.value).toBe('');
    http.expectNone(path + '/test');
    http.verify();
  });

  it('uses saved credentials on the server and refreshes the quota after external 403 and local 429', () => {
    const { fixture, panel, http } = start();
    http.expectOne(path).flush(settings);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Requisições utilizadas: 23');
    expect(panel.form.controls.token.value).toBe('');
    panel.test();
    const request = http.expectOne({ method: 'POST', url: path + '/test' });
    expect(request.request.body).toBeNull();
    request.flush({ outcome: 'ACCESS_DENIED_OR_QUOTA', quota: settings.quota });
    expect(panel.feedback()).toContain('cota diária da XBZ');
    expect(panel.quota()?.remaining).toBe(1);
    panel.test();
    http.expectOne(path + '/test').flush({ quota: { used: 24, remaining: 0, limit: 24 } },
      { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Requisições restantes: 0');
    expect(panel.feedback()).toContain('Limite diário local');
    http.verify();
  });

  it('runs one manual sync at a time and shows the initial summary', () => {
    const { fixture, panel, http } = start();
    http.expectOne(path).flush(settings);
    panel.sync();
    panel.sync();
    const request = http.expectOne({ method: 'POST', url: path + '/catalog/sync' });
    expect(panel.busy()).toBeTrue();
    request.flush({ lastSync: { completedAt: '2026-12-02T01:00:00Z', productCount: 2, unconfirmedVariantCount: 0 }, quota: settings.quota });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('2 produtos');
    expect(panel.busy()).toBeFalse();
    panel.sync();
    http.expectOne(path + '/catalog/sync').flush({ messages: ['Catálogo inválido'] }, { status: 502, statusText: 'Bad Gateway' });
    expect(panel.feedback()).toContain('Catálogo inválido');
    http.verify();
  });
  it('shows unconfirmed variants and keeps the summary when the next sync fails', () => {
    const { fixture, panel, http } = start();
    http.expectOne(path).flush(settings);
    panel.sync();
    http.expectOne(path + '/catalog/sync').flush({
      lastSync: { completedAt: '2026-12-02T01:00:00Z', productCount: 2, unconfirmedVariantCount: 1 }, quota: settings.quota,
    });
    panel.sync();
    http.expectOne(path + '/catalog/sync').flush({ messages: ['Falha'] }, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(panel.lastSync()?.unconfirmedVariantCount).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 variações sem confirmação');
    http.verify();
  });
  for (const [outcome, message] of [
    ['CONNECTED', 'Conexão bem-sucedida.'],
    ['AUTHENTICATION_REJECTED', 'Confira o CNPJ'],
    ['PROVIDER_ERROR', 'A XBZ apresentou uma falha'],
    ['COMMUNICATION_ERROR', 'A conexão com a XBZ não pôde ser confirmada.'],
  ]) {
    it(`shows feedback for ${outcome}`, () => {
      const { panel, http } = start();
      http.expectOne(path).flush(settings);
      panel.test();
      http.expectOne(path + '/test').flush({ outcome, quota: { used: 24, remaining: 0, limit: 24 } });
      expect(panel.feedback()).toContain(message);
      expect(panel.quota()?.remaining).toBe(0);
      http.verify();
    });
  }
});
