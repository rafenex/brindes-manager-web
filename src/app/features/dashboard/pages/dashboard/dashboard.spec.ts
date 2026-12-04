import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CatalogService } from '../../../catalog/services/catalog.service';
import { CustomerService } from '../../../customers/services/customer.service';
import { OrderService } from '../../../orders/services/order.service';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  it('counts catalog products and separates budgets, orders and unread imports', () => {
    const query = jasmine.createSpy('query').and.returnValue(of({ totalItems: 3707, items: [] }));
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: CatalogService, useValue: { query } },
        { provide: CustomerService, useValue: { findAll: () => of([]) } },
        { provide: OrderService, useValue: { findAll: () => of([
          { status: 'BUDGET', origin: 'MANUAL' },
          { status: 'BUDGET', origin: 'LOJA_INTEGRADA', unread: true },
          { status: 'APPROVED', origin: 'LOJA_INTEGRADA', unread: true },
          { status: 'DELIVERED', origin: 'MANUAL' },
        ]) } }],
    });
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/integrations/warnings').flush([]);
    fixture.detectChanges();
    expect(query).toHaveBeenCalledOnceWith(0, 1);
    const view = fixture.componentInstance;
    expect(view.totalProducts).toBe(3707);
    expect(view.totalBudgets).toBe(2);
    expect(view.totalOrders).toBe(2);
    expect(view.unreadBudgets).toBe(2);
    expect(fixture.nativeElement.querySelector('a[href="/orders?view=unread"]')?.textContent)
      .toContain('Orçamentos não lidos');
    http.verify();
  });
});
