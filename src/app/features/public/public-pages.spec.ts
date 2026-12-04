import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { routes } from '../../app.routes';
import { PublicHome } from './public-home';
import { PrivacyPolicy } from './privacy-policy';
import { TermsOfService } from './terms-of-service';
import { Login } from '../auth/pages/login/login';
import { MessageService } from 'primeng/api';

describe('Public institutional pages', () => {
  const createAuthMock = (authenticated: boolean) => ({
    isAuthenticated: () => authenticated,
  });

  it('renders PublicHome with system access link to /login when unauthenticated', () => {
    TestBed.configureTestingModule({
      imports: [PublicHome],
      providers: [provideRouter(routes), { provide: AuthService, useValue: createAuthMock(false) }],
    });
    const fixture = TestBed.createComponent(PublicHome);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Brindes Manager');
    expect(el.textContent).toContain('Acessar o sistema');
    expect(el.querySelector('a[href="/login"]')).not.toBeNull();
    expect(el.querySelector('a[href="/privacidade"]')).not.toBeNull();
    expect(el.querySelector('a[href="/termos"]')).not.toBeNull();
  });

  it('renders PublicHome with link to /dashboard when authenticated', () => {
    TestBed.configureTestingModule({
      imports: [PublicHome],
      providers: [provideRouter(routes), { provide: AuthService, useValue: createAuthMock(true) }],
    });
    const fixture = TestBed.createComponent(PublicHome);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Ir para o painel');
    expect(el.querySelector('a[href="/dashboard"]')).not.toBeNull();
  });

  it('renders PrivacyPolicy with AWS hosting, Gmail limited use, policy link, update date, and contact', () => {
    TestBed.configureTestingModule({
      imports: [PrivacyPolicy],
      providers: [provideRouter(routes), { provide: AuthService, useValue: createAuthMock(false) }],
    });
    const fixture = TestBed.createComponent(PrivacyPolicy);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Última atualização: 04/12/2026');
    expect(el.textContent).toContain('Amazon Web Services (AWS)');
    expect(el.textContent).toContain('https://www.googleapis.com/auth/gmail.readonly');
    expect(el.textContent).toContain('dvrbrindes@gmail.com');
    const policyLink = el.querySelector('a[href="https://developers.google.com/terms/api-services-user-data-policy"]');
    expect(policyLink).not.toBeNull();
  });

  it('renders TermsOfService with update date and contact', () => {
    TestBed.configureTestingModule({
      imports: [TermsOfService],
      providers: [provideRouter(routes), { provide: AuthService, useValue: createAuthMock(false) }],
    });
    const fixture = TestBed.createComponent(TermsOfService);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Última atualização: 04/12/2026');
    expect(el.textContent).toContain('dvrbrindes@gmail.com');
  });

  it('renders privacy and terms links on Login page', () => {
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: createAuthMock(false) },
        MessageService,
      ],
    });
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('a[href="/privacidade"]')).not.toBeNull();
    expect(el.querySelector('a[href="/termos"]')).not.toBeNull();
  });
});
