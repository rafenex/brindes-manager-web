import { Component, OnInit } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ProductForm } from '../../../products/pages/product-form/product-form';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import {
  CustomerDropdown,
  CustomerRequest,
  CustomerService,
} from '../../../customers/services/customer.service';
import { CustomerForm } from '../../../customers/pages/customer-form/customer-form';

import {
  ProductDropdown,
  CreateProductRequest,
  ProductService,
} from '../../../products/services/product.service';

import {
  OrderItemRequest,
  CreateOrderRequest,
  OrderProductDraft,
  OrderRequest,
  OrderService,
} from '../../services/order.service';
import { CurrencyPipe } from '@angular/common';

interface OrderItemRow extends Omit<OrderItemRequest, 'productId'> {
  key: number;
  productId: number | string;
  productLabel: string;
}

@Component({
  selector: 'app-order-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    ProductForm,
    CustomerForm,
    InputNumberModule,
    SelectModule,
    TextareaModule,
    CurrencyPipe,
  ],
  templateUrl: './order-form.html',
  styleUrl: './order-form.scss',
})
export class OrderForm implements OnInit {
  orderId: number | null = null;
  selectedCustomerAddress: string | null = null;
  customers: CustomerDropdown[] = [];
  readonly newCustomerOption = 'new-customer';
  customerDraft: CustomerRequest | null = null;
  customerDialog: Partial<CustomerRequest> | null = null;
  customerDialogVisible = false;
  customerFilter = '';
  customersReady = false;
  customersError = false;
  products: ProductDropdown[] = [];
  productOptions: {
    label: string;
    value: number | string;
    disabled: boolean;
  }[] = [];
  loading = false;
  productsReady = false;
  productFilter = '';
  saveError = '';
  draftForm: Partial<CreateProductRequest> | null = null;
  draftKey: string | null = null;
  draftVisible = false;
  draftCategories: string[] = [];
  private productDrafts = new Map<string, CreateProductRequest>();
  private nextDraftKey = 1;

  readonly form: FormGroup;
  readonly itemForm;

  customerOptions: {
    label: string;
    value: number | string;
    disabled: boolean;
  }[] = [];

  constructor(
    private readonly fb: FormBuilder,
    private readonly orderService: OrderService,
    private readonly customerService: CustomerService,
    private readonly productService: ProductService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {
    this.form = this.fb.group({
      customerId: [null as number | string | null, Validators.required],
      notes: [''],
    });

    this.itemForm = this.fb.group({
      productId: this.fb.control<number | string | null>(null, Validators.required),
      quantity: this.fb.control<number | null>(1, [
        Validators.required,
        Validators.min(1),
        (control) => control.value === null || Number.isInteger(control.value) ? null : { integer: true },
      ]),
      unitPrice: this.fb.control<number | null>(null, Validators.min(0.01)),
      customDescription: this.fb.nonNullable.control('', Validators.maxLength(500)),
    });

    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.orderId = Number(id);
    }
  }

  ngOnInit(): void {
    this.loadCustomers();
    this.loadProducts();

    if (this.orderId) {
      this.loadOrder();
    }
  }

  editingItem: OrderItemRow | null = null;
  items: OrderItemRow[] = [];
  editorMessage = '';
  private nextItemKey = 1;

  private readonly emptyItem = {
    productId: null as number | string | null,
    quantity: 1 as number | null,
    unitPrice: null as number | null,
    customDescription: '',
  };

  private hasUnconfirmedChanges(): boolean {
    const current = this.itemForm.getRawValue();
    const initial = this.editingItem ?? this.emptyItem;
    return current.productId !== initial.productId || current.quantity !== initial.quantity ||
      current.unitPrice !== initial.unitPrice || current.customDescription !== initial.customDescription;
  }

  private canLeaveEditor(): boolean {
    if (this.hasUnconfirmedChanges()) {
      this.editorMessage = 'Confirme ou descarte as alterações do item antes de continuar.';
      return false;
    }
    return true;
  }

  resetItemEditor(): void {
    this.editingItem = null;
    this.itemForm.reset(this.emptyItem);
    this.editorMessage = '';
    this.discardUnusedDrafts();
  }

