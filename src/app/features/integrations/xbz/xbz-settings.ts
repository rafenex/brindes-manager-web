import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { TagModule } from 'primeng/tag';
import { Observable, finalize } from 'rxjs';
import { CatalogService } from '../../catalog/services/catalog.service';
import { XbzSettingsService, XbzStatus } from './xbz-settings.service';

@Component({
  selector: 'app-xbz-settings',
  imports: [RouterLink, DatePipe, ButtonModule, CardModule, DialogModule, TagModule, InputTextModule, ReactiveFormsModule],
  templateUrl: './xbz-settings.html',
  styleUrl: '../integration-panel.scss',
})
export class XbzSettingsPanel implements OnInit {
  private readonly service = inject(XbzSettingsService);
  private readonly catalog = inject(CatalogService);
  protected readonly status = signal<XbzStatus | null>(null);
  protected readonly action = signal<'load' | 'save' | 'remove' | 'sync' | null>(null);
  protected readonly busy = computed(() => this.action() !== null);
  protected editing = false;
  protected removing = false;
  protected readonly feedback = signal('');
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    authenticationCnpj: ['', [Validators.required, Validators.pattern(/\S/)]],
    token: [''],
  });

  protected readonly outcomes: Record<string, string> = {
    CONNECTED: 'Sincronização concluída',
    INVALID_CATALOG: 'Catálogo recebido inválido',
    AUTHENTICATION_REJECTED: 'A XBZ recusou a credencial',
    ACCESS_DENIED_OR_QUOTA: 'Acesso recusado ou cota externa atingida',
    PROVIDER_ERROR: 'A XBZ retornou um erro',
    COMMUNICATION_ERROR: 'Falha de comunicação com a XBZ',
  };

  protected open(): void {
    this.resetForm();
    this.editing = true;
  }

  protected resetForm(): void {
    this.removing = false;
    this.error.set('');
    this.form.reset({ authenticationCnpj: this.status()?.settings?.authenticationCnpj ?? '', token: '' });
  }

  protected remove(): void {
    this.run('remove', this.service.remove(), () => {
      this.editing = false;
      this.resetForm();
      this.status.update(status => status ? { ...status, settings: null, lastOperation: null } : status);
      this.feedback.set('Credenciais removidas.');
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.run('load', this.service.read(), status => this.status.set(status));
  }

  protected save(): void {
    const status = this.status();
    const { authenticationCnpj, token } = this.form.getRawValue();
    if (!status || this.form.invalid || (!status.settings?.hasToken && !token.trim())) return;
    this.run('save', this.service.save(authenticationCnpj, token), updated => {
      this.status.set(updated);
      this.editing = false;
      this.resetForm();
      this.feedback.set('Configuração XBZ salva.');
    });
  }

  protected sync(): void {
    const status = this.status();
    if (!status?.supplierId || !status.settings?.hasToken || this.busy()) return;

    this.action.set('sync');
    this.error.set('');
    this.feedback.set('Sincronizando catálogo XBZ…');
    this.catalog.sync(String(status.supplierId)).pipe(finalize(() => {
      this.action.set(null);
      this.run('load', this.service.read(), updated => this.status.set(updated));
    })).subscribe({
      next: () => this.feedback.set('Catálogo XBZ sincronizado.'),
      error: error => {
        this.feedback.set('');
        this.showError(error);
      },
    });
  }

  private run<T>(action: 'load' | 'save' | 'remove', operation: Observable<T>, success: (value: T) => void): void {
    if (this.busy()) return;
    this.action.set(action);
    operation.pipe(finalize(() => this.action.set(null))).subscribe({
      next: success,
      error: error => this.showError(error),
    });
  }

  private showError(error: HttpErrorResponse): void {
    if (error.status === 429) {
      this.error.set('Limite diário local de requisições atingido.');
      return;
    }
    const messages: unknown = error.error?.messages;
    this.error.set(Array.isArray(messages) && messages.length
      ? messages.join(' ') : 'A configuração XBZ está indisponível.');
  }
}
