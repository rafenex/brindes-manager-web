import { Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ConfirmationService, MessageService } from 'primeng/api';
import { finalize } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';

import { Invitation, User, UserService } from '../../services/user.service';

@Component({
  selector: 'app-user-list',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    TableModule,
    ButtonModule,
    InputTextModule,
    TagModule,
  ],
  templateUrl: './user-list.html',
  styleUrl: './user-list.scss',
})
export class UserList implements OnInit {

  users: User[] = [];
  invitations: Invitation[] = [];
  loading = true;
  loadingInvitations = false;
  loadFailed = false;
  deletingId: number | null = null;
  inviting = false;
  resendingId: number | null = null;

  readonly inviteEmail = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email, Validators.maxLength(160)],
  });

  constructor(
    private readonly userService: UserService,
    private readonly router: Router,
    readonly authService: AuthService,
    private readonly confirmationService: ConfirmationService,
    private readonly messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.loadUsers();
    this.loadInvitations();
  }

  loadUsers(): void {
    this.loading = true;
    this.loadFailed = false;

    this.userService.findAll().subscribe({
      next: (users) => {
        this.users = users;
        this.loading = false;
      },
      error: () => {
        this.loadFailed = true;
        this.loading = false;
      }
    });
  }

  loadInvitations(): void {
    if (!this.authService.isAdmin() || !this.userService.listInvitations) {
      return;
    }
    this.loadingInvitations = true;
    this.userService
      .listInvitations()
      .pipe(finalize(() => (this.loadingInvitations = false)))
      .subscribe({
        next: (invitations) => {
          this.invitations = invitations;
        },
        error: () => {
          this.invitations = [];
        },
      });
  }

  inviteUser(): void {
    if (!this.authService.isAdmin() || this.inviteEmail.invalid || this.inviting) {
      this.inviteEmail.markAsTouched();
      return;
    }

    const email = this.inviteEmail.value.trim();
    this.inviting = true;
    this.userService
      .inviteUser(email)
      .pipe(finalize(() => (this.inviting = false)))
      .subscribe({
        next: () => {
          this.inviteEmail.reset();
          this.messageService.add({
            severity: 'success',
            summary: 'Convite enviado',
            detail: 'O convite para usuário comum foi enviado por e-mail.',
          });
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
    if (!this.authService.isAdmin() || this.resendingId !== null || invitation.status === 'ACCEPTED') {
      return;
    }

    this.resendingId = invitation.id;
    this.userService
      .resendInvitation(invitation.id)
      .pipe(finalize(() => (this.resendingId = null)))
      .subscribe({
        next: () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Convite reenviado',
            detail: 'Novo link de confirmação válido por 24 horas enviado por e-mail.',
          });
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

  canManage(user: User): boolean {
    const actorId = this.authService.getUserId();
    const superAdminTarget = user.role === 'SUPER_ADMIN' && !this.authService.isSuperAdmin?.();
    return this.authService.isAdmin() && !superAdminTarget && Number.isSafeInteger(actorId) && actorId !== user.id;
  }

  editUser(user: User): void {
    if (this.canManage(user)) {
      this.router.navigate(['/users', user.id, 'edit']);
    }
  }

  deleteUser(user: User): void {
    if (!this.canManage(user) || this.deletingId !== null) {
      return;
    }

    this.confirmationService.confirm({
      header: 'Excluir usuário',
      message: `Excluir ${user.name} (${user.email})? Essa conta perderá acesso ao sistema.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      accept: () => {
        if (this.deletingId !== null) return;
        if (!this.canManage(user)) {
          return;
        }
        this.deletingId = user.id;
        this.userService.delete(user.id).pipe(finalize(() => this.deletingId = null)).subscribe({
          next: () => {
            this.users = this.users.filter(({ id }) => id !== user.id);
            this.messageService.add({ severity: 'success', summary: 'Usuário excluído' });
            this.loadUsers();
          },
          error: (error) => {
            this.messageService.add({
              severity: 'error',
              summary: 'Falha ao excluir usuário',
              detail: error.error?.messages?.[0] ?? 'Não foi possível excluir o usuário.',
            });
          },
        });
      },
    });
  }

  newUser(): void {
    if (this.authService.isAdmin()) {
      this.router.navigate(['/users']);
    }
  }
}
