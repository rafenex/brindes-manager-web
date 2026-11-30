import { Component, OnInit } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import {
  CustomerDropdown,
  CustomerService,
} from '../../../customers/services/customer.service';

import {
  ProductDropdown,
  ProductService,
} from '../../../products/services/product.service';

import {
  OrderItemRequest,
  OrderRequest,
  OrderService,
} from '../../services/order.service';
import { CurrencyPipe } from '@angular/common';

interface OrderItemRow extends OrderItemRequest {
  key: number;
  productLabel: string;
}

@Component({
  selector: 'app-order-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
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
  products: ProductDropdown[] = [];
  productOptions: {
    label: string;
    value: number;
    disabled: boolean;
  }[] = [];
  loading = false;

  readonly form: FormGroup;
  readonly itemForm;

  customerOptions: {
    label: string;
    value: number;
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
      customerId: [null as number | null, Validators.required],
      notes: [''],
    });

    this.itemForm = this.fb.group({
      productId: this.fb.control<number | null>(null, Validators.required),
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
    productId: null as number | null,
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
      const product = this.products.find((entry) => entry.id === productId && entry.active);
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
  }

  loadCustomers(): void {
    this.customerService.findAllDropdown().subscribe({
      next: (customers) => {
        this.customers = customers;
        this.onCustomerChange(this.form.controls['customerId'].value);

        this.customerOptions = customers.map((customer) => ({
          label: customer.active
            ? customer.companyName
            : `${customer.companyName} (Inativo)`,
          value: customer.id,
          disabled: !customer.active,
        }));
      },
      error: (error) => {
        console.error('Erro ao buscar clientes:', error);
      },
    });
  }

  loadProducts(): void {
    this.productService.findAllDropdown().subscribe({
      next: (products) => {
        this.products = products;

        this.productOptions = products.map((product) => ({
          label: product.active
            ? `${product.reference} - ${product.name}`
            : `${product.reference} - ${product.name} (Inativo)`,
          value: product.id,
          disabled: !product.active,
        }));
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
    if (this.loading || !this.canLeaveEditor() || this.form.invalid || this.items.length === 0) {
      return;
    }

    const value = this.form.getRawValue();

    if (value.customerId === null) {
      return;
    }

    const items: OrderItemRequest[] = this.items.map(
      ({ productId, quantity, unitPrice, customDescription }) => ({
        productId, quantity, unitPrice, customDescription,
      }),
    );

    const request: OrderRequest = {
      customerId: value.customerId,
      notes: value.notes ?? '',
      items,
    };

    this.loading = true;

    if (this.orderId) {
      this.orderService.update(this.orderId, request).subscribe({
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

    this.orderService.create(request).subscribe({
      next: () => {
        this.router.navigate(['/orders']);
      },
      error: (error) => {
        console.error('Erro ao cadastrar pedido:', error);
        this.loading = false;
      },
    });
  }

  cancel(): void {
    this.router.navigate(['/orders']);
  }

  onProductChange(productId: number): void {
    const product = this.products.find((entry) => entry.id === productId);
    this.itemForm.controls.unitPrice.setValue(product?.basePrice ?? null);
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

  onCustomerChange(customerId: number | null): void {
    const customer = this.customers.find(
      (customer) => customer.id === customerId,
    );

    if (!customer) {
      this.selectedCustomerAddress = null;
      return;
    }
    const text = (value: string | null) => value?.trim() ?? '';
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
