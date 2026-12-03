import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { LojaIntegrada } from './loja-integrada';
import { LojaIntegradaStatus } from './loja-integrada.service';

describe('Loja Integrada settings', () => {
  const url = '/api/integrations/loja-integrada';

  function setup() {
    TestBed.configureTestingModule({
      imports: [LojaIntegrada],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    });
    const fixture = TestBed.createComponent(LojaIntegrada);
    const http = TestBed.inject(HttpTestingController);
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
    return { fixture, http, host, click, fill };
  }

  it('edits expiration and removes a credential in the modal without running a diagnostic', () => {
    const { fixture, http, host, click, fill } = setup();
    const expired: LojaIntegradaStatus = {
      configured: true, expiresOn: '2000-01-01', validity: 'EXPIRED', lastTest: null, lastTestAt: null,
    };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(expired);
    fixture.detectChanges();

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

  it('imports products with the selected supplier and shows the last import summary', () => {
    const { fixture, http, host, click } = setup();
    const configured: LojaIntegradaStatus = {
      configured: true, expiresOn: null, validity: 'UNKNOWN', lastTest: null, lastTestAt: null, lastImport: null,
    };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(configured);
    fixture.detectChanges();
    expect(host.textContent).toContain('Sem importação registrada');

    click('Importar produtos');
    http.expectOne({ method: 'GET', url: '/api/suppliers' }).flush([{
      id: 7, name: 'Fornecedor manual', cnpj: null, phone: null, email: null, website: null, notes: null,
      integrationType: 'MANUAL', active: true, hasProducts: false, createdAt: '', updatedAt: null,
    }]);
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { supplierId: number | null }).supplierId = 7;
    fixture.detectChanges();
    click('Importar');
    const post = http.expectOne({ method: 'POST', url: `${url}/import` });
    expect(post.request.body).toEqual({ supplierId: 7 });
    post.flush({
      importedAt: '2026-12-02T14:30:00Z', importedProducts: 2, importedVariants: 3, createdCategories: 1,
      skippedExisting: 1, skippedConflicts: 0, skippedInvalid: 0,
    });
    fixture.detectChanges();
    expect(host.textContent).toContain('2 produtos importados');
    expect(host.textContent).toContain('1 item ignorado');

    http.expectOne({ method: 'GET', url }).flush({
      ...configured,
      lastImport: { importedAt: '2026-12-02T14:30:00Z', importedProducts: 2, importedVariants: 3, skipped: 1 },
    });
    fixture.detectChanges();
    expect(host.textContent).toContain('2 produtos');
    expect(host.textContent).toContain('1 ignorado');
    http.verify();
  });
});
