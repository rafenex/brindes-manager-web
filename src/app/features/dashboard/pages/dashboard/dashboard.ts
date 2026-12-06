import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { CustomerService } from '../../../customers/services/customer.service';
import { CatalogService } from '../../../catalog/services/catalog.service';
import { OrderService } from '../../../orders/services/order.service';
import { QuoteService } from '../../../quotes/services/quote.service';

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
  totalBudgets = 0;
  unreadBudgets = 0;

  loading = true;
  loadFailed = false;

  constructor(
    private customerService: CustomerService,
    private catalog: CatalogService,
    private orderService: OrderService,
    private quoteService: QuoteService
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
      products: this.catalog.query(0, 1),
      orders: this.orderService.findAll(),
      quotes: this.quoteService.unreadCount()
    }).subscribe({
      next: response => {
        this.totalCustomers = response.customers.length;
        this.totalProducts = response.products.totalItems;
        this.totalOrders = response.orders.length;
        this.totalBudgets = response.quotes.totalCount;
        this.unreadBudgets = response.quotes.unreadCount;

        this.loading = false;
      },
      error: () => {
        this.loadFailed = true;
        this.loading = false;
      }
    });
  }
}
