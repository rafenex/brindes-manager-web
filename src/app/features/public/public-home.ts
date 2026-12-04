import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-public-home',
  imports: [RouterLink, ButtonModule],
  styleUrl: './public-page.scss',
  template: `
    <div class="public-page">
      <div class="public-container">
        <header class="public-header">
          <a class="brand-link" routerLink="/">Brindes Manager</a>
          <nav class="public-nav" aria-label="Navegação institucional">
            <a routerLink="/privacidade">Política de Privacidade</a>
            <a routerLink="/termos">Termos de Serviço</a>
            <a pButton [label]="isAuthenticated ? 'Ir para o painel' : 'Acessar o sistema'"
              icon="pi pi-sign-in" [routerLink]="isAuthenticated ? '/dashboard' : '/login'"></a>
          </nav>
        </header>

        <main class="public-card">
          <section class="hero">
            <h1>Brindes Manager</h1>
            <p class="subtitle">
              Sistema de gestão comercial, catálogo e orçamentos para empresas de brindes personalizados.
            </p>
            <div class="hero-actions">
              <a pButton [label]="isAuthenticated ? 'Ir para o painel' : 'Acessar o sistema'"
                icon="pi pi-arrow-right" [routerLink]="isAuthenticated ? '/dashboard' : '/login'"></a>
            </div>
          </section>

          <section class="features-grid" aria-label="Funcionalidades principais">
            <article class="feature-item">
              <h2>Catálogo unificado</h2>
              <p>Gestão de produtos manuais e integrados com fornecedores, controle de variações, categorias e precificação.</p>
            </article>
            <article class="feature-item">
              <h2>Pedidos e orçamentos</h2>
              <p>Criação e acompanhamento de pedidos e orçamentos, geração de PDF e histórico por cliente.</p>
            </article>
            <article class="feature-item">
              <h2>Integrações comerciais</h2>
              <p>Publicação e sincronização com a Loja Integrada e importação de solicitações de orçamento recebidas no Gmail.</p>
            </article>
            <article class="feature-item">
              <h2>Gestão multiempresa</h2>
              <p>Controle de acesso por empresa, usuários e permissões administrativas.</p>
            </article>
          </section>
        </main>

        <footer class="public-footer">
          <span>Brindes Manager · Contato: <a href="mailto:dvrbrindes@gmail.com">dvrbrindes&#64;gmail.com</a></span>
          <div class="footer-links">
            <a routerLink="/privacidade">Política de Privacidade</a>
            <a routerLink="/termos">Termos de Serviço</a>
          </div>
        </footer>
      </div>
    </div>
  `,
})
export class PublicHome {
  private readonly auth = inject(AuthService);
  readonly isAuthenticated = this.auth.isAuthenticated();
}
