import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CatalogService } from '../../../catalog/services/catalog.service';
import { CustomerService } from '../../../customers/services/customer.service';
import { OrderService } from '../../../orders/services/order.service';
import { QuoteService } from '../../../quotes/services/quote.service';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  it('counts catalog products, orders and separates quotes and unread quotes linking to /quotes', () => {
    const query = jasmine.createSpy('query').and.returnValue(of({ totalItems: 3707, items: [] }));
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: CatalogService, useValue: { query } },
        { provide: CustomerService, useValue: { findAll: () => of([]) } },
        { provide: OrderService, useValue: {
          findAll: () => of([
            { status: 'BUDGET', origin: 'MANUAL' },
            { status: 'DELIVERED', origin: 'MANUAL' },
          ]),
          listFollowUps: () => of({ overdue: [], today: [], overdueCount: 0, todayCount: 0 }),
        } },
        { provide: QuoteService, useValue: { unreadCount: () => of({ unreadCount: 3, totalCount: 5 }) } }],
    });
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/integrations/warnings').flush([]);
    fixture.detectChanges();
    expect(query).toHaveBeenCalledOnceWith(0, 1);
    const view = fixture.componentInstance;
    expect(view.totalProducts).toBe(3707);
    expect(view.totalBudgets).toBe(5);
    expect(view.totalOrders).toBe(2);
    expect(view.unreadBudgets).toBe(3);
    expect(fixture.nativeElement.querySelector('a[href="/quotes?unreadOnly=true"]')?.textContent)
      .toContain('Orçamentos não lidos');
    expect(fixture.nativeElement.querySelector('a[href="/quotes"]')?.textContent)
      .toContain('Orçamentos');
    http.verify();
  });
});
