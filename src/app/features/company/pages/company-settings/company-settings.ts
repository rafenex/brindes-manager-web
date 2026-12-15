import { finalize } from 'rxjs';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { Company, CompanyService } from '../../services/company.service';
import { ImageInput } from '../../../../shared/components/image-input/image-input';

@Component({
  selector: 'app-company-settings',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, ImageInput],
  templateUrl: './company-settings.html',
  styleUrl: './company-settings.scss',
})
export class CompanySettings implements OnInit {
  loading = false;
  saving = false;
  loadFailed = false;
  logoLoading = false;
  logoRemoving = false;
  logoUrl = '';
  company: Company | null = null;

  form;

  constructor(
    private readonly fb: FormBuilder,
    private readonly companyService: CompanyService,
    private readonly messageService: MessageService
  ) {
    this.form = this.fb.nonNullable.group({
      name: ['', Validators.required],
      address: [''],
      email: ['', Validators.email],
      phone: [''],
      publicPrimaryColor: ['', [Validators.pattern(/^$|^#[0-9A-Fa-f]{6}$/)]],
      publicTagline: ['', [Validators.maxLength(160)]],
    });
  }

  ngOnInit(): void {
    this.loadCompany();
  }

  loadCompany(): void {
    this.loading = true;
    this.companyService.findCurrent().pipe(finalize(() => (this.loading = false))).subscribe({
      next: (company) => {
        this.company = company;
        this.logoUrl = company.logoUrl ?? '';
        this.form.patchValue({
          name: company.name,
          address: company.address ?? '',
          email: company.email ?? '',
          phone: company.phone ?? '',
          publicPrimaryColor: company.publicPrimaryColor ?? '',
          publicTagline: company.publicTagline ?? '',
        });
      },
      error: () => (this.loadFailed = true),
    });
  }

  save(): void {
    if (this.form.invalid || this.loading || this.saving || this.loadFailed) return;

    this.saving = true;
    this.companyService.update(this.form.getRawValue()).pipe(finalize(() => (this.saving = false))).subscribe({
      next: (company) => {
        this.company = company;
        this.messageService.add({
          severity: 'success',
          summary: 'Dados da empresa atualizados',
        });
      },
      error: () =>
        this.messageService.add({
          severity: 'error',
          summary: 'Não foi possível salvar os dados da empresa',
        }),
    });
  }

  onLogoUploaded(url: string): void {
    this.logoUrl = url;
    this.saveLogoUrl();
  }

  saveLogoUrl(): void {
    const trimmed = this.logoUrl.trim();
    if (!trimmed || this.logoLoading || this.logoRemoving) return;

    this.logoLoading = true;
    this.companyService.updateLogoUrl(trimmed).pipe(finalize(() => (this.logoLoading = false))).subscribe({
      next: (company) => {
        this.company = company;
        this.logoUrl = company.logoUrl ?? '';
        this.messageService.add({
          severity: 'success',
          summary: 'Logo atualizada',
        });
      },
      error: (error) =>
        this.messageService.add({
          severity: 'error',
          summary: 'Não foi possível salvar a logo',
          detail: error.error?.messages?.[0] ?? 'Verifique a URL informada.',
        }),
    });
  }

  deleteLogo(): void {
    if (this.logoLoading || this.logoRemoving) return;
    if (!this.company?.hasLogo && !this.company?.logoUrl) {
      this.logoUrl = '';
      return;
    }
    this.logoRemoving = true;
    this.companyService.deleteLogo().pipe(finalize(() => (this.logoRemoving = false))).subscribe({
      next: () => {
        this.logoUrl = '';
        if (this.company) {
          this.company = { ...this.company, hasLogo: false, logoUrl: null };
        }
        this.messageService.add({
          severity: 'success',
          summary: 'Logo removida',
        });
      },
      error: () =>
        this.messageService.add({
          severity: 'error',
          summary: 'Não foi possível remover a logo',
        }),
    });
  }
}
