import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { NotificationService } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(NotificationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('refreshes unread count and updates reactive stream', () => {
    service.refreshUnreadCount().subscribe(res => {
      expect(res.unreadCount).toBe(5);
    });

    const req = httpMock.expectOne('/api/notifications/unread-count');
    expect(req.request.method).toBe('GET');
    req.flush({ unreadCount: 5 });

    expect(service.currentUnreadCount).toBe(5);
  });

  it('lists notifications with category and unreadOnly params', () => {
    service.list({ category: 'NEW_QUOTE', unreadOnly: true, page: 1, size: 10 }).subscribe(res => {
      expect(res.totalElements).toBe(1);
    });

    const req = httpMock.expectOne(r =>
      r.url === '/api/notifications'
      && r.params.get('category') === 'NEW_QUOTE'
      && r.params.get('unreadOnly') === 'true'
      && r.params.get('page') === '1'
      && r.params.get('size') === '10'
    );
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], page: 1, size: 10, totalElements: 1, totalPages: 1, unreadCount: 2 });
    expect(service.currentUnreadCount).toBe(2);
  });

  it('marks individual notification read/unread and marks all read', () => {
    service.markRead(10).subscribe();
    const readReq = httpMock.expectOne('/api/notifications/10/read');
    expect(readReq.request.method).toBe('PATCH');
    readReq.flush({ id: 10, read: true, readAt: '2026-12-05T15:00:00Z', unreadCount: 1 });
    expect(service.currentUnreadCount).toBe(1);

    service.markUnread(10).subscribe();
    const unreadReq = httpMock.expectOne('/api/notifications/10/unread');
    expect(unreadReq.request.method).toBe('PATCH');
    unreadReq.flush({ id: 10, read: false, readAt: null, unreadCount: 2 });
    expect(service.currentUnreadCount).toBe(2);

    service.markAllRead().subscribe();
    const allReq = httpMock.expectOne('/api/notifications/read-all');
    expect(allReq.request.method).toBe('PATCH');
    allReq.flush({ markedCount: 2, unreadCount: 0 });
    expect(service.currentUnreadCount).toBe(0);
  });
});
