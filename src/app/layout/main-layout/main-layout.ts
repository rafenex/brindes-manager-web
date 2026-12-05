import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet
} from '@angular/router';

import { ButtonModule } from 'primeng/button';

import { AuthService } from '../../core/auth/auth.service';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ThemeService } from '../../core/theme/theme.service';
import { Company, CompanyService } from '../../features/company/services/company.service';
import { NotificationBell } from '../../features/notifications/components/notification-bell/notification-bell';
import { NotificationService } from '../../features/notifications/services/notification.service';

@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonModule,
    ToastModule,
    ConfirmDialogModule,
    NotificationBell
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss'
})
export class MainLayout implements OnInit, OnDestroy {
  company: Company | null = null;
  logoUrl: string | null = null;
  menuOpen = false;
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly authService: AuthService,
    public readonly themeService: ThemeService,
    private readonly router: Router,
    private readonly companyService: CompanyService,
    private readonly notificationService: NotificationService
  ) {
  }

  ngOnInit(): void {
    this.subscriptions.add(this.companyService.findCurrent().subscribe({
      next: company => {
        this.company = company;
        if (company.hasLogo) {
          this.subscriptions.add(this.companyService.getLogo().subscribe({
            next: blob => {
              this.logoUrl = URL.createObjectURL(blob);
            },
            error: () => { /* Keep the gift icon when the logo cannot be loaded. */ }
          }));
        }
      },
      error: () => { /* Keep the default branding when company data is unavailable. */ }
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    if (this.logoUrl) {
      URL.revokeObjectURL(this.logoUrl);
      this.logoUrl = null;
    }
  }

  logout(): void {
    this.notificationService.resetCount();
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  closeMenu(toggle: HTMLButtonElement): void {
    if (this.menuOpen) {
      this.menuOpen = false;
      toggle.focus();
    }
  }
}
