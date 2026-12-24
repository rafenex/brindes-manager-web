import { Component, OnChanges, SimpleChanges, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { finalize } from 'rxjs';
import { CatalogProduct } from '../../services/catalog.service';
import {
  CatalogSharingService,
  ProductCompanyLink,
  ShareCompanySummary,
  UnlinkProductsResult,
} from '../../services/catalog-sharing.service';

@Component({
  selector: 'app-manage-shares-dialog',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule],
  templateUrl: './manage-shares-dialog.html',
  styleUrl: './manage-shares-dialog.scss',
})
export class ManageSharesDialog implements OnChanges {
  private readonly sharing = inject(CatalogSharingService);
  private readonly messages = inject(MessageService);

  readonly visible = input(false);
  readonly products = input<CatalogProduct[]>([]);
  readonly companies = input<ShareCompanySummary[]>([]);

  readonly closed = output<void>();
  readonly unlinked = output<UnlinkProductsResult>();

  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly links = signal<ProductCompanyLink[]>([]);
  readonly selectedCompanyIds = signal<Set<number>>(new Set());

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible()) {
      this.error.set('');
      this.selectedCompanyIds.set(new Set());
      if (this.products().length === 1) {
        this.loadProductLinks(this.products()[0].id);
      } else {
        this.links.set([]);
      }
    }
  }

  private loadProductLinks(productId: number): void {
    this.loading.set(true);
    this.sharing.getProductShares(productId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: res => this.links.set(res.links),
        error: () => this.error.set('Não foi possível carregar os vínculos deste produto.'),
      });
  }

  isSelected(companyId: number): boolean {
    return this.selectedCompanyIds().has(companyId);
  }

  toggleCompany(companyId: number, checked: boolean): void {
    const next = new Set(this.selectedCompanyIds());
    if (checked) {
      next.add(companyId);
    } else {
      next.delete(companyId);
    }
    this.selectedCompanyIds.set(next);
  }

  availableCompanies(): { id: number; name: string; published?: boolean }[] {
    if (this.products().length === 1 && this.links().length > 0) {
      return this.links().map(l => ({ id: l.companyId, name: l.companyName, published: l.ownSitePublished }));
    }
    return this.companies().map(c => ({ id: c.id, name: c.name }));
  }

  submitUnlink(): void {
    const targetIds = [...this.selectedCompanyIds()];
    if (this.submitting() || !targetIds.length || !this.products().length) return;
    this.submitting.set(true);
    this.error.set('');
    this.sharing.unlink({
      productIds: this.products().map(p => p.id),
      targetCompanyIds: targetIds,
    })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: res => {
          this.messages.add({
            severity: 'success',
            summary: 'Desvinculação concluída',
            detail: `${res.unlinkedCount} vínculo(s) removido(s), ${res.ignoredCount} ignorado(s).`,
          });
          this.unlinked.emit(res);
          this.closed.emit();
        },
        error: err => {
          this.error.set(err?.error?.messages?.[0] ?? 'Não foi possível desvincular os produtos.');
        },
      });
  }

  close(): void {
    if (this.submitting()) return;
    this.closed.emit();
  }
}
