import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { Category, CategoryService } from '../../../categories/services/category.service';
import { SupplierService } from '../../../suppliers/services/supplier.service';
import { CatalogList } from './catalog-list';
import { CatalogPage, CatalogProduct, CatalogService } from '../../services/catalog.service';
import { ProductService } from '../../../products/services/product.service';
import { CatalogPricingDialog } from '../catalog-pricing/catalog-pricing';

describe('CatalogList', () => {
  let fixture: ComponentFixture<CatalogList>;
  let query: jasmine.Spy;
  let findCategories: jasmine.Spy;
  let remove: jasmine.Spy;
  let confirm: jasmine.Spy;
  let messages: jasmine.Spy;
  let router: Router;
  let pricing: jasmine.Spy;
  let previewPricing: jasmine.Spy;
  let savePricing: jasmine.Spy;
  let synced$: Subject<void>;
  let publishInStore: jasmine.Spy;
  let batchSelection: jasmine.Spy;
  let batchPreview: jasmine.Spy;
  let startBatch: jasmine.Spy;
  let isAdmin: jasmine.Spy;

  const sampleCategories: Category[] = [
    { id: 10, name: 'Canecas', description: null, active: true, source: 'XBZ', createdAt: '', updatedAt: '' },
    { id: 12, name: 'Manuais', description: null, active: true, source: 'MANUAL', createdAt: '', updatedAt: '' },
    { id: 13, name: 'Garrafas', description: null, active: true, source: 'XBZ', createdAt: '', updatedAt: '' },
  ];

  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1sAAAAASUVORK5CYII=';
  const lastSync = { completedAt: '2026-12-02T01:00:00Z', productCount: 2, unconfirmedVariantCount: 1,
    catalogProductCount: 3, notReceivedProductCount: 1 };
  const manual: CatalogProduct = {
    id: 1, source: 'MANUAL', reference: 'MAN-1', name: 'Caneca manual', description: 'Feita à mão',
    active: true, categoryId: 12, categoryName: 'Manuais', markupPercent: null,
    variants: [{
      id: 11, reference: 'MAN-1', name: 'Caneca manual', description: null,
      primaryColor: null, secondaryColor: null, sourceCategory: null, imageUrl: image,
      height: null, width: null, depth: null, active: true, sourcePrice: null, salePrice: 25.5,
      stockQuantity: null, available: null, confirmationStatus: 'PRESENT', supplierName: null,
    }],
  };
  const integrated: CatalogProduct = {
    id: 2, source: 'XBZ', reference: 'CANECA', name: 'Caneca integrada', description: null,
    active: true, categoryId: 10, categoryName: 'Canecas', markupPercent: 15,
    variants: [{
      id: 22, reference: 'CANECA-AZ/BCO', name: 'Caneca integrada', description: 'Cerâmica',
      primaryColor: 'Azul', secondaryColor: 'Branco', sourceCategory: 'Canecas',
      imageUrl: null, height: 8, width: null, depth: null, active: true, sourcePrice: 10, salePrice: null,
      stockQuantity: null, lastKnownStock: 5, available: null, confirmationStatus: 'UNCONFIRMED', supplierName: 'XBZ',
    }],
  };
  let page: CatalogPage;

  beforeEach(() => {
    sessionStorage.removeItem('catalog-list-state');
    page = { page: 0, size: 20, totalItems: 21, lastSync, items: [manual, integrated] };
    query = jasmine.createSpy('query').and.returnValue(of(page));
    findCategories = jasmine.createSpy('findAll').and.returnValue(of(sampleCategories));
    pricing = jasmine.createSpy('pricing');
    previewPricing = jasmine.createSpy('previewPricing');
    savePricing = jasmine.createSpy('savePricing');
    synced$ = new Subject<void>();
    publishInStore = jasmine.createSpy('publishInStore');
    batchSelection = jasmine.createSpy('batchSelection').and.returnValue(of([1, 2, 99]));
    batchPreview = jasmine.createSpy('batchPreview').and.returnValue(of({
      total: 3, eligible: 1, alreadyPublished: 1, invalid: 1, unpriced: 0, prices: [], issues: [],
    }));
    startBatch = jasmine.createSpy('startBatch').and.returnValue(of({
      id: 9, state: 'ACTIVE', total: 3, pending: 1, published: 0, skipped: 2, failed: 0, canceled: 0, issues: [],
    }));
    isAdmin = jasmine.createSpy('isAdmin').and.returnValue(true);
    remove = jasmine.createSpy('delete').and.returnValue(of(void 0));
    confirm = jasmine.createSpy('confirm').and.callFake((options: { accept?: () => void }) => options.accept?.());
    messages = jasmine.createSpy('add');
    TestBed.configureTestingModule({
      imports: [CatalogList],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: CatalogService, useValue: { query, synced$, pricing, previewPricing, savePricing, publishInStore,
          batchSelection, batchPreview, startBatch, batchHistory: () => of([]) } },
        { provide: CategoryService, useValue: { findAll: findCategories } },
        { provide: AuthService, useValue: { isAdmin } },
        { provide: SupplierService, useValue: { findAll: () => of([{ id: 7, name: 'XBZ' }]) } },
        { provide: ProductService, useValue: { delete: remove } },
        { provide: ConfirmationService, useValue: { confirm } },
        { provide: MessageService, useValue: { add: messages } },
      ],
    });
    fixture = TestBed.createComponent(CatalogList);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  it('sorts from the column header across pages and retains selected products', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.toggleBatchSelection([1, 99], true);
    list.paginate({ first: 20, rows: 20 });
    const host: HTMLElement = fixture.nativeElement;
    const stock = [...host.querySelectorAll<HTMLButtonElement>('.sort-header')]
      .find(button => button.textContent?.trim() === 'Estoque')!;
    stock.click();
    fixture.detectChanges();
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', { sort: 'stock', direction: 'asc' });
    expect(stock.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    stock.click();
    fixture.detectChanges();
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', { sort: 'stock', direction: 'desc' });
    expect(stock.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect([...list.batchSelection()]).toEqual([1, 99]);
    list.paginate({ first: 20, rows: 20 });
    expect(query).toHaveBeenCalledWith(1, 20, '', '', '', { sort: 'stock', direction: 'desc' });
  });

  it('keeps the table during a pending query and distinguishes failures from empty results', () => {
    fixture.detectChanges();
    const pending = new Subject<CatalogPage>();
    query.and.returnValue(pending);
    const list = fixture.componentInstance;
    list.sortBy('stock');
    fixture.detectChanges();
    expect(list.loading()).toBeTrue();
    expect(fixture.nativeElement.querySelector('p-table')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Nenhum produto encontrado');
    pending.error(new Error('Falha simulada'));
    fixture.detectChanges();
    expect(list.loading()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Não foi possível consultar o catálogo');
    query.and.returnValue(of({ ...page, items: [], totalItems: 0 }));
    list.retry();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum produto encontrado');
  });

  it('prevents duplicate deactivation and releases the row after an error', () => {
    fixture.detectChanges();
    const pending = new Subject<void>();
    remove.and.returnValue(pending);
    const list = fixture.componentInstance;
    list.deactivate(manual);
    list.deactivate(manual);
    expect(remove).toHaveBeenCalledOnceWith(manual.variants[0].id);
    expect(list.deactivating()).toBe(manual.id);
    pending.error(new Error('Falha simulada'));
    expect(list.deactivating()).toBeNull();
    expect(messages).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
  });

  it('keeps page selections and starts a batch from a confirmed filtered snapshot', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.togglePageSelection(true);
    expect([...list.batchSelection()]).toEqual([1, 2]);
    list.paginate({ first: 20, rows: 20 });
    expect(list.batchSelection().size).toBe(2);
    list.search.set('caneca');
    list.applySearch();
    list.selectFiltered();
    expect(batchSelection).toHaveBeenCalledWith('caneca', '', '', null, null);
    expect([...list.batchSelection()]).toEqual([1, 2, 99]);
    list.previewBatch();
    expect(batchPreview).toHaveBeenCalledOnceWith([1, 2, 99]);
    expect(startBatch).not.toHaveBeenCalled();
    list.confirmBatch();
    expect(startBatch).toHaveBeenCalledOnceWith([1, 2, 99], undefined);
    expect(list.batchJob()?.id).toBe(9);
    list.closeBatch();
  });

  it('previews and confirms updates without pricing or changing the selection', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.toggleBatchSelection([1], true);
    list.previewBatch('UPDATE');
    expect(batchPreview).toHaveBeenCalledOnceWith([1], undefined, 'UPDATE');
    expect(startBatch).not.toHaveBeenCalled();
    list.confirmBatch();
    expect(startBatch).toHaveBeenCalledOnceWith([1], undefined, 'UPDATE');
    list.batchJob.update(job => ({
      ...job!,
      state: 'DONE',
      pending: 0,
      published: 1,
      warnings: [{ productId: 1, reference: 'CANECA', reason: 'Imagem rejeitada\nAssociação recusada' }],
    }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Avisos de imagens da Loja Integrada');
    expect(fixture.nativeElement.textContent).toContain('Imagem rejeitada');
    expect(fixture.nativeElement.textContent).toContain('Associação recusada');
    expect([...list.batchSelection()]).toEqual([1]);
    list.closeBatch();
  });

  it('requires a valid markup and a calculated preview for unpriced items', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.toggleBatchSelection([2], true);
    batchPreview.and.returnValues(of({ total: 1, eligible: 0, alreadyPublished: 0,
      invalid: 0, unpriced: 1, prices: [], issues: [] }), of({ total: 1, eligible: 1,
      alreadyPublished: 0, invalid: 0, unpriced: 1, prices: [{ productId: 2, reference: 'CANECA', salePrice: 25 }], issues: [] }));
    list.previewBatch();
    list.confirmBatch();
    expect(startBatch).not.toHaveBeenCalled();
    list.setBatchMarkup(-1);
    expect(list.markupError()).toContain('não negativo');
    list.setBatchMarkup(150);
    list.calculateBatchPrices();
    expect(batchPreview).toHaveBeenCalledWith([2], 150);
    expect(list.batchPublicationPreview()?.data.prices[0].salePrice).toBe(25);
    list.confirmBatch();
    expect(startBatch).toHaveBeenCalledWith([2], 150);
    list.closeBatch();
  });

  it('filters and paginates the selector and emits the chosen variation', () => {
    const second = { ...integrated.variants[0], id: 23, reference: 'CANECA-BCO/INO', salePrice: 19, imageUrl: image };
    const group = { ...integrated, variants: [...integrated.variants, second] };
    query.and.returnValue(of({ ...page, items: [manual, group] }));
    fixture.componentRef.setInput('orderSelection', true);
    fixture.detectChanges();

    const selector = fixture.componentInstance;
    const picked = jasmine.createSpy('picked');
    selector.variantSelected.subscribe(picked);
    selector.search.set('caneca');
    selector.changeSupplier(7);
    expect(query).toHaveBeenCalledWith(0, 20, 'caneca', '', '', { orderSelection: true, supplierId: 7 });
    selector.paginate({ first: 20, rows: 20 });
    expect(query).toHaveBeenCalledWith(1, 20, 'caneca', '', '', { orderSelection: true, supplierId: 7 });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('table img[loading="lazy"]').length).toBe(2);

    const buttons = () => Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons().find(button => button.getAttribute('aria-label') === 'Ver variações')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.variant-picture img[loading="lazy"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toMatch(/Estoque|Preço de origem|Margem|Precificar/);
    expect(fixture.nativeElement.textContent).toContain('CANECA-BCO/INO');
    expect(fixture.nativeElement.textContent.replace(/\s+/g, ' ')).toContain('Azul / Branco');
    expect(fixture.nativeElement.textContent).not.toContain('002');
    buttons().filter(button => button.textContent?.trim() === 'Selecionar variação')[1].click();
    expect(picked).toHaveBeenCalledOnceWith({ product: group, variant: second });
  });

  it('opens initial pricing and then edits an existing sale price', fakeAsync(() => {
    const empty = { version: 'initial', markupPercent: null, variants: [{ ...integrated.variants[0], salePrice: null }] };
    const saved = { version: 'saved', markupPercent: 20, variants: [{ ...empty.variants[0], salePrice: 12.5 }] };
    const edited = { ...saved, markupPercent: 50, variants: [{ ...saved.variants[0], salePrice: 20 }] };
    pricing.and.returnValues(of(empty), of(saved));
    previewPricing.and.returnValues(of(saved), of(edited));
    savePricing.and.returnValue(of(saved));

    const open = () => {
      fixture.debugElement.queryAll(By.css('button'))
        .find(button => button.nativeElement.getAttribute('aria-label')?.startsWith('Precificar'))!
        .nativeElement.click();
      fixture.detectChanges();
      return fixture.debugElement.query(By.directive(CatalogPricingDialog)).componentInstance as CatalogPricingDialog;
    };
    fixture.detectChanges();
    const first = open();
    expect(first.current()?.markupPercent).toBeNull();
    first.change(20);
    tick(200);
    expect(first.preview()?.variants[0].salePrice).toBe(12.5);
    first.save();
    expect(savePricing).toHaveBeenCalledWith(integrated.id, 'initial', { markupPercent: 20 });
    fixture.detectChanges();

    const second = open();
    expect(second.current()?.markupPercent).toBe(20);
    expect(second.current()?.variants[0].salePrice).toBe(12.5);
    second.change(20, 22);
    tick(200);
    expect(second.preview()?.markupPercent).toBe(50);
    second.save();
    expect(savePricing).toHaveBeenCalledWith(integrated.id, 'saved', { variantId: 22, salePrice: 20 });
    fixture.detectChanges();
  }));

  it('loads both origins with sync summary and localized prices', () => {
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '');
    expect(text).toContain('3 produtos no catálogo XBZ');
    expect(text).toContain('2 recebidos');
    expect(text).toContain('1 não recebidos');
    expect(text).toContain('1 variações sem confirmação');
    expect(text).toContain('Manual');
    expect(text).toContain('Integrado');
    expect(text).toContain('R$ 25,50');
    expect(text).toContain('Precificação pendente');
    expect(text).toContain('Desconhecido');
    expect(text).toContain('XBZ');
    expect(text).not.toContain('Nenhum catálogo integrado importado');
  });

  it('keeps search, pagination and source filter together', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.search.set(' caneca ');
    list.applySearch();
    expect(query).toHaveBeenCalledWith(0, 20, 'caneca', '', '');
    list.paginate({ first: 20, rows: 20 });
    expect(query).toHaveBeenCalledWith(1, 20, 'caneca', '', '');
    list.changeSource('XBZ');
    expect(query).toHaveBeenCalledWith(0, 20, 'caneca', 'XBZ', '');
    list.changePricingFilter('false');
    expect(query).toHaveBeenCalledWith(0, 20, 'caneca', 'XBZ', 'false');
    list.changeSource('');
    expect(query).toHaveBeenCalledWith(0, 20, 'caneca', '', 'false');
  });

  it('refreshes the current page and summary following synchronization', () => {
    fixture.detectChanges();
    fixture.componentInstance.paginate({ first: 20, rows: 20 });
    query.and.returnValue(of({ ...page, page: 1, lastSync: { ...lastSync, productCount: 4 } }));
    synced$.next();
    expect(query).toHaveBeenCalledWith(1, 20, '', '', '');
    expect(fixture.componentInstance.results()?.lastSync?.productCount).toBe(4);
  });

  it('publishes and withdraws using explicit administrative actions and refreshes the current page', () => {
    const initial = { ...manual, publicationStatus: 'NOT_PUBLISHED' as const };
    const published = { ...manual, publicationStatus: 'PUBLISHED' as const, canWithdraw: true };
    query.and.returnValues(of({ ...page, items: [initial] }), of({ ...page, items: [published] }),
      of({ ...page, items: [{ ...published, publicationStatus: 'WITHDRAWN', canWithdraw: false }] }));
    const warning = 'Imagem rejeitada (CANECA): https://example.test/imagem.jpg';
    publishInStore.and.returnValues(of({ warnings: [warning] }), of({}));
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const click = (label: string) => {
      [...host.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === label)!.click();
      fixture.detectChanges();
    };
    expect(host.textContent).toContain('Não publicado');
    expect(publishInStore).not.toHaveBeenCalled();
    click('Publicar na Loja Integrada');
    expect(publishInStore).toHaveBeenCalledWith(manual.id, false);
    expect(confirm).toHaveBeenCalled();
    expect(host.textContent).toContain('Publicado');
    expect(messages).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn', detail: warning }));
    click('Retirar da loja');
    expect(publishInStore).toHaveBeenCalledWith(manual.id, true);
    expect(host.textContent).toContain('Retirado');
  });

  it('opens pricing modal and publishes right after saving when an XBZ product is blocked only by missing price', fakeAsync(() => {
    const unpriced = { ...integrated, salePrice: null, publicationBlockReason: 'Informe o preço de venda do produto.' };
    const empty = { version: 'v1', markupPercent: null, variants: [{ ...integrated.variants[0], salePrice: null }] };
    const saved = { version: 'v2', markupPercent: 30, variants: [{ ...integrated.variants[0], salePrice: 14.5 }] };
    query.and.returnValue(of({ ...page, items: [unpriced] }));
    pricing.and.returnValue(of(empty));
    previewPricing.and.returnValue(of(saved));
    savePricing.and.returnValue(of(saved));
    publishInStore.and.returnValue(of({}));
    fixture.detectChanges();

    const publishButton = [...fixture.nativeElement.querySelectorAll('button')]
      .find((candidate: HTMLButtonElement) => candidate.getAttribute('aria-label') === 'Publicar na Loja Integrada') as HTMLButtonElement;
    expect(publishButton.disabled).toBeFalse();
    publishButton.click();
    fixture.detectChanges();

    const dialog = fixture.debugElement.query(By.directive(CatalogPricingDialog)).componentInstance as CatalogPricingDialog;
    expect(dialog.publishAfterSave()).toBeTrue();
    dialog.change(30);
    tick(200);
    dialog.save();
    expect(savePricing).toHaveBeenCalledWith(unpriced.id, 'v1', { markupPercent: 30 });
    expect(publishInStore).toHaveBeenCalledWith(unpriced.id, false);
  }));

  it('disables publication and displays the current validation reason', () => {
    const product = { ...manual, publicationBlockReason: 'Selecione uma categoria ativa para publicar o produto.' };
    query.and.returnValue(of({ ...page, items: [product] }));
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const button = [...host.querySelectorAll('button')]
      .find(candidate => candidate.getAttribute('aria-label') === 'Publicar na Loja Integrada');
    expect(button?.disabled).toBeTrue();
    expect(host.textContent).not.toContain(product.publicationBlockReason);
    host.querySelector<HTMLButtonElement>('button[aria-label="Ver detalhes de publicação de MAN-1"]')!.click();
    fixture.detectChanges();
    expect(host.textContent).toContain(product.publicationBlockReason);
    fixture.componentInstance.publishInStore(product);
    expect(confirm).not.toHaveBeenCalled();
    expect(publishInStore).not.toHaveBeenCalled();
  });

  it('hides management actions from users without admin access', () => {
    isAdmin.and.returnValue(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/products/new"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[aria-label="Editar Caneca manual"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[aria-label="Desativar Caneca manual"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[aria-label="Publicar na Loja Integrada"]')).toBeNull();
  });

  it('distinguishes the first load without an import from an empty result', () => {
    query.and.returnValue(of({ ...page, items: [], totalItems: 0, lastSync: null }));
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Nenhum catálogo integrado importado');
    expect(text).toContain('Nenhum produto encontrado');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
  });

  it('renders lazy thumbnails automatically and falls back for absent or failed images', () => {
    query.and.returnValue(of({ ...page, items: [{ ...manual, imageUrls: [] }, integrated] }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('img[loading="lazy"]').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.thumbnail .pi-image').length).toBe(1);
    expect(fixture.nativeElement.querySelector('button[aria-label="Carregar imagem"]')).toBeNull();
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.thumbnail .pi-image').length).toBe(2);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('opens details with origin price, sale price, stock and supplier', () => {
    const item = { ...integrated, variants: [{ ...integrated.variants[0], imageUrl: image }] };
    query.and.returnValue(of({ ...page, items: [item] }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Ver detalhes de Caneca integrada"]').click();
    fixture.detectChanges();
    const dialog: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.querySelector('.variant-picture img[loading="lazy"]')?.getAttribute('src')).toBe(image);
    const text = dialog.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Referência: CANECA-AZ/BCO');
    expect(text).not.toContain('001');
    expect(text).toContain('R$ 10,00');
    expect(text).toContain('Sem preço');
    expect(text).toContain('5 unidades');
    expect(text).toContain('Não confirmado');
    expect(text).toContain('XBZ');
    expect(text).toContain('Acréscimo (%): 15%');
  });

  it('offers creation and editing for both sources and deactivation for manual products', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    const button = (label: string) => fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);

    expect(button('Editar Caneca manual')).not.toBeNull();
    expect(button('Editar Caneca integrada')).not.toBeNull();
    expect(button('Desativar Caneca integrada')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/products/new"]')).not.toBeNull();

    button('Editar Caneca manual').click();
    expect(router.navigate).toHaveBeenCalledWith(['/products', manual.id, 'edit']);

    button('Editar Caneca integrada').click();
    expect(router.navigate).toHaveBeenCalledWith(['/products', integrated.id, 'edit']);

    button('Desativar Caneca manual').click();
    expect(confirm).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith(11);
    expect(messages).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    expect(query).toHaveBeenCalledTimes(2);
    expect(list.canManage(integrated)).toBeFalse();
  });

  it('shows the reference conflict returned when deactivation is refused', () => {
    remove.and.returnValue(throwError(() => ({ error: { messages: ['Já existe um produto com a referência MAN-1'] } })));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-label="Desativar Caneca manual"]').click();
    expect(messages).toHaveBeenCalledWith(jasmine.objectContaining({
      severity: 'error',
      detail: 'Já existe um produto com a referência MAN-1',
    }));
  });

  it('displays category in table and details and filters in both modes', () => {
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('Canecas');
    expect(text).toContain('Manuais');

    const list = fixture.componentInstance;
    list.changeCategory(10);
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', { categoryId: 10 });

    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', { categoryId: 10 });

    list.changeCategory(13);
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', { categoryId: 13 });

    synced$.next();
    expect(findCategories).toHaveBeenCalledTimes(2);
  });

  it('filters by category in order selection modal', () => {
    fixture.componentRef.setInput('orderSelection', true);
    fixture.detectChanges();

    const selector = fixture.componentInstance;
    selector.changeCategory(10);
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', {
      orderSelection: true,
      categoryId: 10,
    });
  });

  it('filters the products screen by supplier with pagination and the other filters', () => {
    fixture.detectChanges();
    const list = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('label[for="catalog-supplier"]')).not.toBeNull();

    list.changeSupplier(7);
    expect(query).toHaveBeenCalledWith(0, 20, '', '', '', { supplierId: 7 });

    list.changeSource('LOJA_INTEGRADA');
    expect(query).toHaveBeenCalledWith(0, 20, '', 'LOJA_INTEGRADA', '', { supplierId: 7 });

    list.changePricingFilter('false');
    expect(query).toHaveBeenCalledWith(0, 20, '', 'LOJA_INTEGRADA', 'false', { supplierId: 7 });

    list.paginate({ first: 40, rows: 20 });
    expect(query).toHaveBeenCalledWith(2, 20, '', 'LOJA_INTEGRADA', 'false', { supplierId: 7 });

    list.changeSupplier(null);
    expect(query).toHaveBeenCalledWith(0, 20, '', 'LOJA_INTEGRADA', 'false');
  });

  it('clears temporary selection on filter change and preserves it across pages', () => {
    const fixture = TestBed.createComponent(CatalogList);
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.toggleBatchSelection([manual.id], true);
    expect(list.batchSelection().has(manual.id)).toBeTrue();

    list.paginate({ first: 20, rows: 20 });
    expect(list.batchSelection().has(manual.id)).toBeTrue();

    list.changeSource('XBZ');
    expect(list.batchSelection().size).toBe(0);
  });

  it('accumulates unique products in batch, allows individual removal and clearing', () => {
    const fixture = TestBed.createComponent(CatalogList);
    fixture.detectChanges();
    const list = fixture.componentInstance;
    list.toggleBatchSelection([manual.id], true);
    list.addSelectedToBatch();
    expect(list.batchItems().map(i => i.id)).toEqual([manual.id]);
    expect(list.batchSelection().size).toBe(0);

    list.toggleBatchSelection([manual.id, integrated.id], true);
    list.addSelectedToBatch();
    expect(list.batchItems().map(i => i.id)).toEqual([manual.id, integrated.id]);

    list.removeFromBatch(manual.id);
    expect(list.batchItems().map(i => i.id)).toEqual([integrated.id]);

    list.clearBatch();
    expect(list.batchItems().length).toBe(0);
  });
});
