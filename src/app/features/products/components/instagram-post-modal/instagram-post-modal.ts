import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  InstagramPostContext,
  InstagramPostQuota,
  InstagramPostService,
  ProductInstagramPost,
} from '../../services/instagram-post.service';

interface PostPreviewState {
  imageBase64: string;
  imageContentType: string;
  width: number;
  height: number;
  scenarioId: number | null;
  scenarioName: string;
  referenceImageUrl: string;
  postDescription: string;
  captionWarning: string | null;
  saved: boolean;
}

@Component({
  selector: 'app-instagram-post-modal',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, TextareaModule],
  templateUrl: './instagram-post-modal.html',
  styleUrl: './instagram-post-modal.scss',
})
export class InstagramPostModal {
  private readonly service = inject(InstagramPostService);
  private readonly messages = inject(MessageService);

  readonly productId = input<number | null>(null);
  readonly closed = output<void>();
  readonly postSaved = output<ProductInstagramPost>();

  readonly loadingContext = signal(false);
  readonly contextError = signal('');
  readonly context = signal<InstagramPostContext | null>(null);

  readonly selectedPhotoUrl = signal<string | null>(null);
  readonly postDescription = signal('');
  readonly quota = signal<InstagramPostQuota | null>(null);

  // Geração / prévia
  readonly generating = signal(false);
  readonly regeneratingImage = signal(false);
  readonly savingPost = signal(false);
  readonly generationError = signal('');
  readonly preview = signal<PostPreviewState | null>(null);
  readonly captionDraft = signal('');

  readonly quotaUnlimited = computed(() => {
    const q = this.quota();
    return q !== null && (q.unlimited === true || q.dailyLimit <= 0);
  });

  readonly quotaExhausted = computed(() => {
    const q = this.quota();
    return q !== null && !this.quotaUnlimited() && q.remainingToday <= 0;
  });

  readonly previewDataUrl = computed(() => {
    const p = this.preview();
    if (!p) return '';
    return `data:${p.imageContentType || 'image/jpeg'};base64,${p.imageBase64}`;
  });

  readonly canGenerate = computed(() => {
    const ctx = this.context();
    return (
      ctx !== null &&
      ctx.catalogPhotos.length > 0 &&
      !!this.selectedPhotoUrl() &&
      this.postDescription().trim().length > 0 &&
      !this.quotaExhausted() &&
      !this.generating() &&
      !this.regeneratingImage()
    );
  });

  constructor() {
    effect(() => {
      const id = this.productId();
      if (id !== null) {
        this.resetState();
        this.loadContext(id);
      } else {
        this.resetState();
      }
    });
  }

  onVisibleChange(visible: boolean): void {
    if (!visible) {
      this.closed.emit();
    }
  }

  loadContext(productId: number): void {
    this.loadingContext.set(true);
    this.contextError.set('');
    this.service
      .getContext(productId)
      .pipe(finalize(() => this.loadingContext.set(false)))
      .subscribe({
        next: ctx => {
          this.context.set(ctx);
          this.quota.set(ctx.quota);
          this.selectedPhotoUrl.set(ctx.catalogPhotos[0]?.url ?? null);
        },
        error: err => {
          this.contextError.set(this.extractError(err, 'Não foi possível carregar os dados para criar o post.'));
        },
      });
  }

  generate(): void {
    const id = this.productId();
    const photoUrl = this.selectedPhotoUrl();
    const description = this.postDescription().trim();
    if (!id || !photoUrl || !description || !this.canGenerate()) return;

    this.generating.set(true);
    this.generationError.set('');

    this.service
      .generate(id, {
        referenceImageUrl: photoUrl,
        postDescription: description,
        postDetails: description,
      })
      .pipe(finalize(() => this.generating.set(false)))
      .subscribe({
        next: res => {
          this.quota.set(res.quota);
          this.captionDraft.set(res.caption ?? '');
          this.preview.set({
            imageBase64: res.imageBase64,
            imageContentType: res.imageContentType || 'image/jpeg',
            width: res.width,
            height: res.height,
            scenarioId: res.scenarioId ?? null,
            scenarioName: res.scenarioName || 'Post personalizado',
            referenceImageUrl: res.referenceImageUrl,
            postDescription: description,
            captionWarning: res.captionWarning,
            saved: false,
          });
        },
        error: err => {
          this.generationError.set(
            this.extractError(err, 'Não foi possível gerar o post agora. Tente novamente em instantes.')
          );
        },
      });
  }

