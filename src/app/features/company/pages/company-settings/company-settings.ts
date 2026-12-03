import { finalize } from 'rxjs';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { Company, CompanyService } from '../../services/company.service';

@Component({
  selector: 'app-company-settings',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule],
  templateUrl: './company-settings.html',
  styleUrl: './company-settings.scss',
})
export class CompanySettings implements OnInit, OnDestroy {
  loading = false;
  saving = false;
  loadFailed = false;
  logoLoading = false;
  logoReading = false;
  logoRemoving = false;
  selectedLogo: File | null = null;
  logoPreviewUrl: string | null = null;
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
    });
  }

  ngOnInit(): void {
    this.loadCompany();
  }

  ngOnDestroy(): void {
    this.clearLogoPreview();
  }

  loadCompany(): void {
    this.loading = true;
    this.companyService.findCurrent().pipe(finalize(() => this.loading = false)).subscribe({
      next: company => {
        this.company = company;
        this.form.patchValue({
          name: company.name,
          address: company.address ?? '',
          email: company.email ?? '',
          phone: company.phone ?? '',
        });
        if (company.hasLogo) this.loadLogo();
      },
      error: () => this.loadFailed = true,
    });
  }

  save(): void {
    if (this.form.invalid || this.loading || this.saving || this.loadFailed) return;

    this.loading = true;
    this.companyService.update(this.form.getRawValue()).subscribe({
      next: company => {
        this.company = company;
        this.messageService.add({
          severity: 'success',
          summary: 'Dados da empresa atualizados',
        });
      },
      error: () => this.messageService.add({ severity: 'error', summary: 'Não foi possível salvar os dados da empresa' }),
    });
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    this.selectedLogo = file;
    this.clearLogoPreview();
    this.logoPreviewUrl = URL.createObjectURL(file);
  }

  saveLogo(): void {
    if (!this.selectedLogo || this.logoLoading || this.logoRemoving || this.logoReading) return;

    this.logoLoading = true;
    this.companyService.updateLogo(this.selectedLogo).pipe(finalize(() => this.logoLoading = false)).subscribe({
      next: () => {
        this.selectedLogo = null;
        this.loadLogo();
        this.messageService.add({
          severity: 'success',
          summary: 'Logo atualizada',
        });
      },
      error: () => this.messageService.add({ severity: 'error', summary: 'Não foi possível salvar a logo' }),
    });
  }

  deleteLogo(): void {
    if (this.logoLoading || this.logoRemoving || this.logoReading) return;
    this.logoRemoving = true;
    this.companyService.deleteLogo().pipe(finalize(() => this.logoRemoving = false)).subscribe({
      next: () => {
        this.selectedLogo = null;
        this.clearLogoPreview();
        this.messageService.add({
          severity: 'success',
          summary: 'Logo removida',
        });
      }
    });
  }

  private loadLogo(): void {
    this.logoReading = true;
    this.companyService.getLogo().pipe(finalize(() => this.logoReading = false)).subscribe({
      next: blob => {
        this.clearLogoPreview();
        this.logoPreviewUrl = URL.createObjectURL(blob);
      },
      error: () => this.messageService.add({ severity: 'error', summary: 'Não foi possível carregar a logo' }),
    });
  }

  private clearLogoPreview(): void {
    if (this.logoPreviewUrl) URL.revokeObjectURL(this.logoPreviewUrl);
    this.logoPreviewUrl = null;
  }
}