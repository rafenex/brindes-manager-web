import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { TableModule } from 'primeng/table';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { XbzCatalogPage, XbzCatalogProduct, XbzCatalogService } from '../../services/xbz-catalog.service';

registerLocaleData(localePt, 'pt-BR');

@Component({
  selector: 'app-xbz-catalog-list',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, ButtonModule, DialogModule,
    InputTextModule, PaginatorModule, TableModule],
  templateUrl: './xbz-catalog-list.html',
  styleUrl: './xbz-catalog-list.scss',
})
export class XbzCatalogList implements OnInit {
  private readonly service = inject(XbzCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requests = new Subject<{ page: number; size: number; query: string }>();
  private appliedSearch = '';
  readonly search = signal('');
  readonly size = signal(20);
  readonly results = signal<XbzCatalogPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly selected = signal<XbzCatalogProduct | null>(null);
  readonly failedImages = signal<ReadonlySet<string>>(new Set());

  ngOnInit(): void {
    this.requests.pipe(
      switchMap(({ page, size, query }) => this.service.query(page, size, query).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      if (result) this.results.set(result);
      this.error.set(result === null);
      this.loading.set(false);
    });
    this.load(0);
  }

  applySearch(): void {
    this.appliedSearch = this.search().trim();
    this.load(0);
  }

  paginate(event: PaginatorState): void {
    this.size.set(event.rows ?? this.size());
    this.load(Math.floor((event.first ?? 0) / this.size()));
  }

  thumbnail(product: XbzCatalogProduct): string | null {
    const failed = this.failedImages();
    return product.variants.find(variant => variant.imageUrl && !failed.has(variant.imageUrl))?.imageUrl ?? null;
  }

  imageFailed(url: string): void {
    this.failedImages.update(failed => new Set([...failed, url]));
  }

  private load(page: number): void {
    this.loading.set(true);
    this.error.set(false);
    this.requests.next({ page, size: this.size(), query: this.appliedSearch });
  }
}
