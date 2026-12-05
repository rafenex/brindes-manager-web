import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';

import { AuthService, InvitationMetadata } from '../../../../core/auth/auth.service';

export function passwordsMatchValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  if (!password || !confirmPassword) {
    return null;
  }
  return password === confirmPassword ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-accept-invitation',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    PasswordModule,
  ],
  templateUrl: './accept-invitation.html',
  styleUrl: './accept-invitation.scss',
})
export class AcceptInvitation implements OnInit {
  readonly form;

  token = '';
  loading = true;
  submitting = false;
  completed = false;
  loadError = '';
  submitError = '';
  invitation: InvitationMetadata | null = null;

  constructor(
    private readonly fb: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly authService: AuthService,
  ) {
    this.form = this.fb.nonNullable.group(
      {
        name: ['', [Validators.required, Validators.maxLength(120)]],
        password: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]],
        confirmPassword: ['', [Validators.required]],
      },
      { validators: [passwordsMatchValidator] }
    );
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (!this.token) {
      this.loading = false;
      this.loadError = 'Convite inválido ou expirado.';
      return;
    }

    this.authService
      .getInvitation(this.token)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (metadata) => {
          this.invitation = metadata;
        },
        error: (error) => {
          this.loadError = error.error?.messages?.[0] ?? 'Convite inválido ou expirado.';
        },
      });
  }

  get roleLabel(): string {
    return this.invitation?.role === 'ADMIN' ? 'Administrador' : 'Usuário';
  }

  concluirCadastro(): void {
    if (this.form.invalid || this.submitting || !this.invitation) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, password, confirmPassword } = this.form.getRawValue();
    this.submitting = true;
    this.submitError = '';

    this.authService
      .acceptInvitation(this.token, { name: name.trim(), password, confirmPassword })
      .pipe(finalize(() => (this.submitting = false)))
      .subscribe({
        next: () => {
          this.completed = true;
        },
        error: (error) => {
          this.submitError = error.error?.messages?.[0] ?? 'Não foi possível concluir o cadastro.';
        },
      });
  }
}
