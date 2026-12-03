import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { TagModule } from 'primeng/tag';
import { Observable, finalize } from 'rxjs';
import { LojaIntegradaService, LojaIntegradaStatus } from './loja-integrada.service';

@Component({
  selector: 'app-loja-integrada',
  imports: [DatePipe, ReactiveFormsModule, ButtonModule, CardModule, DialogModule, TagModule, InputTextModule],
  templateUrl: './loja-integrada.html',
  styleUrl: '../integration-panel.scss',
})
export class LojaIntegrada implements OnInit {
  private readonly service = inject(LojaIntegradaService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly status = signal<LojaIntegradaStatus | null>(null);
  protected readonly busy = signal(false);
  protected editing = false;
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
    this.run(this.service.read(), status => this.status.set(status));
  }

  protected save() {
    const { token, expiresOn } = this.form.getRawValue();
    if (this.form.invalid || (!token && !this.status()?.configured)) return;

    this.run(this.service.save(token || null, expiresOn || null), status => {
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
  };

  protected open(): void {
    this.resetForm();
    this.editing = true;
  }

  protected resetForm(): void {
    this.removing = false;
    this.error.set('');
    this.form.reset({ token: '', expiresOn: this.status()?.expiresOn ?? '' });
  }

  protected remove(): void {
    this.run(this.service.remove(), () => {
      this.status.set({ configured: false, expiresOn: null, validity: 'NOT_CONFIGURED', lastTest: null, lastTestAt: null });
      this.editing = false;
      this.resetForm();
      this.feedback.set('Credencial removida.');
    });
  }

  private run<T>(operation: Observable<T>, success: (value: T) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.feedback.set('');
    operation.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: success,
      error: (error: HttpErrorResponse) => this.error.set(
        error.error?.messages?.[0] ?? 'Não foi possível concluir a operação.'),
    });
  }
}
