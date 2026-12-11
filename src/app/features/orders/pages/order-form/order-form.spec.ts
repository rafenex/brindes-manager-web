import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { OrderForm } from './order-form';
import { Order, OrderService } from '../../services/order.service';
import { CustomerDropdown, CustomerService } from '../../../customers/services/customer.service';
import { CatalogProduct, CatalogVariant } from '../../../catalog/services/catalog.service';

const customer = (fields: Partial<CustomerDropdown> = {}): CustomerDropdown => ({
  id: 7, companyName: 'Empresa', name: null, active: true, postalCode: null,
  street: null, number: null, complement: null, neighborhood: null, city: null, state: null, ...fields,
});
const order: Order = { id: 3, code: 'PED-3', customerId: 7, customerName: 'Empresa', userId: 1,
  status: 'BUDGET', totalAmount: 10, notes: null, active: true, createdAt: '', updatedAt: '',
  items: [{ id: 1, productId: 2, productReference: 'REF', productName: 'Produto', quantity: 1,
    unitPrice: 10, totalPrice: 10, customDescription: null }] };

const catalogProduct = { reference: 'GRUPO', name: 'Produto', active: true } as CatalogProduct;
const catalogVariant = { id: 2, reference: 'REF-BCO/INO', name: 'Produto', primaryColor: 'BRANCO', secondaryColor: 'INOX',
  salePrice: 10, active: true } as CatalogVariant;

