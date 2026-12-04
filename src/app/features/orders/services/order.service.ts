import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import type { ProductRequest } from '../../products/services/product.service';
import type { CustomerRequest } from '../../customers/services/customer.service';

export type OrderStatus =
  | 'BUDGET'
  | 'APPROVED'
  | 'IN_PRODUCTION'
  | 'DELIVERED'
  | 'CANCELED'
  | 'PAID';

export interface OrderItemRequest {
  productId: number;
  quantity: number;
  unitPrice: number | null;
  customDescription: string;
}

export interface OrderRequest {
  customerId: number;
  notes: string;
  items: (OrderItemRequest | DraftOrderItem)[];
  productDrafts?: OrderProductDraft[];
  categoryDrafts?: { key: string; name: string }[];
}

type DraftOrderItem = Omit<OrderItemRequest, 'productId'> & { productDraftKey: string };
export type OrderProductDraft = Omit<ProductRequest, 'categoryId'> & { key: string } &
  ({ categoryId: number } | { categoryDraftKey: string });
export type CreateOrderRequest = Omit<OrderRequest, 'customerId'> & (
  { customerId: number; customerDraft?: never } | { customerDraft: CustomerRequest; customerId?: never }
);

export interface OrderItem {
  id: number;
  productId: number;
  productReference: string | null;
  productName: string;
  quantity: number;
  unitPrice: number | null;
  totalPrice: number | null;
  customDescription: string | null;
}

export interface Order {
  id: number;
  code: string;
  customerId: number;
  customerName: string;
  customerCompanyName?: string | null;
  userId: number;
  status: OrderStatus;
  origin?: 'MANUAL' | 'LOJA_INTEGRADA';
  unread?: boolean;
  totalAmount: number | null;
  notes: string | null;
  customerMessage?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

@Injectable({
  providedIn: 'root'
})
export class OrderService {

  private readonly apiUrl = '/api/orders';

  constructor(private readonly http: HttpClient) {
  }

  findAll(): Observable<Order[]> {
    return this.http.get<Order[]>(this.apiUrl);
  }

  setUnread(id: number, unread: boolean): Observable<void> {
    return this.http.patch<void>(this.apiUrl + '/' + id + '/unread', { unread });
  }

  original(id: number): Observable<{ original: string }> {
    return this.http.get<{ original: string }>(this.apiUrl + '/imports/original/' + id);
  }

  findById(id: number): Observable<Order> {
    return this.http.get<Order>(
      `${this.apiUrl}/${id}`
    );
  }

  create(request: CreateOrderRequest): Observable<Order> {
    return this.http.post<Order>(
      this.apiUrl,
      request
    );
  }

  update(id: number, request: OrderRequest): Observable<Order> {
    return this.http.put<Order>(
      `${this.apiUrl}/${id}`,
      request
    );
  }

  updateStatus(id: number, status: OrderStatus): Observable<Order> {
    return this.http.patch<Order>(
      `${this.apiUrl}/${id}/status`,
      { status }
    );
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/${id}`
    );
  }

  downloadPdf(id: number): Observable<Blob> {
    return this.http.get(
      `${this.apiUrl}/${id}/pdf`,
      {
        responseType: 'blob'
      }
    );
  }
}

export function saveOrderPdf(blob: Blob, id: number): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pedido-${id}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
