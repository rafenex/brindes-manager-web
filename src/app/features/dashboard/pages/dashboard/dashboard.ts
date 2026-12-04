import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { CustomerService } from '../../../customers/services/customer.service';
import { ProductService } from '../../../products/services/product.service';
import { OrderService } from '../../../orders/services/order.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit {

  private readonly http = inject(HttpClient);
  warnings: string[] = [];
  totalCustomers = 0;
  totalProducts = 0;
  totalOrders = 0;
  storeBudgets = 0;

  loading = true;
  loadFailed = false;

  constructor(
    private customerService: CustomerService,
    private productService: ProductService,
    private orderService: OrderService
  ) {}

  ngOnInit(): void {
    this.loadDashboard();
    this.http.get<string[]>('/api/integrations/warnings').subscribe({
      next: warnings => this.warnings = warnings,
      error: () => this.warnings = [],
    });
  }

  private loadDashboard(): void {
    this.loading = true;

    forkJoin({
      customers: this.customerService.findAll(),
      products: this.productService.findAll(),
      orders: this.orderService.findAll()
    }).subscribe({
      next: response => {
        this.totalCustomers = response.customers.length;
        this.totalProducts = response.products.length;
        this.totalOrders = response.orders.length;
        this.storeBudgets = response.orders.filter(order =>
          order.origin === 'LOJA_INTEGRADA' && order.status === 'BUDGET').length;

        this.loading = false;
      },
      error: () => {
        this.loadFailed = true;
        this.loading = false;
      }
    });
  }
}