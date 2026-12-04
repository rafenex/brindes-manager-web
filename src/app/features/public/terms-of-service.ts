import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-terms-of-service',
  imports: [RouterLink, ButtonModule],
  styleUrl: './public-page.scss',
  template: `
    <div class="public-page">
      <div class="public-container">
        <header class="public-header">
          <a class="brand-link" routerLink="/">Brindes Manager</a>
          <nav class="public-nav" aria-label="Navegação institucional">
            <a routerLink="/">Início</a>
            <a routerLink="/privacidade">Política de Privacidade</a>
            <a pButton [label]="isAuthenticated ? 'Ir para o painel' : 'Acessar o sistema'"
              icon="pi pi-sign-in" [routerLink]="isAuthenticated ? '/dashboard' : '/login'"></a>
          </nav>
        </header>

        <main class="public-card">
          <h1>Termos de Serviço — Brindes Manager</h1>
          <p class="updated-at">Última atualização: 04/12/2026</p>

          <section class="doc-section">
            <h2>1. Objeto</h2>
            <p>
              O <strong>Brindes Manager</strong> fornece ferramentas para gestão de catálogo de produtos, clientes,
              fornecedores, pedidos, orçamentos e integrações comerciais para empresas autorizadas.
            </p>
          </section>

          <section class="doc-section">
            <h2>2. Acesso e responsabilidades</h2>
            <ul>
              <li>O acesso às áreas internas do sistema exige autenticação com conta cadastrada e vinculada a uma empresa ativa.</li>
              <li>
                Cada empresa é responsável pela veracidade dos dados cadastrados, pela gestão de seus usuários
                administradores e pela guarda das credenciais de acesso e integrações externas configuradas.
              </li>
            </ul>
          </section>

          <section class="doc-section">
            <h2>3. Integrações externas</h2>
            <ul>
              <li>A ativação de integrações (como Gmail, Loja Integrada e fornecedores) é opcional e realizada exclusivamente por administradores da empresa.</li>
              <li>O funcionamento das integrações depende da disponibilidade dos serviços externos e da validade das autorizações concedidas pela empresa.</li>
            </ul>
          </section>

          <section class="doc-section">
            <h2>4. Limitação de responsabilidade</h2>
            <p>
              O sistema é fornecido para apoio à operação comercial da empresa, não substituindo conferências fiscais,
              contábeis ou comerciais de responsabilidade do usuário antes da confirmação de pedidos ou publicações externas.
            </p>
          </section>

          <section class="doc-section">
            <h2>5. Contato</h2>
            <p>
              Dúvidas sobre estes Termos de Serviço podem ser encaminhadas para:
              <a href="mailto:dvrbrindes@gmail.com">dvrbrindes&#64;gmail.com</a>.
            </p>
          </section>
        </main>

        <footer class="public-footer">
          <span>Brindes Manager · Contato: <a href="mailto:dvrbrindes@gmail.com">dvrbrindes&#64;gmail.com</a></span>
          <div class="footer-links">
            <a routerLink="/">Início</a>
            <a routerLink="/privacidade">Política de Privacidade</a>
          </div>
        </footer>
      </div>
    </div>
  `,
})
export class TermsOfService {
  private readonly auth = inject(AuthService);
  readonly isAuthenticated = this.auth.isAuthenticated();
}
