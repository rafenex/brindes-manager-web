import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import { SupplierIntegrationType, SupplierService } from '../../services/supplier.service';

@Component({
  selector: 'app-supplier-form',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, TextareaModule],
  templateUrl: './supplier-form.html',
  styleUrl: './supplier-form.scss',
})
export class SupplierForm implements OnInit {
  private readonly service = inject(SupplierService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  private readonly id = this.route.snapshot.paramMap.get('id');
  readonly editing = this.id !== null;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadFailed = signal(false);
  readonly saveError = signal('');
  readonly active = signal(true);
  readonly readOnly = signal(this.route.snapshot.data['readOnly'] === true);

  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    cnpj: [''],
    phone: [''],
    email: [''],
    website: [''],
    notes: [''],
    integrationType: inject(FormBuilder).control<SupplierIntegrationType>('MANUAL', { nonNullable: true }),
  });

  ngOnInit(): void {
    if (this.id === null) return;

    this.loading.set(true);
    this.service.findById(this.id).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: supplier => {
        if (supplier.integrationType !== 'MANUAL') this.readOnly.set(true);
        if (this.readOnly()) this.form.disable();
        this.active.set(supplier.active);
        this.form.setValue({
          name: supplier.name,
          cnpj: supplier.cnpj ?? '',
          phone: supplier.phone ?? '',
          email: supplier.email ?? '',
          website: supplier.website ?? '',
          notes: supplier.notes ?? '',
          integrationType: supplier.integrationType,
        });
      },
      error: () => this.loadFailed.set(true),
    });
  }

  save(): void {
    if (this.readOnly()) return;
    this.form.markAllAsTouched();
    const values = this.form.getRawValue();
    if (this.form.invalid || !values.integrationType || this.loading() || this.loadFailed() || this.saving()) return;

    this.saving.set(true);
    this.saveError.set('');
    const request = { ...values, integrationType: values.integrationType };
    const result = this.id === null ? this.service.create(request) : this.service.update(this.id, request);

    result.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Sucesso', detail: 'Fornecedor salvo.' });
        void this.router.navigate(['/suppliers']);
      },
      error: error => this.saveError.set(error.status === 404
        ? 'Fornecedor indisponível.'
        : this.service.errorMessage(error, 'Não foi possível salvar o fornecedor.')),
    });
  }
}
