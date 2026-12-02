import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { XbzCatalogService, XbzSyncSummary } from '../../../xbz-catalog/services/xbz-catalog.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize } from 'rxjs';
import { XbzOutcome, XbzQuota, XbzSettings, XbzSettingsService } from '../../services/xbz-settings.service';

const results: Record<XbzOutcome, string> = {
  CONNECTED: 'Conexão bem-sucedida.',
  AUTHENTICATION_REJECTED: 'A XBZ recusou a autenticação. Confira o CNPJ de autenticação e o token.',
  ACCESS_DENIED_OR_QUOTA: 'A XBZ recusou o acesso. Verifique a cota diária da XBZ e a permissão da credencial.',
  PROVIDER_ERROR: 'A XBZ apresentou uma falha. A conexão não pôde ser confirmada.',
  COMMUNICATION_ERROR: 'A conexão com a XBZ não pôde ser confirmada.',
};

@Component({
  selector: 'app-xbz-settings',
  imports: [RouterLink, DatePipe, ButtonModule, InputTextModule, ReactiveFormsModule],
  templateUrl: './xbz-settings.html',
  styles: `
    :host { display: block; margin-top: 2rem; }
    .fields { display: grid; gap: 1rem; }
    label { display: block; margin-bottom: 0.25rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1rem; }
  `,
})
export class XbzSettingsPanel implements OnInit {
  private readonly service = inject(XbzSettingsService);
  private readonly catalog = inject(XbzCatalogService);
  readonly lastSync = signal<XbzSyncSummary | null>(null);
  readonly supplierId = input.required<string>();
  readonly form = inject(FormBuilder).nonNullable.group({
    authenticationCnpj: ['', [Validators.required, Validators.pattern(/\S/)]],
    token: [''],
  });
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly hasToken = signal(false);
  readonly quota = signal<XbzQuota | null>(null);
  readonly feedback = signal('');

  ngOnInit(): void {
    this.service.read(this.supplierId()).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: settings => {
        this.apply(settings);
        this.loaded.set(true);
      },
      error: error => this.showError(error),
    });
  }

  save(): void {
    if (this.busy() || !this.loaded()) return;

    const { authenticationCnpj, token } = this.form.getRawValue();
    if (this.form.invalid || (!this.hasToken() && !token.trim())) {
      this.feedback.set('Informe o CNPJ de autenticação e o token.');
      return;
    }
    this.busy.set(true);
    this.feedback.set('');
    this.service.save(this.supplierId(), authenticationCnpj, token).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: settings => {
        this.apply(settings);
        this.feedback.set('Configuração XBZ salva.');
      },
      error: error => this.showError(error),
    });
  }

  test(): void {
    if (this.busy() || !this.loaded() || !this.hasToken()) return;

    this.busy.set(true);
    this.feedback.set('');
    this.service.test(this.supplierId()).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: result => {
        this.quota.set(result.quota);
        this.feedback.set(results[result.outcome]);
      },
      error: error => this.showError(error),
    });
  }

  sync(): void {
    if (this.busy() || !this.loaded() || !this.hasToken()) return;

    this.busy.set(true);
    this.feedback.set('Sincronizando catálogo XBZ…');
    this.catalog.sync(this.supplierId()).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: result => {
        this.quota.set(result.quota);
        this.lastSync.set(result.lastSync);
        this.feedback.set('Catálogo XBZ sincronizado.');
      },
      error: error => this.showError(error),
    });
  }
  private apply(settings: XbzSettings): void {
    this.form.reset({ authenticationCnpj: settings.authenticationCnpj ?? '', token: '' });
    this.hasToken.set(settings.hasToken);
    this.quota.set(settings.quota);
  }

  private showError(error: HttpErrorResponse): void {
    if (error.status === 429) {
      this.quota.set(error.error.quota);
      this.feedback.set('Limite diário local de requisições atingido.');
      return;
    }
    const messages: unknown = error.error?.messages;
    this.feedback.set(Array.isArray(messages) && messages.length
      ? messages.join(' ') : 'A configuração XBZ está indisponível.');
  }
}