  regenerateImage(): void {
    const id = this.productId();
    const photoUrl = this.selectedPhotoUrl();
    const description = this.postDescription().trim();
    const currentPreview = this.preview();
    if (!id || !photoUrl || !description || !currentPreview || this.quotaExhausted()) return;

    this.regeneratingImage.set(true);
    this.generationError.set('');

    this.service
      .regenerateImage(id, {
        referenceImageUrl: photoUrl,
        postDescription: description,
        postDetails: description,
      })
      .pipe(finalize(() => this.regeneratingImage.set(false)))
      .subscribe({
        next: res => {
          this.quota.set(res.quota);
          // Preserva integralmente captionDraft (incluindo edições manuais)
          this.preview.set({
            ...currentPreview,
            imageBase64: res.imageBase64,
            imageContentType: res.imageContentType || 'image/jpeg',
            width: res.width,
            height: res.height,
            referenceImageUrl: photoUrl,
            postDescription: description,
            saved: false,
          });
        },
        error: err => {
          // Em falha, mantém a imagem anterior na prévia
          this.generationError.set(
            this.extractError(err, 'Não foi possível gerar outra imagem. A imagem anterior foi mantida.')
          );
        },
      });
  }

  downloadPreviewImage(): void {
    const p = this.preview();
    const ctx = this.context();
    if (!p) return;
    const ext = p.imageContentType.toLowerCase().includes('png') ? 'png' : 'jpg';
    const ref = (ctx?.productReference || `produto-${ctx?.productId ?? 'post'}`).replace(/[^a-zA-Z0-9_-]/g, '-');
    const link = document.createElement('a');
    link.href = this.previewDataUrl();
    link.download = `post-instagram-${ref}.${ext}`;
    link.click();
  }

  async copyCaption(): Promise<void> {
    const text = this.captionDraft().trim();
    if (!text) {
      this.messages.add({ severity: 'info', summary: 'Legenda vazia', detail: 'Escreva ou gere uma legenda antes de copiar.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      this.messages.add({ severity: 'success', summary: 'Legenda copiada', detail: 'Pronta para colar no Instagram.' });
    } catch {
      this.messages.add({
        severity: 'warn',
        summary: 'Cópia manual',
        detail: 'Não foi possível copiar automaticamente. Selecione o texto no campo de legenda.',
      });
    }
  }

  savePost(): void {
    const id = this.productId();
    const p = this.preview();
    if (!id || !p || this.savingPost()) return;

    this.savingPost.set(true);
    this.generationError.set('');

    this.service
      .savePost(id, {
        imageBase64: p.imageBase64,
        imageContentType: p.imageContentType,
        caption: this.captionDraft(),
        scenarioId: p.scenarioId,
        scenarioName: p.scenarioName || 'Post personalizado',
        referenceImageUrl: p.referenceImageUrl,
        postDetails: p.postDescription || null,
      })
      .pipe(finalize(() => this.savingPost.set(false)))
      .subscribe({
        next: savedPost => {
          this.preview.update(curr => (curr ? { ...curr, saved: true } : null));
          this.postSaved.emit(savedPost);
          this.messages.add({
            severity: 'success',
            summary: 'Post salvo',
            detail: 'Imagem enviada ao R2 e disponível em "Posts salvos" do produto.',
          });
        },
        error: err => {
          this.generationError.set(
            this.extractError(err, 'Não foi possível salvar o post. Você ainda pode baixar a imagem ou copiar a legenda.')
          );
        },
      });
  }

  private resetState(): void {
    this.loadingContext.set(false);
    this.contextError.set('');
    this.context.set(null);
    this.selectedPhotoUrl.set(null);
    this.postDescription.set('');
    this.quota.set(null);
    this.generating.set(false);
    this.regeneratingImage.set(false);
    this.savingPost.set(false);
    this.generationError.set('');
    this.preview.set(null);
    this.captionDraft.set('');
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const apiMessages = err.error?.messages;
      if (Array.isArray(apiMessages) && apiMessages.length > 0 && typeof apiMessages[0] === 'string') {
        return apiMessages[0];
      }
      const apiErrors = err.error?.errors;
      if (Array.isArray(apiErrors) && apiErrors.length > 0 && typeof apiErrors[0] === 'string') {
        return apiErrors[0];
      }
      if (typeof err.error?.message === 'string' && err.error.message.trim()) {
        return err.error.message;
      }
    }
    return fallback;
  }
}
