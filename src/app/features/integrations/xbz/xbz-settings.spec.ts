import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { XbzSettingsPanel } from './xbz-settings';

describe('XBZ integration', () => {
  it('configures in a modal, syncs explicitly and removes credentials after confirming', () => {
    TestBed.configureTestingModule({
      imports: [XbzSettingsPanel],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    const fixture = TestBed.createComponent(XbzSettingsPanel);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/integrations/xbz';
    const empty = { supplierId: null, settings: null, lastSync: null, lastOperation: null };
    const settings = {
      ...empty, supplierId: 42,
      settings: {
        authenticationCnpj: '99000000000999', hasToken: true, updatedAt: null,
        quota: { used: 0, remaining: 24, limit: 24 },
      },
    };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(empty);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const click = (label: string) => {
      [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    };
    const fill = (selector: string, value: string) => {
      const input = host.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    expect(host.querySelector('#xbz-token')).toBeNull();
    click('Configurar');
    fill('#xbz-cnpj', '99000000000999');
    fill('#xbz-token', 'fictional-xbz');
    click('Salvar');
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body).toEqual({ authenticationCnpj: '99000000000999', token: 'fictional-xbz' });
    put.flush(settings);
    fixture.detectChanges();
    http.expectNone('/api/suppliers/42/xbz/catalog/sync');

    click('Sincronizar catálogo');
    const lastSync = { completedAt: '2026-12-02T01:00:00Z', productCount: 2, unconfirmedVariantCount: 0, catalogProductCount: 2, notReceivedProductCount: 0 };
    http.expectOne({ method: 'POST', url: '/api/suppliers/42/xbz/catalog/sync' }).flush({ lastSync });
    http.expectOne(url).flush({ ...settings, lastSync, lastOperation: { outcome: 'CONNECTED', at: lastSync.completedAt } });
    fixture.detectChanges();
    expect(host.textContent).toContain('2 produtos');
    expect(host.textContent).toContain('Sincronização concluída');

    click('Editar credenciais');
    expect(host.querySelector<HTMLInputElement>('#xbz-token')?.value).toBe('');
    click('Remover credenciais');
    http.expectNone({ method: 'DELETE', url });
    click('Confirmar remoção');
    http.expectOne({ method: 'DELETE', url }).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Sem configuração');
    http.verify();
  });
});
