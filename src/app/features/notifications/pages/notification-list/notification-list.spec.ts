import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NotificationList } from './notification-list';
import { NotificationItem, NotificationService } from '../../services/notification.service';

describe('NotificationList', () => {
  let fixture: ComponentFixture<NotificationList>;
  let component: NotificationList;
  let notificationService: jasmine.SpyObj<NotificationService>;
  let authService: jasmine.SpyObj<AuthService>;

  const sampleItems: NotificationItem[] = [
    {
      id: 10,
      category: 'NEW_QUOTE',
      severity: 'INFO',
      title: 'Novo orçamento recebido',
      message: 'Orçamento importado como Pedido #42.',
      resourceType: 'ORDER',
      resourceId: 42,
      actionRoute: '/orders',
      adminOnlyAction: false,
      read: false,
      readAt: null,
      createdAt: '2026-12-05T15:00:00Z',
      metadata: {}
    },
    {
      id: 11,
      category: 'INTEGRATION_ERROR',
      severity: 'ERROR',
      title: 'Problema na integração XBZ',
      message: 'Cota diária atingida.',
      resourceType: 'INTEGRATION',
      resourceId: null,
      actionRoute: '/integrations',
      adminOnlyAction: true,
      read: true,
      readAt: '2026-12-05T15:05:00Z',
      createdAt: '2026-12-05T14:50:00Z',
      metadata: {}
    }
  ];

  beforeEach(async () => {
    notificationService = jasmine.createSpyObj<NotificationService>(
      'NotificationService',
      ['list', 'markRead', 'markUnread', 'markAllRead', 'categoryLabel', 'categoryIcon', 'severityLabel', 'severityTag']
    );
    notificationService.list.and.returnValue(of({
      items: sampleItems,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      unreadCount: 1
    }));
    notificationService.markRead.and.returnValue(of({ id: 10, read: true, readAt: '2026-12-05T15:10:00Z', unreadCount: 0 }));
    notificationService.markUnread.and.returnValue(of({ id: 11, read: false, readAt: null, unreadCount: 2 }));
    notificationService.markAllRead.and.returnValue(of({ markedCount: 1, unreadCount: 0 }));
    notificationService.categoryLabel.and.callFake(c => c);
    notificationService.categoryIcon.and.returnValue('pi-bell');
    notificationService.severityLabel.and.returnValue('Info');
    notificationService.severityTag.and.returnValue('info');

    authService = jasmine.createSpyObj<AuthService>('AuthService', ['isAdmin']);
    authService.isAdmin.and.returnValue(false);

    await TestBed.configureTestingModule({
      imports: [NotificationList],
      providers: [
        provideRouter([]),
        { provide: NotificationService, useValue: notificationService },
        { provide: AuthService, useValue: authService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads notifications on init and filters by category', () => {
    expect(component.items.length).toBe(2);

    component.selectCategory('XBZ_PRODUCT_REMOVED');
    expect(notificationService.list).toHaveBeenCalledWith({
      category: 'XBZ_PRODUCT_REMOVED',
      unreadOnly: false,
      page: 0,
      size: 20
    });
  });

  it('hides navigation action for adminOnlyAction when user is not ADMIN', () => {
    authService.isAdmin.and.returnValue(false);
    expect(component.canNavigate(sampleItems[0])).toBeTrue();
    expect(component.canNavigate(sampleItems[1])).toBeFalse();

    authService.isAdmin.and.returnValue(true);
    expect(component.canNavigate(sampleItems[1])).toBeTrue();
  });

  it('toggles read state and marks all as read', () => {
    const item = { ...sampleItems[0] };
    component.toggleRead(item, new Event('click'));
    expect(notificationService.markRead).toHaveBeenCalledWith(10);
    expect(item.read).toBeTrue();

    component.markAllRead();
    expect(notificationService.markAllRead).toHaveBeenCalledWith(null);
  });
});
