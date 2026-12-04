import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Supplier } from '../../services/supplier.service';
import { SupplierList } from './supplier-list';

describe('SupplierList', () => {
  const url = '/api/suppliers';
  const active: Supplier = {
    id: 1, name: 'Fornecedor ativo', cnpj: null, phone: null, email: null, website: null,
    notes: null, integrationType: 'MANUAL', active: true, hasProducts: false, createdAt: '2026-12-01T12:00:00', updatedAt: null,
  };
  const inactive: Supplier = { ...active, id: 2, name: 'Fornecedor inativo', integrationType: 'MANUAL', active: false };
  let fixture: ComponentFixture<SupplierList>;
  let http: HttpTestingController;
  let messages: MessageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SupplierList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService],
    });
    http = TestBed.inject(HttpTestingController);
    messages = TestBed.inject(MessageService);
    fixture = TestBed.createComponent(SupplierList);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function button(label: string): HTMLButtonElement | undefined {
    const element: HTMLElement = fixture.nativeElement;
    return [...element.querySelectorAll('button')].find(item => item.textContent?.trim() === label);
  }

  it('shows loading, then an empty list with the option to create', () => {
    expect(fixture.componentInstance.loading()).toBeTrue();
    http.expectOne({ method: 'GET', url }).flush([]);
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Nenhum fornecedor cadastrado.');
    expect(button('Novo fornecedor')).toBeDefined();
  });

  it('shows an error and reloads on retry', () => {
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Não foi possível carregar');
    button('Tentar novamente')?.click();
    http.expectOne(url).flush([active, inactive]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(active.name);
    expect(fixture.nativeElement.textContent).toContain(inactive.name);
  });

  it('shows only the applicable action and applies the PATCH response', () => {
    http.expectOne(url).flush([active, inactive]);
    fixture.detectChanges();
    button('Desativar')?.click();
    const request = http.expectOne({ method: 'PATCH', url: url + '/1/status' });
    expect(request.request.body).toEqual({ active: false });
    request.flush({ ...active, name: 'Nome devolvido pela API', active: false });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nome devolvido pela API');
    expect(button('Desativar')).toBeUndefined();
    expect(button('Reativar')).toBeDefined();
  });

  it('preserves the list and displays feedback when reactivation conflicts', () => {
    const feedback = spyOn(messages, 'add');
    http.expectOne(url).flush([active, inactive]);
    fixture.detectChanges();
    button('Reativar')?.click();
    const request = http.expectOne({ method: 'PATCH', url: url + '/2/status' });
    expect(request.request.body).toEqual({ active: true });
    request.flush({ messages: ['Já existe um XBZ ativo.'] }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(fixture.componentInstance.suppliers()).toEqual([active, inactive]);
    expect(feedback).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: 'Já existe um XBZ ativo.' }));
  });
});
