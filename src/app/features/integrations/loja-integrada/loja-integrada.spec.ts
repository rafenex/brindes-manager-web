import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { LojaIntegrada } from './loja-integrada';
import { LojaIntegradaStatus } from './loja-integrada.service';

describe('Loja Integrada settings', () => {
  it('edits expiration and removes a credential in the modal without running a diagnostic', () => {
    TestBed.configureTestingModule({
      imports: [LojaIntegrada],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    const fixture = TestBed.createComponent(LojaIntegrada);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/integrations/loja-integrada';
    const expired: LojaIntegradaStatus = {
      configured: true, expiresOn: '2000-01-01', validity: 'EXPIRED', lastTest: null, lastTestAt: null,
    };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(expired);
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

    expect(host.textContent).toContain('Credencial expirada');
    expect(host.querySelector('#personal-token')).toBeNull();

    click('Editar credenciais');
    const token = host.querySelector<HTMLInputElement>('#personal-token')!;
    expect(token.type).toBe('password');
    expect(token.value).toBe('');
    fill('#expires-on', '2099-12-31');
    click('Salvar');
    const save = http.expectOne({ method: 'PUT', url });
    expect(save.request.body).toEqual({ token: null, expiresOn: '2099-12-31' });
    save.flush({ ...expired, expiresOn: '2099-12-31', validity: 'WITHIN_DATE' });
    fixture.detectChanges();
    expect(host.textContent).toContain('31/12/2099');

    click('Editar credenciais');
    click('Remover credenciais');
    http.expectNone({ method: 'DELETE', url });
    click('Confirmar remoção');
    http.expectOne({ method: 'DELETE', url }).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Sem configuração');
    http.verify();
  });
});
