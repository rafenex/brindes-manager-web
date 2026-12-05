import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';

export type NotificationCategory =
  | 'NEW_QUOTE'
  | 'PUBLISHED_STOCK_CHANGE'
  | 'XBZ_PRODUCT_REMOVED'
  | 'INTEGRATION_ERROR';

export type NotificationSeverity = 'INFO' | 'WARNING' | 'ERROR';

export interface NotificationItem {
  id: number;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  resourceType: string | null;
  resourceId: number | null;
  actionRoute: string | null;
  adminOnlyAction: boolean;
  read: boolean;
  readAt: string | null;
  createdAt: string;
  metadata: Record<string, unknown>;
}

export interface NotificationPageResponse {
  items: NotificationItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  unreadCount: number;
}

export interface NotificationReadResponse {
  id: number;
  read: boolean;
  readAt: string | null;
  unreadCount: number;
}

export interface NotificationMarkAllReadResponse {
  markedCount: number;
  unreadCount: number;
}

export interface NotificationUnreadCountResponse {
  unreadCount: number;
}

export interface NotificationCategoryMeta {
  value: NotificationCategory;
  label: string;
  icon: string;
}

export const NOTIFICATION_CATEGORIES: NotificationCategoryMeta[] = [
  { value: 'NEW_QUOTE', label: 'Novos Orçamentos', icon: 'pi-shopping-cart' },
  { value: 'PUBLISHED_STOCK_CHANGE', label: 'Estoque de Publicados', icon: 'pi-box' },
  { value: 'XBZ_PRODUCT_REMOVED', label: 'Remoções XBZ', icon: 'pi-exclamation-triangle' },
  { value: 'INTEGRATION_ERROR', label: 'Integrações', icon: 'pi-link' }
];

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  private readonly apiUrl = '/api/notifications';
  private readonly unreadCountSubject = new BehaviorSubject<number>(0);
  readonly unreadCount$ = this.unreadCountSubject.asObservable();

  constructor(private readonly http: HttpClient) {}

  get currentUnreadCount(): number {
    return this.unreadCountSubject.value;
  }

  refreshUnreadCount(): Observable<NotificationUnreadCountResponse> {
    return this.http.get<NotificationUnreadCountResponse>(`${this.apiUrl}/unread-count`).pipe(
      tap(response => this.unreadCountSubject.next(response.unreadCount))
    );
  }

  list(options: {
    category?: NotificationCategory | null;
    unreadOnly?: boolean;
    page?: number;
    size?: number;
  } = {}): Observable<NotificationPageResponse> {
    let params = new HttpParams()
      .set('page', String(options.page ?? 0))
      .set('size', String(options.size ?? 20))
      .set('unreadOnly', String(Boolean(options.unreadOnly)));
    if (options.category) {
      params = params.set('category', options.category);
    }
    return this.http.get<NotificationPageResponse>(this.apiUrl, { params }).pipe(
      tap(response => this.unreadCountSubject.next(response.unreadCount))
    );
  }

  markRead(id: number): Observable<NotificationReadResponse> {
    return this.http.patch<NotificationReadResponse>(`${this.apiUrl}/${id}/read`, {}).pipe(
      tap(response => this.unreadCountSubject.next(response.unreadCount))
    );
  }

  markUnread(id: number): Observable<NotificationReadResponse> {
    return this.http.patch<NotificationReadResponse>(`${this.apiUrl}/${id}/unread`, {}).pipe(
      tap(response => this.unreadCountSubject.next(response.unreadCount))
    );
  }

  markAllRead(category?: NotificationCategory | null): Observable<NotificationMarkAllReadResponse> {
    let params = new HttpParams();
    if (category) {
      params = params.set('category', category);
    }
    return this.http.patch<NotificationMarkAllReadResponse>(`${this.apiUrl}/read-all`, {}, { params }).pipe(
      tap(response => this.unreadCountSubject.next(response.unreadCount))
    );
  }

  resetCount(): void {
    this.unreadCountSubject.next(0);
  }

  categoryLabel(category: NotificationCategory): string {
    return NOTIFICATION_CATEGORIES.find(c => c.value === category)?.label ?? category;
  }

  categoryIcon(category: NotificationCategory): string {
    return NOTIFICATION_CATEGORIES.find(c => c.value === category)?.icon ?? 'pi-bell';
  }

  severityLabel(severity: NotificationSeverity): string {
    switch (severity) {
      case 'ERROR':
        return 'Erro';
      case 'WARNING':
        return 'Atenção';
      default:
        return 'Informativo';
    }
  }

  severityTag(severity: NotificationSeverity): 'danger' | 'warn' | 'info' {
    switch (severity) {
      case 'ERROR':
        return 'danger';
      case 'WARNING':
        return 'warn';
      default:
        return 'info';
    }
  }
}
