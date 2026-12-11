import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { Observable, finalize } from 'rxjs';
import { Supplier, SupplierService } from '../../suppliers/services/supplier.service';
import { LojaIntegradaImportResult, LojaIntegradaService, LojaIntegradaStatus } from './loja-integrada.service';

@Component({
  selector: 'app-loja-integrada',
  imports: [DatePipe, FormsModule, ReactiveFormsModule, ButtonModule, CardModule, DialogModule, SelectModule, TagModule,
    InputTextModule],
  templateUrl: './loja-integrada.html',
  styleUrl: '../integration-panel.scss',
})
export class LojaIntegrada implements OnInit {
  private readonly service = inject(LojaIntegradaService);
  private readonly suppliersService = inject(SupplierService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly status = signal<LojaIntegradaStatus | null>(null);
  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly suppliersLoading = signal(false);
  protected readonly suppliersError = signal(false);
  protected readonly action = signal<'load' | 'save' | 'remove' | 'import' | 'test' | null>(null);
  protected readonly busy = computed(() => this.action() !== null);
  protected editing = false;
  protected importing = false;
  protected supplierId: number | null = null;
  protected removing = false;
  protected readonly feedback = signal('');
  protected readonly error = signal('');
  protected readonly form = new FormGroup({
    token: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2048), Validators.pattern(/^[!-~]+$/)] }),
    expiresOn: new FormControl('', { nonNullable: true }),
  });
  ngOnInit() {
    this.load();
  }

  protected load() {
    this.run('load', this.service.read(), status => this.status.set(status));
  }

  protected save() {
    const { token, expiresOn } = this.form.getRawValue();
    if (this.form.invalid || (!token && !this.status()?.configured)) return;

    this.run('save', this.service.save(token || null, expiresOn || null), status => {
      this.status.set(status);
      this.editing = false;
      this.resetForm();
      this.feedback.set('Configuração salva.');
    });
  }

  protected readonly outcomes = {
    CONNECTED: 'Conexão confirmada',
    REJECTED: 'A Loja Integrada recusou a credencial',
    RATE_LIMITED: 'Limite de consultas atingido',
    UNAVAILABLE: 'Falha de comunicação com a Loja Integrada',
    INVALID_RESPONSE: 'A Loja Integrada retornou dados inválidos',
  };

  protected open(): void {
    this.resetForm();
    this.editing = true;
  }

  protected testConnection(): void {
    if (!this.status()?.configured || this.busy()) return;
    this.run('test', this.service.testConnection(), updated => {
      this.status.set(updated);
      const outcome = updated.lastTest ? this.outcomes[updated.lastTest] : 'Teste concluído';
      this.feedback.set(`${outcome}.`);
    });
  }

  protected openImport(): void {
    this.supplierId = null;
    this.importing = true;
    this.error.set('');
    this.feedback.set('');
    this.loadSuppliers();
  }

  protected confirmImport(): void {
    if (this.supplierId === null || this.busy()) return;
    this.run('import', this.service.importProducts(this.supplierId), result => {
      this.importing = false;
      this.feedback.set(this.importMessage(result));
      this.refreshStatus();
    });
  }

  protected importMessage(result: LojaIntegradaImportResult): string {
    const skipped = result.skippedExisting + result.skippedConflicts + result.skippedInvalid;
    const imported = `${result.importedProducts} ${result.importedProducts === 1 ? 'produto importado' : 'produtos importados'}` +
      ` e ${result.importedVariants} ${result.importedVariants === 1 ? 'variação' : 'variações'}`;
    return skipped === 0 ? `${imported}.` : `${imported}; ${skipped} ${skipped === 1 ? 'item ignorado' : 'itens ignorados'}.`;
  }

  protected resetForm(): void {
    this.removing = false;
    this.error.set('');
    this.form.reset({ token: '', expiresOn: this.status()?.expiresOn ?? '' });
  }

  protected remove(): void {
    this.run('remove', this.service.remove(), () => {
      this.status.set({ configured: false, expiresOn: null, validity: 'NOT_CONFIGURED', lastTest: null, lastTestAt: null });
      this.editing = false;
      this.resetForm();
      this.feedback.set('Credencial removida.');
    });
  }

  private loadSuppliers(): void {
    this.suppliersError.set(false);
    this.suppliersLoading.set(true);
    this.suppliersService.findAll().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.suppliersLoading.set(false))).subscribe({
      next: suppliers => this.suppliers.set(
        suppliers.filter(supplier => supplier.active && supplier.integrationType === 'MANUAL')),
      error: () => this.suppliersError.set(true),
    });
  }

  private refreshStatus(): void {
    this.service.read().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: status => this.status.set(status),
      error: () => undefined,
    });
  }

  private run<T>(action: 'load' | 'save' | 'remove' | 'import' | 'test', operation: Observable<T>, success: (value: T) => void) {
    if (this.busy()) return;
    this.action.set(action);
    this.error.set('');
    this.feedback.set('');
    operation.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.action.set(null))).subscribe({
      next: success,
      error: (error: HttpErrorResponse) => this.error.set(
        error.error?.messages?.[0] ?? 'Não foi possível concluir a operação.'),
    });
  }
}
