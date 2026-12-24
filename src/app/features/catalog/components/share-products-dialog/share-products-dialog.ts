import { Component, OnChanges, SimpleChanges, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { finalize, forkJoin } from 'rxjs';
import { Category, CategoryService } from '../../../categories/services/category.service';
import { Supplier, SupplierService } from '../../../suppliers/services/supplier.service';
import { CatalogProduct } from '../../services/catalog.service';
import {
  CatalogSharingService,
  CategoryStrategy,
  ShareCompanySummary,
  ShareProductsResult,
  ShareTargetRequest,
} from '../../services/catalog-sharing.service';

interface TargetConfig {
  company: ShareCompanySummary;
  selected: boolean;
  loading: boolean;
  suppliers: Supplier[];
  categories: Category[];
  supplierId: number | null;
  newSupplierName: string;
  categoryStrategy: CategoryStrategy;
  targetCategoryId: number | null;
}

@Component({
  selector: 'app-share-products-dialog',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, SelectModule],
  templateUrl: './share-products-dialog.html',
  styleUrl: './share-products-dialog.scss',
})
export class ShareProductsDialog implements OnChanges {
  private readonly sharing = inject(CatalogSharingService);
  private readonly supplierService = inject(SupplierService);
  private readonly categoryService = inject(CategoryService);
  private readonly messages = inject(MessageService);

  readonly visible = input(false);
  readonly sourceCompanyId = input<number | null>(null);
  readonly sourceCompanyName = input<string>('');
  readonly products = input<CatalogProduct[]>([]);
  readonly companies = input<ShareCompanySummary[]>([]);

  readonly closed = output<void>();
  readonly completed = output<ShareProductsResult>();

  readonly copySourcePrice = signal(true);
  readonly copySalePrice = signal(true);
  readonly copyMarkup = signal(true);
  readonly submitting = signal(false);
  readonly result = signal<ShareProductsResult | null>(null);
  readonly error = signal('');
  readonly targetConfigs = signal<TargetConfig[]>([]);

  readonly strategyOptions = [
    { label: 'Reutilizar ou criar categoria por nome', value: 'MATCH_OR_CREATE' as CategoryStrategy },
    { label: 'Selecionar categoria específica', value: 'FIXED_CATEGORY' as CategoryStrategy },
  ];

  readonly selectedTargets = computed(() => this.targetConfigs().filter(t => t.selected));

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['visible'] && this.visible()) || changes['companies'] || changes['sourceCompanyId']) {
      if (this.visible()) {
        this.resetDialog();
      }
    }
  }

  private resetDialog(): void {
    this.copySourcePrice.set(true);
    this.copySalePrice.set(true);
    this.copyMarkup.set(true);
    this.result.set(null);
    this.error.set('');
    this.submitting.set(false);
    const sourceId = this.sourceCompanyId();
    const targets: TargetConfig[] = this.companies()
      .filter(c => c.id !== sourceId)
      .map(company => ({
        company,
        selected: false,
        loading: false,
        suppliers: [],
        categories: [],
        supplierId: null,
        newSupplierName: '',
        categoryStrategy: 'MATCH_OR_CREATE',
        targetCategoryId: null,
      }));
    this.targetConfigs.set(targets);
  }

  toggleTarget(config: TargetConfig, checked: boolean): void {
    config.selected = checked;
    this.targetConfigs.set([...this.targetConfigs()]);
    if (checked && !config.loading && config.suppliers.length === 0 && config.categories.length === 0) {
      config.loading = true;
      forkJoin({
        suppliers: this.supplierService.findAll(config.company.id),
        categories: this.categoryService.findAll(config.company.id),
      })
        .pipe(finalize(() => {
          config.loading = false;
          this.targetConfigs.set([...this.targetConfigs()]);
        }))
        .subscribe({
          next: ({ suppliers, categories }) => {
            config.suppliers = suppliers.filter(s => s.active);
            config.categories = categories.filter(c => c.active);
            if (config.suppliers.length > 0 && config.supplierId === null) {
              config.supplierId = config.suppliers[0].id;
            }
          },
          error: () => {
            this.error.set(`Não foi possível carregar fornecedores e categorias de ${config.company.name}.`);
          },
        });
    }
  }

  canSubmit(): boolean {
    if (this.submitting() || !this.sourceCompanyId() || !this.products().length) return false;
    const selected = this.selectedTargets();
    if (!selected.length) return false;
    return selected.every(t => {
      const hasSupplier = t.supplierId !== null || t.newSupplierName.trim().length > 0;
      const hasCategory = t.categoryStrategy === 'MATCH_OR_CREATE' || t.targetCategoryId !== null;
      return !t.loading && hasSupplier && hasCategory;
    });
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const sourceId = this.sourceCompanyId()!;
    const targets: ShareTargetRequest[] = this.selectedTargets().map(t => ({
      companyId: t.company.id,
      supplierId: t.newSupplierName.trim() ? null : t.supplierId,
      newSupplierName: t.newSupplierName.trim() || null,
      categoryStrategy: t.categoryStrategy,
      targetCategoryId: t.categoryStrategy === 'FIXED_CATEGORY' ? t.targetCategoryId : null,
    }));

    this.submitting.set(true);
    this.error.set('');
    this.sharing.share({
      sourceCompanyId: sourceId,
      productIds: this.products().map(p => p.id),
      promoteCuratedContent: true,
      copySourcePrice: this.copySourcePrice(),
      copySalePrice: this.copySalePrice(),
      copyMarkup: this.copyMarkup(),
      targets,
    })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: res => {
          this.result.set(res);
          this.messages.add({
            severity: res.errorCount > 0 ? 'warn' : 'success',
            summary: 'Compartilhamento concluído',
            detail: `${res.sharedCount} compartilhado(s), ${res.ignoredCount} ignorado(s), ${res.errorCount} erro(s).`,
          });
          this.completed.emit(res);
        },
        error: err => {
          const detail = err?.error?.messages?.[0] ?? 'Não foi possível concluir o compartilhamento.';
          this.error.set(detail);
        },
      });
  }

  close(): void {
    if (this.submitting()) return;
    this.closed.emit();
  }
}
