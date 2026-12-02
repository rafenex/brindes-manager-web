import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { XbzCatalogList } from './xbz-catalog-list';
import { XbzCatalogPage, XbzCatalogService } from '../../services/xbz-catalog.service';

describe('XbzCatalogList', () => {
  let fixture: ComponentFixture<XbzCatalogList>;
  const lastSync = { completedAt: '2026-12-02T01:00:00Z', productCount: 1, unconfirmedVariantCount: 1 };
  const page: XbzCatalogPage = {
    page: 0, size: 20, totalItems: 21, lastSync,
    items: [{ codigoAmigavel: 'CAN', name: 'Caneca', variants: [{
      codigoXbz: '001', name: 'Caneca', description: 'Caneca de cerâmica', category: null, subcategory: null,
      primaryColor: 'Azul', secondaryColor: 'Branco', height: null, width: null, depth: null,
      imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1sAAAAASUVORK5CYII=',
      confirmationStatus: 'UNCONFIRMED', available: null, stockQuantity: null, sourcePrice: 1234.56,
    }] }],
  };
  let query: jasmine.Spy;

  beforeEach(() => {
    query = jasmine.createSpy('query').and.returnValue(of(page));
    TestBed.configureTestingModule({
      imports: [XbzCatalogList],
      providers: [provideNoopAnimations(), { provide: XbzCatalogService, useValue: { query } }],
    });
    fixture = TestBed.createComponent(XbzCatalogList);
  });

  it('loads locally and preserves pagination and search', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    expect(query).toHaveBeenCalledWith(0, 20, '');
    expect(fixture.nativeElement.textContent).toContain('1 produto');
    expect(fixture.nativeElement.textContent).toMatch(/\d{2}\/12\/2026 \d{2}:\d{2}/);
    list.paginate({ first: 20, rows: 20 });
    expect(query).toHaveBeenCalledWith(1, 20, '');
    list.search.set('001');
    list.applySearch();
    expect(query).toHaveBeenCalledWith(0, 20, '001');
  });

  it('uses lazy thumbnails and opens variant details with localized price and unknown stock', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('img[loading="lazy"]').length).toBe(1);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    fixture.nativeElement.querySelector('button[aria-label="Ver detalhes de Caneca"]').click();
    fixture.detectChanges();
    const dialog: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Código XBZ: 001');
    expect(dialog.textContent).toContain('Caneca de cerâmica');
    expect(dialog.textContent?.replace(/\s+/g, ' ')).toContain('Azul / Branco');
    expect(dialog.textContent).toContain('Estoque desconhecido');
    expect(dialog.textContent).toMatch(/R\$\s*1\.234,56/);
    expect(dialog.querySelector('img[loading="lazy"]')).not.toBeNull();
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.thumbnail .pi-image')).not.toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('distinguishes a first load with no import from an empty search after synchronization', () => {
    query.and.returnValue(of({ ...page, items: [], totalItems: 0, lastSync: null }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ainda não houve sincronização');
    query.and.returnValue(of({ ...page, items: [], totalItems: 0 }));
    fixture.componentInstance.applySearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum produto encontrado');
  });
});
