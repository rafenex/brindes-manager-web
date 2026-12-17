import { Directive, ElementRef, Input, OnChanges, OnDestroy, Optional } from '@angular/core';
import { Subscription } from 'rxjs';
import { ImageService } from '../services/image.service';

/**
 * Carrega imagens gerenciadas/privadas (como logos e prévias de orçamento/pedido)
 * através do endpoint autenticado `/api/images/managed-content`, aplicando o Blob
 * via Object URL e liberando a memória automaticamente ao trocar ou destruir.
 */
@Directive({
  selector: 'img[appManagedImageSrc]',
  standalone: true,
})
export class ManagedImageSrcDirective implements OnChanges, OnDestroy {
  @Input('appManagedImageSrc') managedUrl: string | null | undefined;
  @Input() fallbackSrc: string | null | undefined;

  private activeSub: Subscription | null = null;
  private activeObjectUrl: string | null = null;
  private lastRequestedManagedUrl: string | null = null;

  constructor(
    private readonly el: ElementRef<HTMLImageElement>,
    @Optional() private readonly imageService: ImageService | null,
  ) {}

  ngOnChanges(): void {
    const trimmedManaged = this.managedUrl?.trim() || null;
    const trimmedFallback = this.fallbackSrc?.trim() || null;

    if (!trimmedManaged) {
      this.cleanupSubscription();
      this.revokeObjectUrl();
      this.lastRequestedManagedUrl = null;
      this.applySrc(trimmedFallback);
      return;
    }

    if (trimmedManaged === this.lastRequestedManagedUrl && this.activeObjectUrl) {
      return;
    }

    if (!this.imageService) {
      this.applySrc(trimmedFallback);
      return;
    }

    this.cleanupSubscription();
    this.revokeObjectUrl();
    this.lastRequestedManagedUrl = trimmedManaged;

    if (trimmedFallback) {
      this.applySrc(trimmedFallback);
    }

    this.activeSub = this.imageService.fetchManagedContent(trimmedManaged).subscribe({
      next: (blob) => {
        this.revokeObjectUrl();
        this.activeObjectUrl = URL.createObjectURL(blob);
        this.applySrc(this.activeObjectUrl);
      },
      error: () => {
        this.revokeObjectUrl();
        this.applySrc(trimmedFallback);
      },
    });
  }

  ngOnDestroy(): void {
    this.cleanupSubscription();
    this.revokeObjectUrl();
  }

  private applySrc(src: string | null): void {
    if (src) {
      this.el.nativeElement.src = src;
    } else {
      this.el.nativeElement.removeAttribute('src');
    }
  }

  private cleanupSubscription(): void {
    if (this.activeSub) {
      this.activeSub.unsubscribe();
      this.activeSub = null;
    }
  }

  private revokeObjectUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }
}
