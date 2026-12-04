import { Component } from '@angular/core';
import { GmailPanel } from './gmail/gmail';
import { LojaIntegrada } from './loja-integrada/loja-integrada';
import { XbzSettingsPanel } from './xbz/xbz-settings';

@Component({
  imports: [LojaIntegrada, XbzSettingsPanel, GmailPanel],
  styles: `
    .page { padding: var(--app-page-padding); }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 25rem), 1fr)); gap: 1rem; }
  `,
  template: `
    <section class="page">
      <h1>Integrações</h1>
      <div class="cards">
        <app-xbz-settings />
        <app-loja-integrada />
        <app-gmail />
      </div>
    </section>
  `,
})
export class Integrations {}
