import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import type { ProductRequest } from '../../products/services/product.service';
import type { CustomerRequest } from '../../customers/services/customer.service';

export type OrderStatus =
  | 'BUDGET'
  | 'SENT'
  | 'APPROVED'
  | 'IN_PRODUCTION'
  | 'DELIVERED'
  | 'CANCELED'
  | 'PAID';

export interface OrderItemCustomText {
  id: string;
  text: string;
  posX: number;
  posY: number;
  fontSize: number;
  color: string;
  rotation: number;
}

export interface OrderItemCustomizationElement {
  id: string;
  type: 'IMAGE' | 'TEXT';
  imageUrl?: string | null;
  fileName?: string | null;
  posX: number;
  posY: number;
  scale?: number | null;
  rotation: number;
  removeWhiteBg?: boolean | null;
  whiteBgMode?: 'NONE' | 'BACKGROUND' | 'ALL_WHITE' | null;
  text?: string | null;
  fontSize?: number | null;
  color?: string | null;
  fontFamily?: string | null;
  cropX?: number | null;
  cropY?: number | null;
  cropW?: number | null;
  cropH?: number | null;
  leadingIcon?: 'NONE' | 'PHONE' | 'MOBILE' | 'WHATSAPP' | null;
}

export interface UpdateOrderFollowUpRequest {
  markAsSent?: boolean;
  followUpDate?: string | null;
}

export interface OrderFollowUpItem {
  orderId: number;
  orderCode: string;
  status: OrderStatus;
  customerId: number;
  customerName: string;
  customerCompanyName?: string | null;
  customerPhone?: string | null;
  totalAmount: number | null;
  sentAt?: string | null;
  followUpDate: string;
  overdue: boolean;
}

export interface OrderFollowUpSummary {
  overdue: OrderFollowUpItem[];
  today: OrderFollowUpItem[];
  overdueCount: number;
  todayCount: number;
}

export interface OrderItemLogoPersonalization {
  composedImageUrl: string;
  logoImageUrl: string | null;
  logoPosX: number;
  logoPosY: number;
  logoScale: number;
  logoRotation: number;
  logoRemoveWhiteBg: boolean;
  logoWhiteBgMode?: 'NONE' | 'BACKGROUND' | 'ALL_WHITE' | null;
  customTexts?: OrderItemCustomText[];
  productRotation?: 0 | 90 | 180 | 270 | null;
  customizationElements?: OrderItemCustomizationElement[];
}

export interface OrderItemOptionRequest {
  quantity: number;
  unitPrice: number | null;
  selected?: boolean;
}

export interface OrderItemOption {
  id?: number;
  quantity: number;
  unitPrice: number | null;
  totalPrice: number | null;
  selected: boolean;
}

export interface OrderItemRequest {
  productId: number;
  quantity: number;
  unitPrice: number | null;
  customDescription: string;
  composedImageUrl?: string | null;
  logoImageUrl?: string | null;
  logoPosX?: number | null;
  logoPosY?: number | null;
  logoScale?: number | null;
  logoRotation?: number | null;
  logoRemoveWhiteBg?: boolean | null;
  logoWhiteBgMode?: 'NONE' | 'BACKGROUND' | 'ALL_WHITE' | null;
  customTexts?: OrderItemCustomText[] | null;
  productRotation?: 0 | 90 | 180 | 270 | null;
  customizationElements?: OrderItemCustomizationElement[] | null;
  quantityOptions?: OrderItemOptionRequest[] | null;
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
  variantImageUrl?: string | null;
  composedImageUrl?: string | null;
  logoImageUrl?: string | null;
  logoPosX?: number | null;
  logoPosY?: number | null;
  logoScale?: number | null;
  logoRotation?: number | null;
  logoRemoveWhiteBg?: boolean | null;
  logoWhiteBgMode?: 'NONE' | 'BACKGROUND' | 'ALL_WHITE' | null;
  customTexts?: OrderItemCustomText[] | null;
  productRotation?: 0 | 90 | 180 | 270 | null;
  customizationElements?: OrderItemCustomizationElement[] | null;
  quantityOptions?: OrderItemOption[] | null;
}

export interface Order {
  id: number;
  code: string;
  customerId: number;
  customerName: string;
  customerCompanyName?: string | null;
  customerPhone?: string | null;
  userId: number;
  status: OrderStatus;
  origin?: 'MANUAL' | 'LOJA_INTEGRADA' | 'SITE_PROPRIO';
  unread?: boolean;
  totalAmount: number | null;
  notes: string | null;
  customerMessage?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  sentAt?: string | null;
  followUpDate?: string | null;
  followUpCompletedAt?: string | null;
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

  listFollowUps(): Observable<OrderFollowUpSummary> {
    return this.http.get<OrderFollowUpSummary>(`${this.apiUrl}/follow-ups`);
  }

  updateFollowUp(id: number, request: UpdateOrderFollowUpRequest): Observable<Order> {
    return this.http.patch<Order>(`${this.apiUrl}/${id}/follow-up`, request);
  }

  completeFollowUp(id: number): Observable<Order> {
    return this.http.post<Order>(`${this.apiUrl}/${id}/follow-up/complete`, null);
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

export function saveOrderPdf(blob: Blob, id: number, code?: string | null): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pedido-${code || id}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
