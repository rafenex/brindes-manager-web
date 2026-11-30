import { Component, OnInit } from '@angular/core';
import {
  FormArray,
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

interface OrderItemFormValue {
  productId: number | null;
  quantity: number | null;
  unitPrice: number | null;
  customDescription: string | null;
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

  form: FormGroup;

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
      items: this.fb.array([]),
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
    } else {
      this.addItem();
    }
  }

  get items(): FormArray {
    return this.form.get('items') as FormArray;
  }

  addItem(): void {
    const item = this.fb.group({
      productId: [null as number | null, Validators.required],
      quantity: [1, [Validators.required, Validators.min(1)]],
      unitPrice: [null as number | null, Validators.min(0.01)],
      customDescription: [''],
    });

    this.items.push(item);
  }

  removeItem(index: number): void {
    if (this.items.length === 1) {
      return;
    }

    this.items.removeAt(index);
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
        this.items.clear();

        order.items.forEach((item) => {
          this.items.push(
            this.fb.group({
              productId: [item.productId, Validators.required],
              quantity: [
                item.quantity,
                [Validators.required, Validators.min(1)],
              ],
              unitPrice: [item.unitPrice, Validators.min(0.01)],
              customDescription: [item.customDescription ?? ''],
            }),
          );
        });

        this.loading = false;
      },
      error: (error) => {
        console.error('Erro ao buscar pedido:', error);
        this.loading = false;
      },
    });
  }

  save(): void {
    if (this.form.invalid || this.items.length === 0) {
      return;
    }

    const value = this.form.getRawValue();

    if (value.customerId === null) {
      return;
    }

    const formItems = value.items as OrderItemFormValue[];

    const items: OrderItemRequest[] = formItems.map((item) => ({
      productId: item.productId!,
      quantity: item.quantity!,
      unitPrice: item.unitPrice,
      customDescription: item.customDescription ?? '',
    }));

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

  onProductChange(index: number, productId: number): void {
    const product = this.products.find((product) => product.id === productId);

    if (!product) {
      return;
    }

    this.items.at(index).patchValue({
      unitPrice: product.basePrice,
    });
  }
  getItemTotal(index: number): number | null {
    const itemForm = this.items.at(index);
    const quantity = itemForm.get('quantity')?.value ?? 0;
    const unitPrice: number | null = itemForm.get('unitPrice')?.value ?? null;

    return unitPrice === null ? null : quantity * unitPrice;
  }

  getOrderTotal(): number | null {
    let total = 0;
    for (let index = 0; index < this.items.length; index++) {
      const itemTotal = this.getItemTotal(index);
      if (itemTotal === null) {
        return null;
      }
      total += itemTotal;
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
