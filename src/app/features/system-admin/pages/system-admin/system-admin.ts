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
  readonly domainForm;
  readonly codeForm;

  companies: SystemCompany[] = [];
  invitations: Invitation[] = [];
  loadingCompanies = true;
  loadingInvitations = true;
  creatingCompany = false;
  invitingAdmin = false;
  savingDomain = false;
  savingCode = false;
  resendingId: number | null = null;
  inviteDialogVisible = false;
  domainDialogVisible = false;
  codeDialogVisible = false;
  selectedCompany: SystemCompany | null = null;
  latestInviteLink: { email: string; companyName: string; link: string } | null = null;
  inviteLinksById: Record<number, string> = {};

  constructor(
    private readonly fb: FormBuilder,
    private readonly systemAdminService: SystemAdminService,
    private readonly messageService: MessageService,
  ) {
    this.companyForm = this.fb.nonNullable.group({
      companyName: ['', [Validators.required, Validators.maxLength(150)]],
      companyCode: ['', [Validators.maxLength(32)]],
      publicDomain: ['', [Validators.maxLength(255)]],
      adminEmail: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    });

    this.inviteAdminForm = this.fb.nonNullable.group({
      email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    });

    this.domainForm = this.fb.nonNullable.group({
      publicDomain: ['', [Validators.maxLength(255)]],
    });

    this.codeForm = this.fb.nonNullable.group({
      code: ['', [Validators.maxLength(32)]],
    });
  }

  ngOnInit(): void {
    this.loadCompanies();
    this.loadInvitations();
  }

  openCodeDialog(company: SystemCompany): void {
    this.selectedCompany = company;
    this.codeForm.reset({ code: company.code ?? '' });
    this.codeDialogVisible = true;
  }

  saveCompanyCode(): void {
    if (!this.selectedCompany || this.codeForm.invalid || this.savingCode) return;
    const rawCode = this.codeForm.getRawValue().code.trim();
    this.savingCode = true;
    this.systemAdminService
      .updateCompanyCode(this.selectedCompany.id, rawCode || null)
      .pipe(finalize(() => (this.savingCode = false)))
      .subscribe({
        next: (updated) => {
          this.companies = this.companies.map((c) => (c.id === updated.id ? updated : c));
          this.codeDialogVisible = false;
          this.messageService.add({
            severity: 'success',
            summary: 'Código atualizado',
            detail: updated.code
              ? `Código da empresa definido como ${updated.code}.`
              : 'Código da empresa removido.',
          });
        },
        error: (err) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Não foi possível atualizar o código',
            detail: err?.error?.messages?.[0] ?? 'Verifique o código informado.',
          });
        },
      });
  }

  openDomainDialog(company: SystemCompany): void {
    this.selectedCompany = company;
    this.domainForm.reset({ publicDomain: company.publicDomain ?? '' });
    this.domainDialogVisible = true;
  }

  savePublicDomain(): void {
    if (!this.selectedCompany || this.domainForm.invalid || this.savingDomain) return;
    const rawDomain = this.domainForm.getRawValue().publicDomain.trim();
    this.savingDomain = true;
    this.systemAdminService
      .updatePublicDomain(this.selectedCompany.id, rawDomain || null)
      .pipe(finalize(() => (this.savingDomain = false)))
      .subscribe({
        next: (updated) => {
          this.companies = this.companies.map((c) => (c.id === updated.id ? updated : c));
          this.domainDialogVisible = false;
          this.messageService.add({
            severity: 'success',
            summary: 'Domínio atualizado',
            detail: updated.publicDomain
              ? `Domínio público definido como ${updated.publicDomain}.`
              : 'Domínio público removido.',
          });
        },
        error: (err) => {
          this.messageService.add({
            severity: 'error',
            summary: 'Não foi possível atualizar o domínio',
            detail: err?.error?.messages?.[0] ?? 'Verifique o domínio informado.',
          });
        },
      });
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

    const { companyName, companyCode, publicDomain, adminEmail } = this.companyForm.getRawValue();
    this.creatingCompany = true;
    this.systemAdminService
      .createCompanyAndInviteAdmin({
        companyName: companyName.trim(),
        companyCode: companyCode.trim() || null,
        publicDomain: publicDomain.trim() || null,
        adminEmail: adminEmail.trim(),
      })
      .pipe(finalize(() => (this.creatingCompany = false)))
      .subscribe({
        next: (response) => {
          this.companyForm.reset();
          this.recordInviteLink(response.invitation);
          this.messageService.add({
            severity: 'success',
            summary: 'Empresa autorizada',
            detail: response.invitation.invitationLink
              ? 'Empresa criada. Copie o link do convite exibido na tela para ativar o administrador.'
              : 'Empresa criada e convite de administrador enviado por e-mail.',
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
        next: (invitation) => {
          this.inviteDialogVisible = false;
          this.selectedCompany = null;
          this.recordInviteLink(invitation);
          this.messageService.add({
            severity: 'success',
            summary: 'Convite gerado',
            detail: invitation.invitationLink
              ? 'Convite gerado. Copie o link exibido na tela para ativar o administrador.'
              : 'Convite de administrador enviado por e-mail.',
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
        next: (updated) => {
          this.recordInviteLink(updated);
          this.messageService.add({
            severity: 'success',
            summary: 'Convite reenviado',
            detail: updated.invitationLink
              ? 'Novo link de convite gerado. Copie o link exibido na tela.'
              : 'Um novo link de convite válido por 24 horas foi enviado por e-mail.',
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

  private recordInviteLink(invitation: Invitation): void {
    if (!invitation.invitationLink) return;
    this.inviteLinksById[invitation.id] = invitation.invitationLink;
    this.latestInviteLink = {
      email: invitation.email,
      companyName: invitation.companyName,
      link: invitation.invitationLink,
    };
  }

  copyInviteLink(link: string): void {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(link).then(
        () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Link copiado',
            detail: 'Link de convite copiado para a área de transferência.',
          });
        },
        () => this.fallbackCopy(link)
      );
      return;
    }
    this.fallbackCopy(link);
  }

  private fallbackCopy(link: string): void {
    const input = document.createElement('textarea');
    input.value = link;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
    this.messageService.add({
      severity: 'success',
      summary: 'Link copiado',
      detail: 'Link de convite copiado para a área de transferência.',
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
