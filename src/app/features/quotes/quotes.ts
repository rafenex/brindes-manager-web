import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { finalize, Observable } from 'rxjs';
import { CatalogList } from '../catalog/pages/catalog-list/catalog-list';
import { CatalogProduct, CatalogVariant } from '../catalog/services/catalog.service';

interface Line {
  name: string | null;
  sku: string | null;
  variation: string | null;
  quantity: number | null;
  unitPrice: number | null;
  total: number | null;
  variantId: number | null;
}

interface Draft {
  name: string | null;
  document: string | null;
  email: string | null;
  phone: string | null;
  postalCode: string | null;
  message: string | null;
  total: number | null;
  items: Line[];
}

interface Summary {
  id: number;
  subject: string;
  receivedAt: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CONVERTED';
  orderId: number | null;
  pendingReason: string | null;
}

interface Quote extends Summary {
  sender: string;
  original: string;
  draft: Draft;
  matchedCustomerId: number | null;
}

@Component({
  selector: 'app-order-imports',
  imports: [DatePipe, FormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, InputNumberModule,
    TableModule, TextareaModule, CatalogList],
  templateUrl: './quotes.html',
  styles: `
    .page { padding: var(--app-page-padding); }
    .table-scroll { overflow-x: auto; max-width: 100%; }
    .subject, .metadata { overflow-wrap: anywhere; }
    .actions { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
    .pagination { margin-block-start: .75rem; }
    .dialog-actions { justify-content: flex-end; }
    fieldset { display: grid; gap: 1rem; border: 0; margin: 0; padding: 0; min-width: 0; }
    .fields { display: grid; gap: .875rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); }
    .field { display: grid; min-width: 0; gap: .375rem; }
    .field input, .field textarea { width: 100%; }
    .field textarea { resize: vertical; }
    .metadata { color: var(--app-muted); margin-block-start: 0; }
    .original { margin-block-start: 1rem; }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    .items input { width: 8rem; }
    .items input[type=number] { width: 6rem; }
  `,
})
export class Quotes implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly messages = inject(MessageService);
  private readonly api = '/api/orders/imports';
  readonly labels = { PENDING: 'Pendente de análise', ACCEPTED: 'Aceito', REJECTED: 'Recusado', CONVERTED: 'Convertido' };
  readonly rows = signal<Summary[]>([]);
  readonly quote = signal<Quote | null>(null);
  readonly action = signal<string | null>(null);
  readonly tableLoading = signal(false);
  readonly tableError = signal(false);
  readonly operationError = signal('');
  page = 0;
  draft: Draft | null = null;
  picking = false;
  pickingItem: Line | null = null;
  private saved = '';

  statusLabel(status: Summary['status']): string { return this.labels[status]; }

  ngOnInit(): void { this.load(0); }

  load(page: number): void {
    if (this.tableLoading()) return;
    this.tableLoading.set(true);
    this.tableError.set(false);
    this.http.get<Summary[]>(this.api, { params: { page } }).pipe(takeUntilDestroyed(this.destroy),
      finalize(() => this.tableLoading.set(false))).subscribe({
      next: rows => { this.rows.set(rows); this.page = page; },
      error: () => this.tableError.set(true),
    });
  }

  open(id: number): void {
    this.run('open:' + id, this.http.get<Quote>(this.api + '/' + id), result => this.setQuote(result));
  }

  close(): void {
    if (this.action()) return;
    this.quote.set(null);
    this.draft = null;
  }

  dirty(): boolean { return JSON.stringify(this.draft) !== this.saved; }

  save(): void {
    const quote = this.quote();
    if (!quote || !this.draft) return;
    this.run('save', this.http.put<Quote>(this.api + '/' + quote.id, this.draft), result => {
      this.setQuote(result);
      if (result.orderId) {
        this.rows.update(rows => rows.filter(row => row.id !== result.id));
        this.messages.add({ severity: 'success', summary: 'Pedido importado como orçamento' });
      } else {
        this.messages.add({ severity: 'success', summary: 'Pendência atualizada' });
      }
    });
  }

  add(): void {
    this.draft?.items.push({ name: null, sku: null, variation: null, quantity: null, unitPrice: null, total: null, variantId: null });
  }

  pick(item: Line): void {
    this.pickingItem = item;
    this.picking = true;
  }

  select(event: { product: CatalogProduct; variant: CatalogVariant }): void {
    if (!this.pickingItem) return;
    this.pickingItem.variantId = event.variant.id;
    this.pickingItem.name ||= event.product.name;
    this.picking = false;
  }

  private setQuote(quote: Quote): void {
    this.quote.set(quote);
    this.draft = structuredClone(quote.draft);
    this.saved = JSON.stringify(this.draft);
    this.rows.update(rows => rows.map(row => row.id === quote.id ? quote : row));
  }

  private run<T>(action: string, request: Observable<T>, next: (result: T) => void): void {
    if (this.action()) return;
    this.operationError.set('');
    this.action.set(action);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.action.set(null))).subscribe({
      next,
      error: error => this.operationError.set(error.error?.messages?.[0] ?? error.error?.message ??
        'Não foi possível concluir a operação do orçamento.'),
    });
  }
}
