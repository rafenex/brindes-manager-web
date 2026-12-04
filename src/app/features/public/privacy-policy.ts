import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-privacy-policy',
  imports: [RouterLink, ButtonModule],
  styleUrl: './public-page.scss',
  template: `
    <div class="public-page">
      <div class="public-container">
        <header class="public-header">
          <a class="brand-link" routerLink="/">Brindes Manager</a>
          <nav class="public-nav" aria-label="Navegação institucional">
            <a routerLink="/">Início</a>
            <a routerLink="/termos">Termos de Serviço</a>
            <a pButton [label]="isAuthenticated ? 'Ir para o painel' : 'Acessar o sistema'"
              icon="pi pi-sign-in" [routerLink]="isAuthenticated ? '/dashboard' : '/login'"></a>
          </nav>
        </header>

        <main class="public-card">
          <h1>Política de Privacidade — Brindes Manager</h1>
          <p class="updated-at">Última atualização: 04/12/2026</p>

          <section class="doc-section">
            <p>
              O <strong>Brindes Manager</strong> é uma plataforma de gestão comercial destinada a empresas de brindes
              personalizados, hospedada em infraestrutura da Amazon Web Services (AWS). Esta Política de Privacidade
              descreve como os dados são acessados, utilizados, armazenados e excluídos no sistema.
            </p>
          </section>

          <section class="doc-section">
            <h2>1. Dados cadastrais e operacionais</h2>
            <p>
              O sistema armazena dados necessários à operação da empresa contratante, incluindo informações de usuários
              (nome, e-mail e perfil de acesso), clientes, fornecedores, produtos, categorias e pedidos/orçamentos,
              mantidos de forma isolada por empresa.
            </p>
          </section>

          <section class="doc-section">
            <h2>2. Integração com o Gmail (Google OAuth)</h2>
            <p>Quando um administrador da empresa conecta voluntariamente uma conta Google na tela de Integrações:</p>
            <ul>
              <li>
                <strong>Escopo solicitado:</strong> utilizamos exclusivamente a permissão de somente leitura
                <code>https://www.googleapis.com/auth/gmail.readonly</code>. O sistema não envia, altera ou exclui
                e-mails na sua conta Gmail.
              </li>
              <li>
                <strong>Dados acessados:</strong> o endereço da caixa de e-mail conectada (para identificação e prevenção
                de duplicidades) e mensagens filtradas exclusivamente pelo remetente configurado pela empresa e com
                assunto relacionado a orçamentos (<code>orçamento</code> / <code>orcamento</code>).
              </li>
              <li>
                <strong>Finalidade de uso:</strong> extrair os dados da solicitação de orçamento (remetente, data,
                assunto, corpo da mensagem, dados do cliente e itens solicitados) para criar orçamentos pendentes de
                análise e pedidos dentro do Brindes Manager.
              </li>
              <li>
                <strong>Armazenamento e proteção:</strong> as credenciais OAuth (<code>client_id</code>,
                <code>client_secret</code>) e os tokens de acesso (<code>access_token</code>, <code>refresh_token</code>)
                são armazenados criptografados (<code>AES/GCM/NoPadding</code>) no banco de dados da aplicação, isolados
                por empresa. Estados temporários de autorização OAuth são removidos após o uso ou expiração. Os e-mails
                importados ficam vinculados apenas à empresa correspondente para evitar reimportações duplicadas.
              </li>
              <li>
                <strong>Compartilhamento de dados:</strong> o Brindes Manager <strong>não compartilha, vende ou transfere</strong>
                dados obtidos do Gmail com terceiros, nem os utiliza para publicidade ou treinamento de modelos de
                inteligência artificial.
              </li>
              <li>
                <strong>Uso Limitado de Dados do Google:</strong> o uso e a transferência de informações recebidas das
                APIs do Google pelo Brindes Manager seguem a
                <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
                  Google API Services User Data Policy</a>, incluindo os requisitos de Uso Limitado (<em>Limited Use</em>).
              </li>
            </ul>
          </section>

          <section class="doc-section">
            <h2>3. Exclusão e desconexão</h2>
            <ul>
              <li>
                O administrador pode desconectar a integração do Gmail a qualquer momento na tela de Integrações. Ao
                desconectar, os tokens de acesso e atualização (<code>access_token</code> e <code>refresh_token</code>),
                a identificação da caixa de e-mail conectada e os estados OAuth pendentes são imediatamente removidos do
                banco de dados.
              </li>
              <li>O acesso também pode ser revogado diretamente nas configurações de segurança da conta Google.</li>
              <li>
                Orçamentos já importados para o histórico comercial da empresa permanecem no sistema até serem
                gerenciados ou excluídos pela própria empresa ou mediante solicitação pelo e-mail de contato.
              </li>
            </ul>
          </section>

          <section class="doc-section">
            <h2>4. Contato</h2>
            <p>
              Para dúvidas, solicitações ou suporte relacionados à privacidade e ao tratamento de dados, entre em contato
              pelo e-mail: <a href="mailto:dvrbrindes@gmail.com">dvrbrindes&#64;gmail.com</a>.
            </p>
          </section>
        </main>

        <footer class="public-footer">
          <span>Brindes Manager · Contato: <a href="mailto:dvrbrindes@gmail.com">dvrbrindes&#64;gmail.com</a></span>
          <div class="footer-links">
            <a routerLink="/">Início</a>
            <a routerLink="/termos">Termos de Serviço</a>
          </div>
        </footer>
      </div>
    </div>
  `,
})
export class PrivacyPolicy {
  private readonly auth = inject(AuthService);
  readonly isAuthenticated = this.auth.isAuthenticated();
}
