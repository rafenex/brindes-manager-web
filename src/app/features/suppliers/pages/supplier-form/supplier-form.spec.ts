import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../../core/auth/auth.service';
import { Supplier } from '../../services/supplier.service';
import { SupplierForm } from './supplier-form';

describe('SupplierForm', () => {
  const url = '/api/suppliers';
  const supplier: Supplier = {
    id: 1, name: 'Original', integrationType: 'MANUAL', cnpj: '0012', phone: null, email: null,
    website: null, notes: 'Remover', active: true, hasProducts: false, createdAt: '2026-12-01T12:00:00', updatedAt: null,
  };
  let fixture: ComponentFixture<SupplierForm>;
  let http: HttpTestingController;
  let messages: MessageService;
  let router: Router;

  function setup(id?: string, admin = false): SupplierForm {
    TestBed.configureTestingModule({
      imports: [SupplierForm],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService,
        { provide: AuthService, useValue: { isAdmin: () => admin } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}), data: {} } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    messages = TestBed.inject(MessageService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(SupplierForm);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => http.verify());

  it('opens an integrated supplier in read-only mode even through the edit route', () => {
    const page = setup('1');
    http.expectOne(url + '/1').flush({ ...supplier, integrationType: 'XBZ' });
    fixture.detectChanges();
    expect(page.form.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type=submit]')).toBeNull();
    page.save();
    http.expectNone(url + '/1');
  });

  it('requires a meaningful name and an integration type', () => {
    const page = setup();
    page.form.controls.name.setValue('   ');
    page.save();
    fixture.detectChanges();
    http.expectNone(url);
    expect(fixture.nativeElement.textContent).toContain('Informe o nome do fornecedor.');
  });

  for (const type of ['MANUAL'] as const) {
    it(`creates ${type} with only the required fields`, () => {
      const page = setup();
      const navigate = spyOn(router, 'navigate').and.resolveTo(true);
      const feedback = spyOn(messages, 'add');
      page.form.patchValue({ name: 'Fornecedor', integrationType: type });
      page.save();
      const request = http.expectOne({ method: 'POST', url });
      expect(request.request.body).toEqual({
        name: 'Fornecedor', integrationType: type, cnpj: '', phone: '', email: '', website: '', notes: '',
      });
      request.flush({ ...supplier, integrationType: type }, { status: 201, statusText: 'Created' });
      expect(navigate).toHaveBeenCalledWith(['/suppliers']);
      expect(feedback).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    });
  }

  for (const status of [400, 409]) {
    it(`keeps input and shows API feedback after a ${status}`, () => {
      const page = setup();
      page.form.patchValue({ name: 'Fornecedor', integrationType: 'MANUAL', notes: 'Preservar' });
      page.save();
      http.expectOne(url).flush({ messages: ['Erro do cadastro.'] }, { status, statusText: 'Error' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Erro do cadastro.');
      expect(page.form.controls.notes.value).toBe('Preservar');
    });
  }

  for (const active of [true, false]) {
    it(`edits a supplier with active=${active} and clears an optional field`, () => {
      const page = setup('1');
      const navigate = spyOn(router, 'navigate').and.resolveTo(true);
      http.expectOne({ method: 'GET', url: url + '/1' }).flush({ ...supplier, active });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(active ? 'Situação: Ativo' : 'Situação: Inativo');
      expect(page.form.controls.cnpj.value).toBe('0012');
      page.form.controls.notes.setValue('');
      page.save();
      const request = http.expectOne({ method: 'PUT', url: url + '/1' });
      expect(request.request.body.notes).toBe('');
      expect(request.request.body.active).toBeUndefined();
      request.flush({ ...supplier, active, notes: null });
      expect(navigate).toHaveBeenCalledWith(['/suppliers']);
    });
  }

  it('shows a generic message for an unavailable supplier', () => {
    const page = setup('1');
    http.expectOne(url + '/1').flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Fornecedor indisponível.');
    page.save();
    http.expectNone(url + '/1');
  });

  it('preserves edits when the API reports a conflict', () => {
    const page = setup('1');
    http.expectOne(url + '/1').flush(supplier);
    page.form.patchValue({ name: 'Editado' });
    page.save();
    http.expectOne({ method: 'PUT', url: url + '/1' }).flush(
      { messages: ['Já existe um XBZ ativo.'] }, { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Já existe um XBZ ativo.');
    expect(page.form.controls.name.value).toBe('Editado');
  });
});