describe('OrderForm optional prices', () => {
  it('renders the saved commercial reference, product name and Brazilian price in edit mode', () => {
    const saved = {
      ...order, totalAmount: 3920,
      items: [{ ...order.items[0], productReference: '19049-BCO/INO',
        productName: 'ABRIDOR DE GARRAFA AÇO', unitPrice: 3920, totalPrice: 3920 }],
    };
    TestBed.configureTestingModule({
      imports: [OrderForm],
      providers: [
        provideNoopAnimations(),
        { provide: OrderService, useValue: { findById: () => of(saved) } },
        { provide: CustomerService, useValue: { findAllDropdown: () => of([customer()]) } },
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } },
      ],
    });
    const fixture = TestBed.createComponent(OrderForm);
    fixture.detectChanges();
    fixture.componentInstance.editItem(fixture.componentInstance.items[0]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('19049-BCO/INO - ABRIDOR DE GARRAFA AÇO');
    expect(text).toContain('R$ 3.920,00');
    expect(text).not.toContain('X231215');
    expect(text).not.toContain('BRANCO / INOX');
  });

  it('adds a new product while editing an order and edits only the item details', () => {
    const service = jasmine.createSpyObj<OrderService>('OrderService', ['findById', 'update', 'create']);
    service.findById.and.returnValue(of(order));
    service.update.and.returnValue(of(order));
    const customers = jasmine.createSpyObj<CustomerService>('CustomerService', ['findAllDropdown']);
    customers.findAllDropdown.and.returnValue(of([customer()]));
    const component = new OrderForm(new FormBuilder(), service, customers,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } as ActivatedRoute);
    component.ngOnInit();

    component.openProductDraft();
    expect(component.draftForm).toEqual({ name: '' });

    component.openProductDraft(' Caneca ');
    expect(component.draftForm).toEqual({ name: 'Caneca' });
    component.confirmProductDraft({
      reference: 'CAN', name: 'Caneca', basePrice: 10, supplierId: 1, description: '', categoryId: 8,
    });
    const key = component.itemForm.controls.productId.value;
    expect(key).toBe('product-draft-1');
    component.confirmItem();
    expect(component.items[1].productLabel).toBe('CAN - Caneca');
    component.editItem(component.items[1]);
    component.itemForm.patchValue({ quantity: 2, unitPrice: null, customDescription: 'Logo' });
    component.confirmItem();
    component.save();

    expect(service.create).not.toHaveBeenCalled();
    expect(service.update).toHaveBeenCalledOnceWith(3, {
      customerId: 7, notes: '',
      items: [
        { productId: 2, quantity: 1, unitPrice: 10, customDescription: '' },
        { productDraftKey: key as string, quantity: 2, unitPrice: null, customDescription: 'Logo' },
      ],
      productDrafts: [{ key: key as string, reference: 'CAN', name: 'Caneca', basePrice: 10, supplierId: 1,
        description: '', categoryId: 8 }],
      categoryDrafts: [],
    });
  });

  it('offers creation only after the customer options recover', () => {
    const customers = jasmine.createSpyObj<CustomerService>('CustomerService', ['findAllDropdown']);
    customers.findAllDropdown.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 503 })),
      of([customer()]),
    );
    const component = new OrderForm(new FormBuilder(), {} as OrderService, customers,
      {} as Router,
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute);
    component.form.patchValue({ customerId: 7, notes: 'Pedido em andamento' });
    component.customerFilter = 'Outro cliente';
    component.loadCustomers();
    expect(component.customersError).toBeTrue();
    expect(component.canCreateCustomer).toBeFalse();
    component.loadCustomers();
    expect(component.customersError).toBeFalse();
    expect(component.canCreateCustomer).toBeTrue();
    component.openCustomerDialog();
    component.customerDialogVisible = false;
    expect(component.form.value).toEqual({ customerId: 7, notes: 'Pedido em andamento' });
    expect(component.customerDraft).toBeNull();
  });

  it('keeps the customer draft after a failed save and discards it on selecting an existing customer', () => {
    const service = jasmine.createSpyObj<OrderService>('OrderService', ['create']);
    service.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    const component = new OrderForm(new FormBuilder(), service, {} as CustomerService,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute);
    component.customers = [customer()];
    component.customersReady = true;
    component.customerFilter = ' empresa ';
    expect(component.canCreateCustomer).toBeFalse();
    component.customerFilter = 'Nova empresa';
    component.openCustomerDialog();
    expect(component.customerDialog).toEqual({ companyName: 'Nova empresa' });
    const draft = { companyName: 'Nova empresa', name: '', document: '', email: '', phone: '',
      postalCode: '', street: 'Rua X', number: '12', complement: '', neighborhood: '', city: '', state: '' };
    component.confirmCustomer(draft);
    expect(component.selectedCustomerAddress).toBe('Rua X, 12');
    component.selectCatalogVariant({ product: catalogProduct, variant: { ...catalogVariant, salePrice: null } });
    component.confirmItem();
    component.save();
    expect(service.create.calls.mostRecent().args[0].customerDraft).toEqual(draft);
    expect(component.customerDraft).toEqual(draft);
    component.form.controls['customerId'].setValue(7);
    component.onCustomerChange(7);
    component.save();
    expect(component.customerDraft).toBeNull();
    expect(service.create.calls.mostRecent().args[0].customerId).toBe(7);
    expect(service.create.calls.mostRecent().args[0].customerDraft).toBeUndefined();
  });
  it('sends linked drafts once and keeps the order after a failed save', () => {
    const service = jasmine.createSpyObj<OrderService>('OrderService', ['create']);
    service.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    const component = new OrderForm(new FormBuilder(), service, {} as CustomerService,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute);
    component.form.patchValue({ customerId: 7, notes: 'Anotação' });
    component.confirmProductDraft({ name: 'Caneca', reference: 'A', basePrice: 10, supplierId: 1,
      description: '', newCategoryName: 'Brindes' });
    const first = component.itemForm.controls.productId.value;
    component.confirmItem();
    component.itemForm.controls.productId.setValue(first);
    component.confirmItem();
    component.confirmProductDraft({ name: 'Bolsa', reference: 'B', basePrice: 10, supplierId: 1,
      description: '', newCategoryName: 'BRINDES' });
    component.confirmItem();
    component.confirmProductDraft({ name: 'Excluído', reference: 'C', basePrice: 10, supplierId: 1,
      description: '', newCategoryName: 'Inutilizada' });
    component.confirmItem();
    component.removeItem(component.items[3].key);

    component.save();
    const request = service.create.calls.mostRecent().args[0];
    expect(request.productDrafts?.length).toBe(2);
    expect(request.categoryDrafts?.map(category => category.name)).toEqual(['Brindes']);
    expect(request.items[0]).toEqual(request.items[1]);
    expect(request.items.every(item => item.unitPrice === null)).toBeTrue();
    expect(component.items.length).toBe(3);
    expect(component.form.get('notes')?.value).toBe('Anotação');
    expect(component.saveError).toBeTruthy();
  });

  it('creates an order with a blank price and rejects an explicit zero', () => {
    const service = jasmine.createSpyObj<OrderService>('OrderService', ['create']);
    service.create.and.returnValue(of(order));
    const component = new OrderForm(new FormBuilder(), service, {} as CustomerService,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({}) } } as ActivatedRoute);
    component.form.patchValue({ customerId: 7 });
    component.openCatalog();
    component.selectCatalogVariant({ product: catalogProduct, variant: catalogVariant });
    expect(component.catalogVisible).toBeFalse();
    expect(component.selectedProductLabel).toBe('REF-BCO/INO - Produto');
    expect(component.itemForm.controls.unitPrice.value).toBe(10);
    component.itemForm.patchValue({ unitPrice: 0 });
    component.confirmItem();
    expect(component.items.length).toBe(0);
    component.save();
    expect(service.create).not.toHaveBeenCalled();

    component.itemForm.patchValue({ unitPrice: null });
    component.confirmItem();
    expect(component.getOrderTotal()).toBeNull();
    expect(component.items[0].productLabel).toBe('REF-BCO/INO - Produto');
    component.save();
    expect(service.create).toHaveBeenCalledOnceWith({
      customerId: 7,
      notes: '',
      items: [{ productId: 2, quantity: 1, unitPrice: null, customDescription: '' }],
    });
  });

  it('keeps a reopened blank price and preserves the known price when saving', () => {
    const pendingItem = { ...order.items[0], id: 2, unitPrice: null, totalPrice: null };
    const pendingOrder = { ...order, items: [order.items[0], pendingItem], totalAmount: null };
    const service = jasmine.createSpyObj<OrderService>('OrderService', ['findById', 'update']);
    service.findById.and.returnValue(of(pendingOrder));
    service.update.and.returnValue(of(pendingOrder));
    const component = new OrderForm(new FormBuilder(), service, {} as CustomerService,
      jasmine.createSpyObj<Router>('Router', ['navigate']),
      { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } as ActivatedRoute);
    component.loadOrder();
    expect(component.items[1].unitPrice).toBeNull();
    expect(component.getItemTotal(component.items[0])).toBe(10);
    expect(component.getItemTotal(component.items[1])).toBeNull();
    expect(component.getOrderTotal()).toBeNull();
    component.save();
    expect(service.update.calls.mostRecent().args[1].items.map((item) => item.unitPrice))
      .toEqual([10, null]);

    service.update.calls.reset();
    component.loading = false;
    component.editItem(component.items[1]);
    component.itemForm.patchValue({ unitPrice: 5 });
    component.save();
    expect(service.update).not.toHaveBeenCalled();
    component.editItem(component.items[0]);
    expect(component.editingItem?.key).toBe(component.items[1].key);
    component.resetItemEditor();
    expect(component.items[1].unitPrice).toBeNull();
    component.editItem(component.items[1]);
    component.itemForm.patchValue({ unitPrice: 5, productId: 99 });
    component.confirmItem();
    expect(component.items.map((item) => item.productId)).toEqual([2, 2]);
    expect(component.getOrderTotal()).toBe(15);
    component.save();
    expect(service.update.calls.mostRecent().args[1].items.map((item) => item.unitPrice))
      .toEqual([10, 5]);

    component.loading = false;
    component.editItem(component.items[1]);
    component.removeItem(component.items[0].key);
    expect(component.editingItem?.key).toBe(component.items[0].key);
    component.removeItem(component.items[0].key);
    expect(component.editingItem).toBeNull();
    expect(component.getOrderTotal()).toBeNull();
  });
});

