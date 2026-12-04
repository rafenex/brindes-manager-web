import { Component, OnInit, Optional } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe, DatePipe, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { Order, OrderService, OrderStatus, saveOrderPdf } from '../../services/order.service';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { ConfirmationService, MessageService } from 'primeng/api';
import { catchError, finalize, map, of, timeout } from 'rxjs';

registerLocaleData(localePt, 'pt-BR');

@Component({
  selector: 'app-order-list',
  imports: [
    TableModule,
    ButtonModule,
    TagModule,
    TooltipModule,
    CurrencyPipe,
    DatePipe,
    FormsModule,
    SelectModule,
  ],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
})
export class OrderList implements OnInit {
  orders: Order[] = [];
  loading = true;
  readonly downloading = new Set<number>();
  deletingId: number | null = null;
  loadFailed = false;
  readonly updatingStatus = new Set<number>();
  originFilter = '';
  view = '';
  readonly updatingRead = new Set<number>();
  readonly views = [
    { label: 'Todos', value: '' },
    { label: 'Orçamentos', value: 'budgets' },
    { label: 'Pedidos', value: 'orders' },
    { label: 'Orçamentos não lidos', value: 'unread' },
  ];
  readonly origins = [
    { label: 'Todas', value: '' },
    { label: 'Manual', value: 'MANUAL' },
    { label: 'Loja Integrada', value: 'LOJA_INTEGRADA' },
  ];

  get filteredOrders(): Order[] {
    return this.orders.filter(order => {
      if (this.originFilter && (order.origin ?? 'MANUAL') !== this.originFilter) return false;
      switch (this.view) {
        case 'budgets': return order.status === 'BUDGET';
        case 'orders': return order.status !== 'BUDGET';
        case 'unread': return order.origin === 'LOJA_INTEGRADA' && order.unread === true;
        default: return true;
      }
    });
  }

  private statusesChangedDuringLoad?: Map<number, OrderStatus>;
  private readChangesDuringLoad?: Map<number, boolean>;
  statusOptions: {
    label: string;
    value: OrderStatus;
  }[] = [
    {
      label: 'Orçamento',
      value: 'BUDGET',
    },
    {
      label: 'Aprovado',
      value: 'APPROVED',
    },
    {
      label: 'Em produção',
      value: 'IN_PRODUCTION',
    },
    {
      label: 'Entregue',
      value: 'DELIVERED',
    },
    {
      label: 'Cancelado',
      value: 'CANCELED',
    },
    {
      label: 'Pago',
      value: 'PAID',
    },
  ];
  constructor(
    private readonly orderService: OrderService,
    private readonly router: Router,
    private readonly messageService: MessageService,
    private readonly confirmationService: ConfirmationService,
    @Optional() private readonly route?: ActivatedRoute
  ) {}

  ngOnInit(): void {
    const view = this.route?.snapshot.queryParamMap.get('view');
    if (view && this.views.some(option => option.value === view)) this.view = view;
    this.loadOrders();
  }

  loadOrders(): void {
    const statusChanges = new Map<number, OrderStatus>();
    this.statusesChangedDuringLoad = statusChanges;
    const readChanges = new Map<number, boolean>();
    this.readChangesDuringLoad = readChanges;
    this.loading = true;
    this.loadFailed = false;

    this.orderService.findAll().subscribe({
      next: (orders) => {
        if (this.statusesChangedDuringLoad !== statusChanges) return;
        this.orders = orders.map(order => {
          const status = statusChanges.get(order.id);
          const unread = readChanges.get(order.id);
          return { ...order, status: status ?? order.status, ...(unread === undefined ? {} : { unread }) };
        });
        this.statusesChangedDuringLoad = undefined;
        this.readChangesDuringLoad = undefined;
        this.loading = false;
      },
      error: (error) => {
        if (this.statusesChangedDuringLoad !== statusChanges) return;
        this.statusesChangedDuringLoad = undefined;
        this.readChangesDuringLoad = undefined;
        this.loadFailed = true;
        this.loading = false;
      },
    });
  }

  newOrder(): void {
    this.router.navigate(['/orders/new']);
  }

