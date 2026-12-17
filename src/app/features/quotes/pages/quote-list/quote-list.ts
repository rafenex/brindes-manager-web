import { Component, OnInit, Optional } from '@angular/core';
import { CurrencyPipe, DatePipe, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { QuoteDetail, QuoteLine, QuoteService, QuoteSummary } from '../../services/quote.service';
import { ImageService } from '../../../../shared/services/image.service';
import { ManagedImageSrcDirective } from '../../../../shared/directives/managed-image-src.directive';

registerLocaleData(localePt, 'pt-BR');

@Component({
  selector: 'app-quote-list',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    ButtonModule,
    DialogModule,
    SelectModule,
    TableModule,
    TagModule,
    TooltipModule,
    ManagedImageSrcDirective,
  ],
  templateUrl: './quote-list.html',
  styleUrl: './quote-list.scss',
})
export class QuoteList implements OnInit {
  quotes: QuoteSummary[] = [];
  loading = true;
  loadFailed = false;
  filter: 'all' | 'unread' = 'all';

  readonly filterOptions = [
    { label: 'Todos', value: 'all' as const },
    { label: 'Não lidos', value: 'unread' as const },
  ];

  readonly updatingRead = new Set<number>();
  readonly creatingOrder = new Set<number>();

  detailVisible = false;
  loadingDetail = false;
  selectedQuote: QuoteDetail | null = null;
  showOriginalMessage = false;

  constructor(
    private readonly quoteService: QuoteService,
    private readonly router: Router,
    private readonly messageService: MessageService,
    @Optional() private readonly route?: ActivatedRoute,
    @Optional() private readonly imageService?: ImageService,
  ) {}

  ngOnInit(): void {
    const unreadParam = this.route?.snapshot.queryParamMap.get('unreadOnly');
    if (unreadParam === 'true') {
      this.filter = 'unread';
    }
    this.loadQuotes();
  }

  loadQuotes(): void {
    this.loading = true;
    this.loadFailed = false;

    this.quoteService
      .list(this.filter === 'unread', 0)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (quotes) => {
          this.quotes = quotes;
        },
        error: () => {
          this.loadFailed = true;
          this.quotes = [];
        },
      });
  }

  getArtworkLinks(item: QuoteLine): { url: string; label: string }[] {
    const elements = item.customizationElements ?? [];
    const imageElements = elements.filter((el) => el.type === 'IMAGE' && !!el.imageUrl);
    if (imageElements.length > 0) {
      return imageElements.map((el, idx) => ({
        url: el.imageUrl!,
        label: imageElements.length === 1
          ? (el.fileName?.trim() || 'Logo')
          : (el.fileName?.trim() || `Logo ${idx + 1}`),
      }));
    }
    if (item.logoImageUrl) {
      return [{ url: item.logoImageUrl, label: 'Logo' }];
    }
    return [];
  }

  openArtwork(url: string, event?: Event): void {
    event?.preventDefault();
    const targetUrl = url?.trim();
    if (!targetUrl) {
      return;
    }
    if (!this.imageService) {
      window.open(targetUrl, '_blank', 'noopener');
      return;
    }
    this.imageService.fetchManagedContent(targetUrl).subscribe({
      next: (blob) => {
        const objectUrl = URL.createObjectURL(blob);
        window.open(objectUrl, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      },
      error: () => {
        this.messageService.add({
          severity: 'error',
          summary: 'Não foi possível abrir o arquivo',
          detail: 'Verifique se você possui permissão para visualizar esta imagem.',
        });
      },
    });
  }

  onFilterChange(): void {
    this.loadQuotes();
  }

  toggleUnread(quote: QuoteSummary): void {
    if (this.updatingRead.has(quote.id)) {
      return;
    }

    const nextUnread = !quote.unread;
    this.updatingRead.add(quote.id);
    this.quoteService
      .setUnread(quote.id, nextUnread)
      .pipe(finalize(() => this.updatingRead.delete(quote.id)))
      .subscribe({
        next: () => {
          quote.unread = nextUnread;
          if (this.selectedQuote?.id === quote.id) {
            this.selectedQuote.unread = nextUnread;
          }
          if (this.filter === 'unread' && !nextUnread) {
            this.quotes = this.quotes.filter((q) => q.id !== quote.id);
          }
        },
        error: (error) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Falha ao atualizar leitura',
            detail: error.error?.messages?.[0] ?? 'Não foi possível atualizar o estado de leitura.',
          });
        },
      });
  }

  openDetail(quote: QuoteSummary): void {
    this.detailVisible = true;
    this.loadingDetail = true;
    this.selectedQuote = null;
    this.showOriginalMessage = false;

    this.quoteService
      .findById(quote.id)
      .pipe(finalize(() => (this.loadingDetail = false)))
      .subscribe({
        next: (detail) => {
          this.selectedQuote = detail;
          if (detail.unread) {
            this.quoteService.setUnread(detail.id, false).subscribe({
              next: () => {
                detail.unread = false;
                quote.unread = false;
                if (this.filter === 'unread') {
                  this.quotes = this.quotes.filter((q) => q.id !== quote.id);
                }
              },
            });
          }
        },
        error: (error) => {
          this.detailVisible = false;
          this.messageService.add({
            severity: 'error',
            summary: 'Erro ao abrir orçamento',
            detail: error.error?.messages?.[0] ?? 'Não foi possível carregar os detalhes do orçamento.',
          });
        },
      });
  }

  createOrder(quoteId: number): void {
    if (this.creatingOrder.has(quoteId)) {
      return;
    }

    this.creatingOrder.add(quoteId);
    this.quoteService
      .createOrder(quoteId)
      .pipe(finalize(() => this.creatingOrder.delete(quoteId)))
      .subscribe({
        next: (order) => {
          this.detailVisible = false;
          this.messageService.add({
            severity: 'success',
            summary: 'Pedido criado',
            detail: `Pedido ${order.code} gerado com sucesso a partir do orçamento.`,
          });
          this.router.navigate(['/orders', order.id, 'edit']);
        },
        error: (error) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Não foi possível criar o pedido',
            detail: error.error?.messages?.[0] ?? 'Verifique os dados do orçamento e tente novamente.',
          });
        },
      });
  }

  openOrder(orderId: number): void {
    this.detailVisible = false;
    this.router.navigate(['/orders', orderId, 'edit']);
  }
}
