import { Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { MessageService } from 'primeng/api';

import { Invitation } from '../../../users/services/user.service';
import { SystemAdminService, SystemCompany } from '../../services/system-admin.service';

@Component({
  selector: 'app-system-admin',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    TableModule,
    TagModule,
  ],
  templateUrl: './system-admin.html',
  styleUrl: './system-admin.scss',
})
export class SystemAdmin implements OnInit {
  readonly companyForm;
  readonly inviteAdminForm;

  companies: SystemCompany[] = [];
  invitations: Invitation[] = [];
  loadingCompanies = true;
  loadingInvitations = true;
  creatingCompany = false;
  invitingAdmin = false;
  resendingId: number | null = null;
  inviteDialogVisible = false;
  selectedCompany: SystemCompany | null = null;

  constructor(
    private readonly fb: FormBuilder,
    private readonly systemAdminService: SystemAdminService,
    private readonly messageService: MessageService,
  ) {
    this.companyForm = this.fb.nonNullable.group({
      companyName: ['', [Validators.required, Validators.maxLength(150)]],
      companyCode: ['', [Validators.maxLength(32)]],
      adminEmail: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    });

    this.inviteAdminForm = this.fb.nonNullable.group({
      email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    });
  }

  ngOnInit(): void {
    this.loadCompanies();
    this.loadInvitations();
  }

  loadCompanies(): void {
    this.loadingCompanies = true;
    this.systemAdminService
      .listCompanies()
      .pipe(finalize(() => (this.loadingCompanies = false)))
      .subscribe({
        next: (companies) => (this.companies = companies),
        error: () => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro ao carregar empresas',
            detail: 'Não foi possível carregar as empresas cadastradas.',
          });
        },
      });
  }

  loadInvitations(): void {
    this.loadingInvitations = true;
    this.systemAdminService
      .listAdminInvitations()
      .pipe(finalize(() => (this.loadingInvitations = false)))
      .subscribe({
        next: (invitations) => (this.invitations = invitations),
        error: () => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro ao carregar convites',
            detail: 'Não foi possível carregar os convites de administradores.',
          });
        },
      });
  }

  createCompanyAndInvite(): void {
    if (this.companyForm.invalid || this.creatingCompany) {
      this.companyForm.markAllAsTouched();
      return;
    }

    const { companyName, companyCode, adminEmail } = this.companyForm.getRawValue();
    this.creatingCompany = true;
    this.systemAdminService
      .createCompanyAndInviteAdmin({
        companyName: companyName.trim(),
        companyCode: companyCode.trim() || null,
        adminEmail: adminEmail.trim(),
      })
      .pipe(finalize(() => (this.creatingCompany = false)))
      .subscribe({
        next: () => {
          this.companyForm.reset();
          this.messageService.add({
            severity: 'success',
            summary: 'Empresa autorizada',
            detail: 'Empresa criada e convite de administrador enviado por e-mail.',
          });
          this.loadCompanies();
          this.loadInvitations();
        },
        error: (error) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Não foi possível autorizar a empresa',
            detail: error.error?.messages?.[0] ?? 'Verifique os dados informados e tente novamente.',
          });
        },
      });
  }

  openInviteDialog(company: SystemCompany): void {
    this.selectedCompany = company;
    this.inviteAdminForm.reset();
    this.inviteDialogVisible = true;
  }

  sendCompanyAdminInvite(): void {
    if (!this.selectedCompany || this.inviteAdminForm.invalid || this.invitingAdmin) {
      this.inviteAdminForm.markAllAsTouched();
      return;
    }

    const email = this.inviteAdminForm.controls.email.value.trim();
    this.invitingAdmin = true;
    this.systemAdminService
      .inviteAdminForCompany(this.selectedCompany.id, email)
      .pipe(finalize(() => (this.invitingAdmin = false)))
      .subscribe({
        next: () => {
          this.inviteDialogVisible = false;
          this.selectedCompany = null;
          this.messageService.add({
            severity: 'success',
            summary: 'Convite enviado',
            detail: 'Convite de administrador enviado por e-mail.',
          });
          this.loadCompanies();
          this.loadInvitations();
        },
        error: (error) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Falha ao enviar convite',
            detail: error.error?.messages?.[0] ?? 'Não foi possível enviar o convite.',
          });
        },
      });
  }

  resendInvitation(invitation: Invitation): void {
    if (this.resendingId !== null || invitation.status === 'ACCEPTED') {
      return;
    }

    this.resendingId = invitation.id;
    this.systemAdminService
      .resendAdminInvitation(invitation.id)
      .pipe(finalize(() => (this.resendingId = null)))
      .subscribe({
        next: () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Convite reenviado',
            detail: 'Um novo link de convite válido por 24 horas foi enviado por e-mail.',
          });
          this.loadCompanies();
          this.loadInvitations();
        },
        error: (error) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Não foi possível reenviar',
            detail: error.error?.messages?.[0] ?? 'Aguarde antes de tentar reenviar novamente.',
          });
        },
      });
  }

  statusLabel(invitation: Invitation): string {
    if (invitation.status === 'ACCEPTED') return 'Aceito';
    if (invitation.status === 'REVOKED') return 'Substituído';
    if (invitation.expired) return 'Expirado';
    return 'Pendente';
  }

  statusSeverity(invitation: Invitation): 'success' | 'warn' | 'danger' | 'secondary' {
    if (invitation.status === 'ACCEPTED') return 'success';
    if (invitation.status === 'REVOKED') return 'secondary';
    if (invitation.expired) return 'danger';
    return 'warn';
  }
}