  editOrder(id: number): void {
    this.router.navigate(['/orders', id, 'edit']);
  }

  toggleUnread(order: Order): void {
    const id = order.id;
    if (order.origin !== 'LOJA_INTEGRADA' || this.updatingRead.has(id)) return;
    const unread = !order.unread;
    this.updatingRead.add(id);
    this.orderService.setUnread(id, unread).pipe(finalize(() => this.updatingRead.delete(id))).subscribe({
      next: () => {
        this.readChangesDuringLoad?.set(id, unread);
        this.orders = this.orders.map(current => current.id === id ? { ...current, unread } : current);
      },
      error: () => this.messageService.add({ severity: 'error', summary: 'Não foi possível atualizar a leitura do orçamento' }),
    });
  }

  deleteOrder(id: number): void {
    if (this.deletingId !== null) return;
    this.confirmationService.confirm({
      header: 'Excluir pedido',
      message: 'Tem certeza que deseja excluir este pedido?',
      icon: 'pi pi-exclamation-triangle',

      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',

      accept: () => {
        if (this.deletingId !== null) return;
        this.deletingId = id;
        this.orderService.delete(id).pipe(finalize(() => this.deletingId = null)).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Pedido excluído',
            });

            this.loadOrders();
          },
          error: (error) => {
            console.error('Erro ao excluir pedido:', error);

            this.messageService.add({
              severity: 'error',
              summary: 'Falha ao excluir pedido',
              detail: 'Não foi possível excluir o pedido.',
            });
          },
        });
      },
    });
  }

  getStatusLabel(status: OrderStatus): string {
    const labels: Record<OrderStatus, string> = {
      BUDGET: 'Orçamento',
      APPROVED: 'Aprovado',
      IN_PRODUCTION: 'Em produção',
      DELIVERED: 'Entregue',
      CANCELED: 'Cancelado',
      PAID: 'Pago',
    };

    return labels[status];
  }

  getStatusSeverity(
    status: OrderStatus
  ): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    const severities: Record<
      OrderStatus,
      'success' | 'info' | 'warn' | 'danger' | 'secondary'
    > = {
      BUDGET: 'secondary',
      APPROVED: 'info',
      IN_PRODUCTION: 'warn',
      DELIVERED: 'success',
      CANCELED: 'danger',
      PAID: 'success',
    };

    return severities[status];
  }

  updateStatus(id: number, status: OrderStatus): void {
    if (this.updatingStatus.has(id)) return;
    this.updatingStatus.add(id);

    this.orderService.updateStatus(id, status).pipe(
      timeout(15000),
      map(order => ({ order, confirmed: true })),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && [400, 401, 403, 404].includes(error.status)) {
          return of({ order: null, confirmed: true });
        }
        return this.orderService.findById(id).pipe(
          timeout(15000),
          map(order => ({ order, confirmed: order.status === status })),
          catchError(() => of({ order: null, confirmed: false })),
        );
      }),
      finalize(() => this.updatingStatus.delete(id)),
    ).subscribe(({ order, confirmed }) => {
      if (order) {
        this.statusesChangedDuringLoad?.set(id, order.status);
        this.orders = this.orders.map(current => current.id === id ? { ...order, ...(current.unread === undefined ? {} : { unread: current.unread }) } : current);
      }
      if (order?.status === status) {
        this.messageService.add({ severity: 'success', summary: 'Sucesso',
          detail: 'Status do pedido atualizado.' });
      } else if (confirmed) {
        this.messageService.add({ severity: 'error', summary: 'Erro',
          detail: 'Não foi possível atualizar o status do pedido.' });
      } else {
        this.messageService.add({ severity: 'warn', summary: 'Status não confirmado',
          detail: 'Não foi possível confirmar o status atual do pedido.' });
      }
    });
  }

  downloadPdf(id: number): void {
    if (this.downloading.has(id)) return;
    this.downloading.add(id);
    this.orderService.downloadPdf(id).pipe(finalize(() => this.downloading.delete(id))).subscribe({
      next: blob => saveOrderPdf(blob, id),
      error: () => this.messageService.add({ severity: 'error', summary: 'Não foi possível baixar o PDF' }),
    });
  }
}
