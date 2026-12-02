import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { LojaIntegrada } from './loja-integrada';
import { LojaIntegradaStatus } from './loja-integrada.service';

describe('LojaIntegrada settings', () => {
  const url = '/api/integrations/loja-integrada';
  const empty: LojaIntegradaStatus = {
    configured: false, expiresOn: null, validity: 'NOT_CONFIGURED', lastTest: null, lastTestAt: null,
  };
  const configured: LojaIntegradaStatus = { ...empty, configured: true, validity: 'UNKNOWN' };
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LojaIntegrada],
      providers: [provideHttpClient(), provideHttpClientTesting(), ConfirmationService],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('saves a masked token, clears the field, reports the result and removes the credential', () => {
    const confirm = spyOn(TestBed.inject(ConfirmationService), 'confirm')
      .and.callFake(options => {
        options.accept?.();
        return TestBed.inject(ConfirmationService);
      });
    const fixture = TestBed.createComponent(LojaIntegrada);
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(empty);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const token = host.querySelector<HTMLInputElement>('#personal-token')!;
    const click = (text: string) => [...host.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === text)!.click();
    expect(token.type).toBe('password');
    token.value = 'fictional-test-token';
    token.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click('Salvar');
    const save = http.expectOne({ method: 'PUT', url });
    expect(save.request.body).toEqual({ token: 'fictional-test-token', expiresOn: null });
    save.flush(configured);
    fixture.detectChanges();
    expect(token.value).toBe('');
    expect(host.textContent).not.toContain('fictional-test-token');

    click('Testar conexão');
    const test = http.expectOne({ method: 'POST', url: url + '/test' });
    expect(test.request.body).toBeNull();
    test.flush({ ...configured, lastTest: 'REJECTED' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Credencial rejeitada');

    click('Remover token');
    http.expectOne({ method: 'DELETE', url }).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(confirm).toHaveBeenCalled();
    expect(host.textContent).toContain('Sem configuração');
  });
});
