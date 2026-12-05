import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NotificationBell } from './notification-bell';
import { NotificationItem, NotificationService } from '../../services/notification.service';

describe('NotificationBell', () => {
  let fixture: ComponentFixture<NotificationBell>;
  let component: NotificationBell;
  let unreadSubject: BehaviorSubject<number>;
  let notificationService: jasmine.SpyObj<NotificationService>;
  let authService: jasmine.SpyObj<AuthService>;
  let router: Router;

  const sampleItems: NotificationItem[] = [
    {
      id: 1,
      category: 'INTEGRATION_ERROR',
      severity: 'ERROR',
      title: 'Problema na integração Gmail',
      message: 'Consentimento expirado.',
      resourceType: 'INTEGRATION',
      resourceId: null,
      actionRoute: '/integrations',
      adminOnlyAction: true,
      read: false,
      readAt: null,
      createdAt: '2026-12-05T15:00:00Z',
      metadata: {}
    }
  ];

  beforeEach(async () => {
    unreadSubject = new BehaviorSubject<number>(2);
    notificationService = jasmine.createSpyObj<NotificationService>(
      'NotificationService',
      ['refreshUnreadCount', 'list', 'markRead', 'markAllRead', 'categoryLabel', 'categoryIcon', 'severityLabel', 'severityTag'],
      { unreadCount$: unreadSubject.asObservable() }
    );
    notificationService.refreshUnreadCount.and.returnValue(of({ unreadCount: 2 }));
    notificationService.list.and.returnValue(of({
      items: sampleItems,
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
      unreadCount: 2
    }));
    notificationService.markRead.and.returnValue(of({ id: 1, read: true, readAt: '2026-12-05T15:01:00Z', unreadCount: 1 }));
    notificationService.markAllRead.and.returnValue(of({ markedCount: 2, unreadCount: 0 }));
    notificationService.categoryLabel.and.returnValue('Integrações');
    notificationService.categoryIcon.and.returnValue('pi-link');
    notificationService.severityLabel.and.returnValue('Erro');
    notificationService.severityTag.and.returnValue('danger');

    authService = jasmine.createSpyObj<AuthService>('AuthService', ['isAdmin']);
    authService.isAdmin.and.returnValue(false);

    await TestBed.configureTestingModule({
      imports: [NotificationBell],
      providers: [
        provideRouter([]),
        { provide: NotificationService, useValue: notificationService },
        { provide: AuthService, useValue: authService }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl');
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(NotificationBell);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows unread badge and opens quick panel with recent items', () => {
    const badge = fixture.nativeElement.querySelector('.bell-badge') as HTMLElement;
    expect(badge.textContent?.trim()).toBe('2');

    component.togglePanel();
    fixture.detectChanges();

    expect(component.panelOpen).toBeTrue();
    expect(notificationService.list).toHaveBeenCalledWith({ page: 0, size: 8 });
  });

  it('does not navigate to admin-only route for regular USER', () => {
    authService.isAdmin.and.returnValue(false);
    const item = { ...sampleItems[0] };

    component.openItem(item);

    expect(notificationService.markRead).toHaveBeenCalledWith(1);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('navigates to admin-only route for ADMIN', () => {
    authService.isAdmin.and.returnValue(true);
    const item = { ...sampleItems[0] };

    component.openItem(item);

    expect(notificationService.markRead).toHaveBeenCalledWith(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/integrations');
  });
});
