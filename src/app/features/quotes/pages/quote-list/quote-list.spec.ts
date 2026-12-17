import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { Order } from '../../../orders/services/order.service';
import { ImageService } from '../../../../shared/services/image.service';
import { QuoteService, QuoteSummary } from '../../services/quote.service';
import { QuoteList } from './quote-list';

describe('QuoteList', () => {
  const quote: QuoteSummary = {
    id: 10,
    subject: 'Novo orçamento da loja',
    sender: 'loja@example.test',
    customerName: 'Empresa Cliente',
    customerEmail: 'cliente@example.test',
    customerPhone: '11999999999',
    total: 500,
    itemsCount: 2,
    receivedAt: '2026-12-05T20:00:00Z',
    unread: true,
    status: 'PENDING',
    orderId: null,
    orderCode: null,
    pendingReason: null,
  };

  let service: jasmine.SpyObj<QuoteService>;
  let router: jasmine.SpyObj<Router>;
  let imageService: jasmine.SpyObj<ImageService>;
  let component: QuoteList;

  beforeEach(() => {
    service = jasmine.createSpyObj<QuoteService>('QuoteService', ['list', 'findById', 'setUnread', 'createOrder']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    imageService = jasmine.createSpyObj<ImageService>('ImageService', ['fetchManagedContent']);
    service.list.and.returnValue(of([{ ...quote }]));
    service.setUnread.and.returnValue(of(undefined));
    const route = { snapshot: { queryParamMap: convertToParamMap({}) } } as ActivatedRoute;
    component = new QuoteList(service, router, new MessageService(), route, imageService);
    component.ngOnInit();
  });

  it('loads quotes and toggles read/unread state exclusively on quotes', () => {
    expect(service.list).toHaveBeenCalledOnceWith(false, 0);
    expect(component.quotes.length).toBe(1);
    expect(component.quotes[0].unread).toBeTrue();

    component.toggleUnread(component.quotes[0]);
    expect(service.setUnread).toHaveBeenCalledOnceWith(10, false);
    expect(component.quotes[0].unread).toBeFalse();
  });

  it('creates an editable order from quote and redirects to /orders/:id/edit', () => {
    service.createOrder.and.returnValue(of({ id: 77, code: 'LI-77' } as Order));
    component.createOrder(10);

    expect(service.createOrder).toHaveBeenCalledOnceWith(10);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/orders', 77, 'edit']);
  });

  it('navigates directly to the linked generated order', () => {
    component.openOrder(77);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/orders', 77, 'edit']);
  });

  it('opens quote logo and preview via authenticated ImageService', () => {
    const blob = new Blob(['png'], { type: 'image/png' });
    imageService.fetchManagedContent.and.returnValue(of(blob));
    const openSpy = spyOn(window, 'open').and.returnValue(null);
    const preventDefault = jasmine.createSpy('preventDefault');

    component.openArtwork(
      'https://api.exemplo.com.br/api/public/storage/companies/1/private/previa.png',
      { preventDefault } as unknown as Event,
    );

    expect(preventDefault).toHaveBeenCalled();
    expect(imageService.fetchManagedContent).toHaveBeenCalledOnceWith(
      'https://api.exemplo.com.br/api/public/storage/companies/1/private/previa.png',
    );
    expect(openSpy).toHaveBeenCalledWith(jasmine.stringMatching(/^blob:/), '_blank', 'noopener');
  });
});
