import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { GmailPanel } from './gmail';

describe('GmailPanel', () => {
  const route = '/api/integrations/gmail';
  const connected = { configured: true, connected: true, mailbox: 'teste@example.test', sender: 'loja@example.test',
    automatic: false, schedulerEnabled: false, lastSyncAt: null, imported: 0, error: null, authorizationFailed: false };

  it('stacks credential fields and cancels configuration without sending changes', async () => {
    TestBed.configureTestingModule({
      imports: [GmailPanel],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations()],
    });
    const fixture = TestBed.createComponent(GmailPanel);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(route).flush(connected);
    fixture.componentInstance.open();
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
    const fields = [...dialog.querySelectorAll('.field')];
    expect(fields.length).toBe(3);
    for (const field of fields) {
      expect(field.firstElementChild?.tagName).toBe('LABEL');
      expect(field.querySelector('input')).not.toBeNull();
    }
    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('.dialog-actions button')];
    expect(buttons.map(button => button.textContent?.trim())).toEqual(['Cancelar', 'Salvar']);
    buttons[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.editing).toBeFalse();
    expect(fixture.componentInstance.status()?.connected).toBeTrue();
    http.verify();
  });

  it('shows loading and guards synchronization against duplicate clicks and errors', () => {
    TestBed.configureTestingModule({
      imports: [GmailPanel],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations()],
    });
    const fixture = TestBed.createComponent(GmailPanel);
    const panel = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    expect(panel.action()).toBe('load');
    http.expectOne(route).flush(connected);

    fixture.detectChanges();
    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    const consult = buttons.find(button => button.textContent?.includes('Consultar orçamentos'))!;
    consult.click();
    fixture.detectChanges();
    expect(consult.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Consultando mensagens de orçamento');
    consult.click();
    const pending = http.expectOne({ url: route + '/sync', method: 'POST' });
    expect(panel.action()).toBe('sync');
    pending.flush({ messages: ['Falha simulada'] }, { status: 502, statusText: 'Bad Gateway' });
    expect(panel.action()).toBeNull();
    expect(panel.error()).toBe('Falha simulada');

    panel.sync();
    http.expectOne({ url: route + '/sync', method: 'POST' }).flush({ ...connected, imported: 1 });
    expect(panel.status()?.imported).toBe(1);
    expect(panel.feedback()).toBe('1 solicitação recebida. Confira Pedidos.');
    expect(panel.action()).toBeNull();
    http.verify();
  });
});
