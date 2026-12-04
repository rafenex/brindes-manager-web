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
    .variants { display: grid; gap: .75rem; margin-block: 1rem; }
    .variant { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; }
  `],
})
export class CatalogPricingDialog implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly previews = new Subject<PricingInput | null>();

  readonly product = input.required<CatalogProduct>();
  readonly closed = output<void>();
  readonly saved = output<void>();
  readonly current = signal<CatalogPricing | null>(null);
  readonly preview = signal<CatalogPricing | null>(null);
  readonly draft = signal<Draft | null>(null);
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

  load(): void {
    this.loading.set(true);
    this.current.set(null);
    this.preview.set(null);
    this.draft.set(null);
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
