import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { finalize, Observable } from 'rxjs';

interface GmailStatus {
  configured: boolean;
  connected: boolean;
  mailbox: string | null;
  sender: string | null;
  automatic: boolean;
  schedulerEnabled: boolean;
  lastSyncAt: string | null;
  imported: number;
  error: string | null;
  authorizationFailed: boolean;
}

@Component({
  selector: 'app-gmail',
  imports: [DatePipe, FormsModule, ButtonModule, CardModule, DialogModule, InputTextModule, TagModule, RouterLink],
  styleUrl: '../integration-panel.scss',
  styles: '.gmail-schedule { gap: .625rem; align-items: baseline; }',
  template: `
    <p-card header="Gmail" subheader="Recebimento de orçamentos da Loja Integrada">
      @if (status(); as gmail) {
        <p-tag [severity]="gmail.connected ? 'success' : gmail.authorizationFailed ? 'warn' : 'secondary'"
          [value]="gmail.connected ? 'Conectado' : gmail.authorizationFailed ? 'Autorização pendente' : 'Desconectado'" />
        @if (gmail.mailbox) { <p>{{ gmail.mailbox }}</p> }
        @if (gmail.lastSyncAt) {
          <p>Última consulta em {{ gmail.lastSyncAt | date:'short' }} · {{ gmail.imported }} importados</p>
        }
        @if (gmail.error) { <p role="alert">{{ gmail.error }}</p> }
        @if (gmail.automatic && !gmail.schedulerEnabled) { <p>Consulta automática desativada neste ambiente.</p> }
        <div class="actions">
          <p-button label="Configurar" [disabled]="!!action()" (onClick)="open()" />
          @if (gmail.configured && !gmail.connected) {
            <p-button label="Conectar" [loading]="action() === 'connect'" [disabled]="!!action()" (onClick)="connect()" />
          }
          @if (gmail.connected || gmail.mailbox) {
            <p-button label="Desconectar" severity="secondary" [loading]="action() === 'disconnect'"
              [disabled]="!!action()" (onClick)="disconnect()" />
          }
          @if (gmail.connected) {
            <button pButton type="button" [loading]="action() === 'sync'" [disabled]="!!action()"
              (click)="sync()">Consultar orçamentos</button>
          }
          @if (gmail.configured) {
            <a routerLink="/orders/imports" class="p-button p-button-text">Importações pendentes</a>
          }
        </div>
      } @else if (action() === 'load') {
        <p role="status">Carregando configuração do Gmail…</p>
      } @else {
        <p-button label="Tentar novamente" (onClick)="load()" />
      }
      @if (action() === 'sync') { <p role="status">Consultando mensagens de orçamento…</p> }
      @if (!editing && feedback()) { <p role="status">{{ feedback() }}</p> }
      @if (!editing && error()) { <p role="alert">{{ error() }}</p> }
    </p-card>
    <p-dialog header="Credenciais · Gmail" [(visible)]="editing" [modal]="true"
      [closable]="!action()" [closeOnEscape]="!action()" [draggable]="false" [resizable]="false"
      [style]="{ width: '30rem', maxWidth: 'calc(100vw - 2rem)' }" (onHide)="resetCredentials()">
      @if (error()) { <p role="alert">{{ error() }}</p> }
      <form (ngSubmit)="save()">
        <div class="field">
          <label for="gmail-client-id">ID do cliente OAuth</label>
          <input pInputText id="gmail-client-id" name="clientId" [(ngModel)]="clientId" autocomplete="off" />
        </div>
        <div class="field">
          <label for="gmail-secret">Segredo do cliente OAuth</label>
          <input pInputText id="gmail-secret" name="clientSecret" type="password" [(ngModel)]="clientSecret" autocomplete="new-password" />
          @if (status()?.configured) { <small>Deixe as credenciais em branco para mantê-las.</small> }
        </div>
        <div class="field">
          <label for="gmail-sender">Remetente dos e-mails de orçamento</label>
          <input pInputText id="gmail-sender" name="sender" type="email" [(ngModel)]="sender" required />
        </div>
        <label class="actions gmail-schedule">
          <input type="checkbox" name="automatic" [(ngModel)]="automatic" />
          Consultar a cada cinco minutos
        </label>
        <div class="actions dialog-actions">
          <p-button type="button" label="Cancelar" severity="secondary" [disabled]="!!action()" (onClick)="editing = false" />
          <p-button type="submit" label="Salvar" [loading]="action() === 'save'" [disabled]="!!action() || !sender" />
        </div>
      </form>
    </p-dialog>
  `,
})
export class GmailPanel implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly url = '/api/integrations/gmail';
  readonly status = signal<GmailStatus | null>(null);
  readonly action = signal<string | null>(null);
  readonly error = signal('');
  readonly feedback = signal('');
  editing = false;
  clientId = '';
  clientSecret = '';
  sender = '';
  automatic = false;

  ngOnInit(): void {
    this.load();
    if (this.route.snapshot.queryParamMap.get('gmail') === 'error') {
      this.error.set('A conexão com o Gmail não foi concluída.');
    }
  }

  load(): void {
    this.run('load', this.http.get<GmailStatus>(this.url), result => this.status.set(result));
  }

  resetCredentials(): void {
    this.clientId = '';
    this.clientSecret = '';
  }

  open(): void {
    this.resetCredentials();
    this.sender = this.status()?.sender ?? '';
    this.automatic = this.status()?.automatic ?? false;
    this.error.set('');
    this.editing = true;
  }

  save(): void {
    this.run('save', this.http.put<GmailStatus>(this.url, {
      clientId: this.clientId, clientSecret: this.clientSecret, sender: this.sender.trim(), automatic: this.automatic,
    }), result => {
      this.status.set(result);
      this.resetCredentials();
      this.editing = false;
      this.feedback.set('Configuração do Gmail salva.');
    });
  }

  connect(): void {
    this.run('connect', this.http.post<{ url: string }>(this.url + '/oauth/start', {}), result =>
      window.location.assign(result.url));
  }

  disconnect(): void {
    this.run('disconnect', this.http.delete<GmailStatus>(this.url + '/connection'), result => {
      this.status.set(result);
      this.feedback.set('Gmail desconectado.');
    });
  }

  sync(): void {
    this.run('sync', this.http.post<GmailStatus>(this.url + '/sync', {}), result => {
      this.status.set(result);
      if (!result.error || result.imported > 0) {
        this.feedback.set(result.imported === 1 ? '1 solicitação recebida. Confira Pedidos.' : result.imported + ' solicitações recebidas. Confira Pedidos.');
      }
    });
  }

  private run<T>(action: string, request: Observable<T>, next: (value: T) => void): void {
    if (this.action()) return;
    this.action.set(action);
    this.error.set('');
    this.feedback.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.action.set(null))).subscribe({
      next,
      error: error => this.error.set(error.error?.messages?.[0] ?? 'Não foi possível concluir a operação do Gmail.'),
    });
  }
}