  confirmItem(): void {
    if (this.loading) {
      return;
    }
    this.itemForm.markAllAsTouched();
    const { productId, quantity, unitPrice, customDescription } = this.itemForm.getRawValue();
    if (this.itemForm.invalid || productId === null || quantity === null) {
      return;
    }

    const values = { quantity, unitPrice, customDescription };
    const editing = this.editingItem;
    if (editing) {
      this.items = this.items.map((item) => item.key === editing.key ? { ...item, ...values } : item);
    } else {
      const product = typeof productId === 'string' ? this.productDrafts.get(productId)
        : this.products.find((entry) => entry.id === productId && entry.active);
      if (!product) {
        this.editorMessage = 'Selecione um produto ativo.';
        return;
      }
      this.items = [...this.items, {
        key: this.nextItemKey++,
        productId,
        productLabel: `${product.reference} - ${product.name}`,
        ...values,
      }];
    }
    this.resetItemEditor();
  }

  editItem(item: OrderItemRow): void {
    if (this.loading || !this.canLeaveEditor()) {
      return;
    }
    this.editingItem = item;
    const { productId, quantity, unitPrice, customDescription } = item;
    this.itemForm.reset({ productId, quantity, unitPrice, customDescription });
    this.editorMessage = '';
  }

  removeItem(key: number): void {
    if (this.loading) {
      return;
    }
    this.items = this.items.filter((item) => item.key !== key);
    if (this.editingItem?.key === key) {
      this.resetItemEditor();
    }
    this.discardUnusedDrafts();
  }

  get canCreateProduct(): boolean {
    return !this.orderId && this.productsReady && !this.loading && !!this.productFilter.trim() &&
      !this.products.some(product => product.active &&
        product.name.toLowerCase() === this.productFilter.trim().toLowerCase());
  }

  isDraft(productId: string | number): boolean {
    return typeof productId === 'string';
  }

  get existingProductOptions() {
    return this.productOptions.filter(option => typeof option.value === 'number');
  }

  isUnavailable(item: OrderItemRow): boolean {
    return !this.orderId && this.productsReady && typeof item.productId === 'number' &&
      !this.products.some(product => product.id === item.productId && product.active);
  }

  replaceUnavailableItem(item: OrderItemRow, id: number): void {
    const product = this.products.find(option => option.id === id && option.active);
    if (!product || !this.isUnavailable(item) || !this.canLeaveEditor()) {
      return;
    }
    if (this.editingItem?.key === item.key) {
      this.resetItemEditor();
    }
    this.items = this.items.map(row => row.key === item.key
      ? { ...row, productId: id, productLabel: `${product.reference} - ${product.name}` } : row);
  }

  openProductDraft(key?: number | string): void {
    if (this.orderId || this.loading) {
      return;
    }
    this.draftKey = typeof key === 'string' ? key : null;
    this.draftForm = this.draftKey ? this.productDrafts.get(this.draftKey) ?? null
      : { name: this.productFilter.trim() };
    this.draftVisible = this.draftForm !== null;
  }

  confirmProductDraft(draft: CreateProductRequest): void {
    const existingKey = this.draftKey;
    const key = existingKey ?? String(this.nextDraftKey++);
    this.productDrafts.set(key, draft);
    if (existingKey) {
      const label = `${draft.reference} - ${draft.name}`;
      this.items = this.items.map(item => item.productId === key ? { ...item, productLabel: label } : item);
    } else {
      this.itemForm.controls.productId.setValue(key);
    }
    this.refreshProductOptions();
    this.draftVisible = false;
  }

  useExistingProduct(id: number): void {
    const product = this.products.find(option => option.id === id && option.active);
    if (!this.draftKey || !product) {
      return;
    }
    const key = this.draftKey;
    this.items = this.items.map(item => item.productId === key
      ? { ...item, productId: id, productLabel: `${product.reference} - ${product.name}` } : item);
    if (this.itemForm.controls.productId.value === key) {
      this.itemForm.controls.productId.setValue(id);
    }
    this.discardUnusedDrafts();
    this.draftVisible = false;
  }

  private discardUnusedDrafts(): void {
    for (const key of this.productDrafts.keys()) {
      if (this.itemForm.controls.productId.value !== key && !this.items.some(item => item.productId === key)) {
        this.productDrafts.delete(key);
      }
    }
    this.refreshProductOptions();
  }

