import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AuthService } from '../../../../core/auth/auth.service';

@Component({
  selector: 'app-password-reset',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule],
  templateUrl: './password-reset.html',
  styleUrl: '../login/login.scss',
})
export class PasswordReset {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute).snapshot;
  readonly resetting = this.route.data['reset'] === true;
  private token = this.route.fragment ?? '';
  readonly missingLink = this.resetting && !/^[\w-]{43}$/.test(this.token);
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly error = signal('');
  readonly email = new FormControl('', { nonNullable: true, validators: [
    Validators.required, Validators.email, Validators.maxLength(160),
  ] });
  readonly emailForm = new FormGroup({ email: this.email });
  readonly passwords = new FormGroup({
    password: new FormControl('', { nonNullable: true, validators: [
      Validators.required, Validators.pattern(/^(?:[0-9]{4}|.{6,})$/),
    ] }),
    confirmPassword: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  submit(): void {
    if (this.busy() || this.done() || this.missingLink) return;
    const { password, confirmPassword } = this.passwords.getRawValue();
    if (this.resetting ? this.passwords.invalid || password !== confirmPassword : this.email.invalid) return;
    this.error.set('');
    this.busy.set(true);
    const request = this.resetting
      ? this.auth.resetPassword(this.token, password, confirmPassword)
      : this.auth.forgotPassword(this.email.value);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        this.token = '';
        this.passwords.reset();
        this.done.set(true);
      },
      error: err => {
        if (err.status === 429) this.error.set('Muitas tentativas. Aguarde 15 minutos.');
        else if (this.resetting && err.status === 400)
          this.error.set('Confira a regra de senha do seu perfil. Se o link expirou ou já foi usado, solicite outro.');
        else this.error.set('Não foi possível concluir a solicitação. Tente novamente mais tarde.');
      },
    });
  }
}
