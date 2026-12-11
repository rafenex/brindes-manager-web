import { Component, OnInit, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { CustomerService } from '../../../customers/services/customer.service';
import { CatalogService } from '../../../catalog/services/catalog.service';
import { OrderFollowUpItem, OrderFollowUpSummary, OrderService } from '../../../orders/services/order.service';
import { buildWhatsAppUrl } from '../../../orders/utils/whatsapp.util';
import { QuoteService } from '../../../quotes/services/quote.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, CurrencyPipe, ButtonModule, DialogModule],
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

  overdueFollowUps: OrderFollowUpItem[] = [];
  todayFollowUps: OrderFollowUpItem[] = [];
  followUpBusyId: number | null = null;
  followUpError = '';

  rescheduleVisible = false;
  rescheduleTarget: OrderFollowUpItem | null = null;
  rescheduleDate = '';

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
    const emptyFollowUps: OrderFollowUpSummary = { overdue: [], today: [], overdueCount: 0, todayCount: 0 };

    forkJoin({
      customers: this.customerService.findAll(),
      products: this.catalog.query(0, 1),
      orders: this.orderService.findAll(),
      quotes: this.quoteService.unreadCount(),
      followUps: this.orderService.listFollowUps
        ? this.orderService.listFollowUps().pipe(catchError(() => of(emptyFollowUps)))
        : of(emptyFollowUps),
    }).subscribe({
      next: response => {
        this.totalCustomers = response.customers.length;
        this.totalProducts = response.products.totalItems;
        this.totalOrders = response.orders.length;
        this.totalBudgets = response.quotes.totalCount;
        this.unreadBudgets = response.quotes.unreadCount;
        this.overdueFollowUps = response.followUps.overdue ?? [];
        this.todayFollowUps = response.followUps.today ?? [];

        this.loading = false;
      },
      error: () => {
        this.loadFailed = true;
        this.loading = false;
      }
    });
  }

  refreshFollowUps(): void {
    this.orderService.listFollowUps().subscribe({
      next: summary => {
        this.overdueFollowUps = summary.overdue ?? [];
        this.todayFollowUps = summary.today ?? [];
      },
      error: () => {
        this.followUpError = 'Não foi possível atualizar a lista de retornos.';
      },
    });
  }

  whatsAppUrl(item: OrderFollowUpItem): string | null {
    return buildWhatsAppUrl(item.customerPhone, item.customerName || item.customerCompanyName, item.orderCode);
  }

  completeFollowUp(item: OrderFollowUpItem): void {
    if (this.followUpBusyId !== null) return;
    this.followUpBusyId = item.orderId;
    this.followUpError = '';
    this.orderService.completeFollowUp(item.orderId)
      .pipe(finalize(() => this.followUpBusyId = null))
      .subscribe({
        next: () => this.refreshFollowUps(),
        error: () => {
          this.followUpError = 'Não foi possível concluir o retorno.';
        },
      });
  }

  openReschedule(item: OrderFollowUpItem): void {
    if (this.followUpBusyId !== null) return;
    this.rescheduleTarget = item;
    this.rescheduleDate = item.followUpDate;
    this.followUpError = '';
    this.rescheduleVisible = true;
  }

  confirmReschedule(): void {
    const target = this.rescheduleTarget;
    if (!target || !this.rescheduleDate || this.followUpBusyId !== null) {
      return;
    }
    this.followUpBusyId = target.orderId;
    this.followUpError = '';
    this.orderService.updateFollowUp(target.orderId, { followUpDate: this.rescheduleDate })
      .pipe(finalize(() => this.followUpBusyId = null))
      .subscribe({
        next: () => {
          this.rescheduleVisible = false;
          this.rescheduleTarget = null;
          this.refreshFollowUps();
        },
        error: () => {
          this.followUpError = 'Não foi possível reagendar o retorno.';
        },
      });
  }
}