  private refreshProductOptions(): void {
    this.productOptions = this.products.map(product => ({
      label: `${product.reference} - ${product.name}${product.active ? '' : ' (Inativo)'}`,
      value: product.id,
      disabled: !product.active,
    }));
    for (const [key, draft] of this.productDrafts) {
      this.productOptions.push({ label: `${draft.reference} - ${draft.name} (novo)`, value: key, disabled: false });
    }
    this.draftCategories = Array.from(new Map(Array.from(this.productDrafts.values())
      .flatMap(draft => draft.newCategoryName ? [[draft.newCategoryName.toLowerCase(), draft.newCategoryName] as const] : []))
      .values());
  }

  loadCustomers(): void {
    this.customersReady = false;
    this.customersError = false;
    this.customerService.findAllDropdown().subscribe({
      next: (customers) => {
        this.customers = customers;
        this.onCustomerChange(this.form.controls['customerId'].value);

        this.customersReady = true;
        this.refreshCustomerOptions();
      },
      error: () => {
        this.customersError = true;
      },
    });
  }

  private refreshCustomerOptions(): void {
    this.customerOptions = this.customers.map((customer) => ({
          label: customer.active
            ? customer.companyName
            : `${customer.companyName} (Inativo)`,
          value: customer.id,
          disabled: !customer.active,
    }));
    if (this.customerDraft) {
      this.customerOptions.push({
        label: `${this.customerDraft.companyName} (novo)`,
        value: this.newCustomerOption,
        disabled: false,
      });
    }
  }

  get canCreateCustomer(): boolean {
    const name = this.customerFilter.trim();
    return !this.orderId && !this.loading && this.customersReady && !!name && name.length <= 150 &&
      !this.customers.some(customer => customer.active &&
        customer.companyName.trim().toLowerCase() === name.toLowerCase());
  }

  openCustomerDialog(edit = false): void {
    if (this.orderId || this.loading || (!edit && !this.canCreateCustomer)) return;
    this.customerDialog = edit ? this.customerDraft : { companyName: this.customerFilter.trim() };
    this.customerDialogVisible = this.customerDialog !== null;
  }

  confirmCustomer(draft: CustomerRequest): void {
    this.customerDraft = draft;
    this.refreshCustomerOptions();
    this.form.controls['customerId'].setValue(this.newCustomerOption);
    this.onCustomerChange(this.newCustomerOption);
    this.customerDialogVisible = false;
  }

  loadProducts(): void {
    this.productService.findAllDropdown().subscribe({
      next: (products) => {
        this.products = products;

        this.productsReady = true;
        this.refreshProductOptions();
      },
      error: (error) => {
        console.error('Erro ao buscar produtos:', error);
      },
    });
  }

  loadOrder(): void {
    if (!this.orderId) {
      return;
    }

    this.loading = true;

    this.orderService.findById(this.orderId).subscribe({
      next: (order) => {
        this.form.patchValue({
          customerId: order.customerId,
          notes: order.notes ?? '',
        });
        this.onCustomerChange(order.customerId);
        this.items = order.items.map((item) => ({
          key: this.nextItemKey++,
          productId: item.productId,
          productLabel: `${item.productReference} - ${item.productName}`,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          customDescription: item.customDescription ?? '',
        }));
        this.resetItemEditor();

        this.loading = false;
      },
      error: (error) => {
        console.error('Erro ao buscar pedido:', error);
        this.loading = false;
      },
    });
  }