describe('OrderForm HU003 address', () => {
  let component: OrderForm;
  let customers: Subject<CustomerDropdown[]>;
  let orders: Subject<Order>;
  beforeEach(() => {
    customers = new Subject(); orders = new Subject();
    component = new OrderForm(new FormBuilder(),
      { findById: () => orders } as unknown as OrderService,
      { findAllDropdown: () => customers } as unknown as CustomerService,
      {} as Router,
      { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } as ActivatedRoute);
  });

  for (const dropdownFirst of [true, false]) {
    it(`renders inactive customer from seven dropdown fields when dropdownFirst=${dropdownFirst}`, () => {
      component.loadCustomers(); component.loadOrder();
      const value = customer({ active: false, street: 'Rua X', number: '12', complement: 'Sala 2',
        neighborhood: 'Centro', city: 'Cidade', state: 'SP', postalCode: '01001000' });
      if (dropdownFirst) { customers.next([value]); orders.next(order); }
      else { orders.next(order); customers.next([value]); }
      expect(component.selectedCustomerAddress).toBe('Rua X, 12 — Sala 2 — Centro — Cidade/SP — CEP 01001-000');
      expect(component.customerOptions).toEqual([{ label: 'Empresa (Inativo)', value: 7, disabled: true }]);
      expect(component.form.controls['customerId'].value).toBe(7);
      expect(component.items.length).toBe(1);
      expect(component.getOrderTotal()).toBe(10);
    });
  }

  const scenarios: { fields: Partial<CustomerDropdown>; expected: string | null }[] = [
    { fields: {}, expected: null },
    { fields: { number: 'S/N' }, expected: 'S/N' },
    { fields: { state: 'SP' }, expected: 'SP' },
    { fields: { city: 'Cidade' }, expected: 'Cidade' },
    { fields: { complement: 'Fundos' }, expected: 'Fundos' },
    { fields: { neighborhood: 'Centro' }, expected: 'Centro' },
    { fields: { postalCode: '12-inválido' }, expected: 'CEP 12-inválido' },
    { fields: { postalCode: '' }, expected: null },
    { fields: { postalCode: '   ' }, expected: 'CEP    ' },
    { fields: { postalCode: '01001000' }, expected: 'CEP 01001-000' },
    { fields: { postalCode: '01001' }, expected: 'CEP 01001' },
    { fields: { postalCode: ' 01001000' }, expected: 'CEP  01001000' },
    { fields: { postalCode: '01001000 ' }, expected: 'CEP 01001000 ' },
    { fields: { postalCode: ' 01001000 ' }, expected: 'CEP  01001000 ' },
    { fields: { postalCode: ' 01001-000 ' }, expected: 'CEP  01001-000 ' },
    { fields: { postalCode: ' 12-inválido ' }, expected: 'CEP  12-inválido ' },
    { fields: { street: ' Rua X ', postalCode: ' 01001000 ' }, expected: 'Rua X — CEP  01001000 ' },
    { fields: { postalCode: '01001-000' }, expected: 'CEP 01001-000' },
    { fields: { street: ' ', city: '  ', state: 'SP' }, expected: 'SP' },
    { fields: { street: '<b>São José</b>' }, expected: '<b>São José</b>' },
  ];
  for (const { fields, expected } of scenarios) {
    it(`formats partial fields without orphan separators: ${JSON.stringify(fields)}`, () => {
      component.customers = [customer(fields)]; component.onCustomerChange(7);
      expect(component.selectedCustomerAddress).toBe(expected);
    });
  }

  it('never recovers an old address property and clears presentation for missing selection', () => {
    component.customers = [Object.assign(customer(), { address: 'Legado proibido' })];
    component.onCustomerChange(7); expect(component.selectedCustomerAddress).toBeNull();
    component.customers = [customer({ street: 'Atual' })];
    component.onCustomerChange(7); expect(component.selectedCustomerAddress).toBe('Atual');
    component.onCustomerChange(null); expect(component.selectedCustomerAddress).toBeNull();
  });

  it('restores logo personalization on reopen, allows editing it, and keeps catalog photo untouched', () => {
    const updateSpy = jasmine.createSpy('update').and.returnValue(of(order));
    const routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);
    const form = new OrderForm(
      new FormBuilder(),
      { findById: () => orders, update: updateSpy } as unknown as OrderService,
      { findAllDropdown: () => customers } as unknown as CustomerService,
      routerSpy,
      { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } as ActivatedRoute,
    );

    form.loadCustomers();
    form.loadOrder();
    customers.next([customer()]);
    orders.next({
      ...order,
      items: [{
        id: 10,
        productId: 55,
        productReference: 'PEN-AZ',
        productName: 'Caneta Azul',
        quantity: 100,
        unitPrice: 5,
        totalPrice: 500,
        customDescription: 'Laser',
        variantImageUrl: 'https://cdn.example.test/caneta-azul.png',
        composedImageUrl: 'https://r2.example.test/composed-v1.png',
        logoImageUrl: 'https://r2.example.test/logo-original.png',
        logoPosX: 0.45,
        logoPosY: 0.55,
        logoScale: 0.32,
        logoRotation: 10,
        logoRemoveWhiteBg: true,
      }],
    });

    expect(form.items.length).toBe(1);
    expect(form.items[0].variantImageUrl).toBe('https://cdn.example.test/caneta-azul.png');
    expect(form.items[0].logoPersonalization).toEqual({
      composedImageUrl: 'https://r2.example.test/composed-v1.png',
      logoImageUrl: 'https://r2.example.test/logo-original.png',
      logoPosX: 0.45,
      logoPosY: 0.55,
      logoScale: 0.32,
      logoRotation: 10,
      logoRemoveWhiteBg: true,
    });

    form.openLogoEditorForRow(form.items[0]);
    expect(form.logoEditorVisible).toBeTrue();
    expect(form.logoEditorVariantId).toBe(55);
    form.onLogoEditorConfirmed({
      composedImageUrl: 'https://r2.example.test/composed-v2.png',
      logoImageUrl: 'https://r2.example.test/logo-original.png',
      logoPosX: 0.5,
      logoPosY: 0.5,
      logoScale: 0.4,
      logoRotation: -12,
      logoRemoveWhiteBg: false,
    });

    expect(form.logoEditorVisible).toBeFalse();
    expect(form.items[0].variantImageUrl).toBe('https://cdn.example.test/caneta-azul.png');
    form.save();

    expect(updateSpy).toHaveBeenCalledWith(3, jasmine.objectContaining({
      customerId: 7,
      items: [jasmine.objectContaining({
        productId: 55,
        composedImageUrl: 'https://r2.example.test/composed-v2.png',
        logoImageUrl: 'https://r2.example.test/logo-original.png',
        logoPosX: 0.5,
        logoPosY: 0.5,
        logoScale: 0.4,
        logoRotation: -12,
        logoRemoveWhiteBg: false,
      })],
    }));
  });
});
