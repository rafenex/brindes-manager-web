import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Observable, finalize } from 'rxjs';
import { LojaIntegradaService, LojaIntegradaStatus } from './loja-integrada.service';

@Component({
  selector: 'app-loja-integrada',
  imports: [DatePipe, ReactiveFormsModule, ButtonModule, InputTextModule],
  templateUrl: './loja-integrada.html',
  styleUrl: './loja-integrada.scss',
})
export class LojaIntegrada implements OnInit {
  private readonly service = inject(LojaIntegradaService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly status = signal<LojaIntegradaStatus | null>(null);
  protected readonly busy = signal(false);
  protected readonly feedback = signal('');
  protected readonly error = signal('');
  protected readonly form = new FormGroup({
    token: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2048), Validators.pattern(/^[!-~]+$/)] }),
    expiresOn: new FormControl('', { nonNullable: true }),
  });
  protected readonly validityLabels = {
    NOT_CONFIGURED: 'Sem credencial',
    UNKNOWN: 'Data não informada',
    WITHIN_DATE: 'Dentro do prazo informado',
    EXPIRED: 'Prazo informado vencido',
  };
  protected readonly testLabels = {
    CONNECTED: 'Conexão confirmada',
    REJECTED: 'Credencial rejeitada pela Loja Integrada',
    RATE_LIMITED: 'Limite de consultas atingido',
    UNAVAILABLE: 'Não foi possível consultar a Loja Integrada',
  };

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.run(this.service.read(), status => this.apply(status));
  }

  protected save() {
    const { token, expiresOn } = this.form.getRawValue();
    if (this.form.invalid || (!token && !this.status()?.configured)) return;

    this.run(this.service.save(token || null, expiresOn || null), status => {
      this.apply(status);
      this.feedback.set('Configuração salva.');
    });
  }

  protected test() {
    this.run(this.service.test(), status => this.status.set(status));
  }

  protected confirmRemove() {
    this.confirmation.confirm({
      header: 'Remover Personal Token',
      message: 'Remover a credencial salva para esta empresa?',
      acceptLabel: 'Remover',
      rejectLabel: 'Cancelar',
      accept: () => this.run(this.service.remove(), () => {
        this.apply({ configured: false, expiresOn: null, validity: 'NOT_CONFIGURED', lastTest: null, lastTestAt: null });
        this.feedback.set('Configuração removida.');
      }),
    });
  }

  private apply(status: LojaIntegradaStatus) {
    this.status.set(status);
    this.form.reset({ token: '', expiresOn: status.expiresOn ?? '' });
  }

  private run<T>(operation: Observable<T>, success: (value: T) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.feedback.set('');
    operation.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: success,
      error: (error: HttpErrorResponse) => this.error.set(
        error.status === 503 ? 'Proteção das credenciais indisponível.' : 'Não foi possível concluir a operação.'),
    });
  }
}