  save(): void {
    if (this.loading || this.draftVisible || this.customerDialogVisible || !this.canLeaveEditor() ||
      this.form.invalid || this.items.length === 0) {
      return;
    }

    const value = this.form.getRawValue();

    const customerId = value.customerId;
    if (typeof customerId !== 'number' &&
      (this.orderId || customerId !== this.newCustomerOption || !this.customerDraft)) {
      return;
    }

    const request = {
      notes: value.notes ?? '',
    };

    this.loading = true;
    this.saveError = '';

    if (this.orderId && typeof customerId === 'number') {
      const items: OrderRequest['items'] = [];
      for (const { productId, quantity, unitPrice, customDescription } of this.items) {
        if (typeof productId !== 'number') {
          this.loading = false;
          this.saveError = 'Selecione produtos do catálogo para editar este pedido.';
          return;
        }
        items.push({ productId, quantity, unitPrice, customDescription });
      }
      this.orderService.update(this.orderId, { ...request, customerId, items }).subscribe({
        next: () => {
          this.router.navigate(['/orders']);
        },
        error: (error) => {
          console.error('Erro ao editar pedido:', error);
          this.loading = false;
        },
      });

      return;
    }

    const items: CreateOrderRequest['items'] = this.items.map(
      ({ productId, quantity, unitPrice, customDescription }) => ({
        ...(typeof productId === 'number' ? { productId } : { productDraftKey: productId }),
        quantity, unitPrice, customDescription,
      }),
    );
    const customer = typeof customerId === 'number' ? { customerId } : { customerDraft: this.customerDraft! };
    this.orderService.create({ ...request, ...customer, items, ...this.catalogForSave() }).subscribe({
      next: () => {
        this.router.navigate(['/orders']);
      },
      error: (error: HttpErrorResponse) => {
        const messages = error.error?.messages;
        this.saveError = Array.isArray(messages) && messages.length ? messages.join(' ')
          : 'Não foi possível salvar o pedido.';
        if (error.status === 409 || error.status === 404) {
          this.loadProducts();
        }
        this.loading = false;
      },
    });
  }

  private catalogForSave(): Pick<CreateOrderRequest, 'productDrafts' | 'categoryDrafts'> {
    const keys = new Set(this.items.map(item => item.productId));
    const categories = new Map<string, { key: string; name: string }>();
    const productDrafts: OrderProductDraft[] = [];
    for (const [key, draft] of this.productDrafts) {
      if (!keys.has(key)) {
        continue;
      }
      const { categoryId, newCategoryName, ...fields } = draft;
      if (categoryId !== undefined) {
        productDrafts.push({ key, ...fields, categoryId });
      } else {
        const nameKey = newCategoryName!.toLowerCase();
        const category = categories.get(nameKey) ?? { key: String(categories.size + 1), name: newCategoryName! };
        categories.set(nameKey, category);
        productDrafts.push({ key, ...fields, categoryDraftKey: category.key });
      }
    }
    return productDrafts.length ? { productDrafts, categoryDrafts: [...categories.values()] } : {};
  }

  cancel(): void {
    this.router.navigate(['/orders']);
  }

  onProductChange(productId: number | string): void {
    const product = typeof productId === 'string' ? this.productDrafts.get(productId)
      : this.products.find((entry) => entry.id === productId);
    this.itemForm.controls.unitPrice.setValue(product?.basePrice ?? null);
    this.discardUnusedDrafts();
  }

  getItemTotal(item: OrderItemRow): number | null {
    return item.unitPrice === null ? null : item.quantity * item.unitPrice;
  }

  getOrderTotal(): number | null {
    if (!this.items.length) {
      return null;
    }

    let total = 0;
    for (const item of this.items) {
      const subtotal = this.getItemTotal(item);
      if (subtotal === null) {
        return null;
      }
      total += subtotal;
    }
    return total;
  }

  onCustomerChange(customerId: number | string | null): void {
    if (customerId !== this.newCustomerOption && this.customerDraft) {
      this.customerDraft = null;
      this.refreshCustomerOptions();
    }
    const customer = customerId === this.newCustomerOption ? this.customerDraft : this.customers.find(
      (customer) => customer.id === customerId,
    );

    if (!customer) {
      this.selectedCustomerAddress = null;
      return;
    }
    const text = (value?: string | null) => value?.trim() ?? '';
    const street = [text(customer.street), text(customer.number)].filter(Boolean).join(', ');
    const city = [text(customer.city), text(customer.state)].filter(Boolean).join('/');
    const rawCode = customer.postalCode ?? '';
    const code = /^[0-9]{8}$/.test(rawCode)
      ? `${rawCode.slice(0, 5)}-${rawCode.slice(5)}` : rawCode;
    this.selectedCustomerAddress = [street, text(customer.complement),
      text(customer.neighborhood), city, code ? `CEP ${code}` : '']
      .filter(Boolean).join(' — ') || null;
  }
}
