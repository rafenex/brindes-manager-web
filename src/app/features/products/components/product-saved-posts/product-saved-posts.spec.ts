import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { InstagramPostService, ProductInstagramPost } from '../../services/instagram-post.service';
import { ProductSavedPosts } from './product-saved-posts';

describe('ProductSavedPosts', () => {
  let serviceSpy: jasmine.SpyObj<InstagramPostService>;

  const samplePosts: ProductInstagramPost[] = [
    {
      id: 1,
      productId: 10,
      imageUrl: 'https://pub.r2.dev/post-1.jpg',
      caption: 'Legenda salva para DVR Brindes.',
      scenarioName: 'Imobiliária · Entrega de chaves',
      referenceImageUrl: 'https://cdn.test/er143b-rosa.jpg',
      postDetails: null,
      createdByName: 'Rafael',
      createdAt: '2026-12-06T17:15:00-03:00',
    },
  ];

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<InstagramPostService>('InstagramPostService', [
      'listSavedPosts',
      'deleteSavedPost',
    ]);
    serviceSpy.listSavedPosts.and.returnValue(of(samplePosts));
    serviceSpy.deleteSavedPost.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [ProductSavedPosts],
      providers: [
        { provide: InstagramPostService, useValue: serviceSpy },
        MessageService,
        ConfirmationService,
      ],
    }).compileComponents();
  });

  it('renders saved posts for read-only users without delete button', () => {
    const fixture = TestBed.createComponent(ProductSavedPosts);
    fixture.componentRef.setInput('productId', 10);
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Posts salvos');
    expect(text).toContain('Legenda salva para DVR Brindes.');
    expect(text).not.toContain('Excluir');
  });

  it('shows delete button when user can edit product', () => {
    const fixture = TestBed.createComponent(ProductSavedPosts);
    fixture.componentRef.setInput('productId', 10);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Excluir');
  });
});
