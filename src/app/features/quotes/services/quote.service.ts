import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Order, OrderItemCustomizationElement } from '../../orders/services/order.service';

export interface QuoteLine {
  name: string | null;
  sku: string | null;
  variation: string | null;
  quantity: number | null;
  unitPrice: number | null;
  total: number | null;
  variantId: number | null;
  composedImageUrl?: string | null;
  logoImageUrl?: string | null;
  logoPosX?: number | null;
  logoPosY?: number | null;
  logoScale?: number | null;
  logoRotation?: number | null;
  logoRemoveWhiteBg?: boolean | null;
  logoWhiteBgMode?: 'NONE' | 'BACKGROUND' | 'ALL_WHITE' | null;
  customizationElements?: OrderItemCustomizationElement[] | null;
}

export interface QuoteDraft {
  name: string | null;
  document: string | null;
  email: string | null;
  phone: string | null;
  postalCode: string | null;
  message: string | null;
  total: number | null;
  items: QuoteLine[];
}

export interface QuoteSummary {
  id: number;
  subject: string;
  sender: string;
  origin?: 'GMAIL' | 'SITE_PROPRIO' | string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  total: number | null;
  itemsCount: number;
  receivedAt: string;
  unread: boolean;
  status: string;
  orderId: number | null;
  orderCode: string | null;
  pendingReason: string | null;
}

export interface QuoteDetail {
  id: number;
  subject: string;
  sender: string;
  origin?: 'GMAIL' | 'SITE_PROPRIO' | string;
  receivedAt: string;
  unread: boolean;
  status: string;
  orderId: number | null;
  orderCode: string | null;
  original: string;
  draft: QuoteDraft;
  pendingReason: string | null;
}

export interface QuoteCounts {
  unreadCount: number;
  totalCount: number;
}

@Injectable({
  providedIn: 'root',
})
export class QuoteService {
  private readonly apiUrl = '/api/quotes';

  constructor(private readonly http: HttpClient) {}

  list(unreadOnly = false, page = 0): Observable<QuoteSummary[]> {
    const params = new HttpParams()
      .set('unreadOnly', String(unreadOnly))
      .set('page', String(page));
    return this.http.get<QuoteSummary[]>(this.apiUrl, { params });
  }

  unreadCount(): Observable<QuoteCounts> {
    return this.http.get<QuoteCounts>(`${this.apiUrl}/unread-count`);
  }

  findById(id: number): Observable<QuoteDetail> {
    return this.http.get<QuoteDetail>(`${this.apiUrl}/${id}`);
  }

  setUnread(id: number, unread: boolean): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/${id}/unread`, { unread });
  }

  createOrder(id: number): Observable<Order> {
    return this.http.post<Order>(`${this.apiUrl}/${id}/create-order`, {});
  }
}
