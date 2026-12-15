import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { EMPTY, Subject, catchError, finalize, switchMap, timer } from 'rxjs';
import { CatalogPricing, CatalogProduct, CatalogService, PricingInput } from '../../services/catalog.service';

interface Draft {
  variantId?: number;
  value: number | null;
}

@Component({
  selector: 'app-catalog-pricing',
  imports: [CurrencyPipe, FormsModule, ButtonModule, DialogModule, InputNumberModule],
  templateUrl: './catalog-pricing.html',
  styles: [`
    .pricing-body { display: grid; gap: 1rem; min-width: 0; }
    .notice {
      margin: 0;
      padding: .625rem .875rem;
      border-radius: .5rem;
      border: 1px solid var(--p-red-400, #f87171);
      background: var(--app-surface-secondary);
      color: var(--p-red-500, #ef4444);
      font-size: .9rem;
    }
    .status { margin: 0; color: var(--app-muted); font-size: .875rem; }
    .pricing-controls {
      display: grid;
      gap: .75rem;
      padding: 1rem;
      border: 1px solid var(--app-border);
      border-radius: .5rem;
      background: var(--app-surface-secondary);
    }
    .fields {
      display: grid;
      gap: .875rem 1rem;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .field { display: grid; gap: .375rem; min-width: 0; }
    .field label { font-size: .875rem; font-weight: 500; color: var(--app-muted); }
    .variants-section { display: grid; gap: .5rem; min-width: 0; }
    .section-title { margin: 0; font-size: .925rem; font-weight: 600; color: var(--app-text); }
    .variants {
      max-height: 20rem;
      overflow-y: auto;
      border: 1px solid var(--app-border);
      border-radius: .5rem;
      background: var(--app-surface);
    }
    .variant {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: .5rem 1rem;
      padding: .625rem .875rem;
      border-bottom: 1px solid var(--app-border);
    }
    .variant:last-child { border-bottom: 0; }
    .variant-info { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem .5rem; min-width: 0; }
    .variant-name { font-size: .9rem; color: var(--app-text); }
    .variant-ref { font-size: .8125rem; color: var(--app-muted); }
    .variant-prices { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; white-space: nowrap; }
    .price-origin { font-size: .85rem; color: var(--app-muted); }
    .price-sale {
      padding: .15rem .55rem;
      border-radius: 999px;
      font-size: .8125rem;
      font-weight: 600;
      background: var(--app-active-bg);
      color: var(--app-active-text);
    }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; width: 100%; }
    @media (max-width: 600px) {
      .fields { grid-template-columns: 1fr; }
      .pricing-controls { padding: .75rem; }
    }
  `],
})
export class CatalogPricingDialog implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly previews = new Subject<PricingInput | null>();

  readonly product = input.required<CatalogProduct>();
  readonly publishAfterSave = input(false);
  readonly ownSitePublish = input(false);
  readonly closed = output<void>();
  readonly saved = output<void>();
  readonly publishDirect = output<{ updatePrice?: boolean; salePrice?: number | null }>();
  readonly current = signal<CatalogPricing | null>(null);
  readonly preview = signal<CatalogPricing | null>(null);
  readonly draft = signal<Draft | null>(null);
  readonly manualSalePrice = signal<number | null>(null);
  readonly previewLoading = signal(false);
  readonly saving = signal(false);
  readonly loading = signal(true);
  readonly message = signal('');

  ngOnInit(): void {
    this.previews.pipe(
      switchMap(input => {
        const current = this.current();
        if (input === null || !current) return EMPTY;
        this.previewLoading.set(true);
        return timer(200).pipe(
          finalize(() => this.previewLoading.set(false)),
          switchMap(() => this.catalog.previewPricing(this.product().id, current.version, input)),
          catchError((error: HttpErrorResponse) => {
            this.handleError(error);
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(preview => this.preview.set(preview));
    this.load();
  }

  change(value: number | null, variantId?: number): void {
    this.draft.set({ value, variantId });
    this.preview.set(null);
    this.message.set('');
    this.previews.next(this.pricingInput());
  }

  value(fallback: number | null, variantId?: number): number | null {
    const draft = this.draft();
    return draft && draft.variantId === variantId ? draft.value : fallback;
  }

  priceAnchor(pricing: CatalogPricing) {
    return pricing.variants.reduce<CatalogPricing['variants'][number] | null>((anchor, variant) =>
      (variant.sourcePrice ?? 0) > (anchor?.sourcePrice ?? 0) ? variant : anchor, null);
  }

  save(): void {
    const current = this.current();
    const input = this.pricingInput();
    if (!current || !input || !this.preview() || this.saving()) return;
    this.saving.set(true);
    this.catalog.savePricing(this.product().id, current.version, input)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false))).subscribe({
        next: () => this.saved.emit(),
        error: (error: HttpErrorResponse) => {
          this.handleError(error);
        },
      });
  }

  isXbz(): boolean {
    return this.product().source === 'XBZ';
  }

  hasExistingSalePrice(): boolean {
    const current = this.current();
    if (!current) return false;
    return current.variants.some(v => v.salePrice !== null);
  }

  publishWithoutPrice(): void {
    if (this.saving()) return;
    this.publishDirect.emit({ updatePrice: true, salePrice: null });
  }

  publishOwnSiteAction(): void {
    if (this.saving()) return;
    if (!this.isXbz()) {
      const price = this.manualSalePrice();
      if (price !== null && price < 0) {
        this.message.set('O preço de venda não pode ser negativo.');
        return;
      }
      this.publishDirect.emit({ updatePrice: true, salePrice: price });
      return;
    }
    if (this.preview()) {
      this.save();
      return;
    }
    if (this.hasExistingSalePrice()) {
      this.publishDirect.emit({});
    }
  }

  load(): void {
    this.loading.set(true);
    this.current.set(null);
    this.preview.set(null);
    this.draft.set(null);
    this.message.set('');
    if (!this.isXbz()) {
      const existing = this.product().variants.find(v => v.salePrice !== null)?.salePrice ?? null;
      this.manualSalePrice.set(existing);
      this.loading.set(false);
      return;
    }
    this.catalog.pricing(this.product().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: current => {
        this.current.set(current);
        this.loading.set(false);
      },
      error: () => {
        this.message.set('Não foi possível carregar a precificação.');
        this.loading.set(false);
      },
    });
  }

  private pricingInput(): PricingInput | null {
    const draft = this.draft();
    if (!draft || draft.value === null) return null;
    return draft.variantId === undefined ? { markupPercent: draft.value }
      : { variantId: draft.variantId, salePrice: draft.value };
  }

  private handleError(error: HttpErrorResponse): void {
    if (error.status === 409) {
      this.message.set('Os valores foram atualizados. Revise a precificação antes de salvar.');
      this.load();
      return;
    }
    this.message.set(error.error?.messages?.[0] ?? 'Não foi possível calcular ou salvar a precificação.');
  }
}
