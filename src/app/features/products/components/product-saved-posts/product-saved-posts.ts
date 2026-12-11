import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { finalize } from 'rxjs';
import { InstagramPostService, ProductInstagramPost } from '../../services/instagram-post.service';

@Component({
  selector: 'app-product-saved-posts',
  standalone: true,
  imports: [DatePipe, ButtonModule],
  templateUrl: './product-saved-posts.html',
  styleUrl: './product-saved-posts.scss',
})
export class ProductSavedPosts {
  private readonly service = inject(InstagramPostService, { optional: true });
  private readonly messages = inject(MessageService, { optional: true });
  private readonly confirmation = inject(ConfirmationService, { optional: true });

  readonly productId = input<number | null>(null);
  readonly canEdit = input(false);
  readonly refreshTrigger = input(0);

  readonly posts = signal<ProductInstagramPost[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly deletingId = signal<number | null>(null);

  constructor() {
    effect(() => {
      const id = this.productId();
      // Dependência explícita para recarregar após novos salvamentos
      this.refreshTrigger();
      if (id) {
        this.load(id);
      } else {
        this.posts.set([]);
      }
    });
  }

  load(productId: number): void {
    if (!this.service) {
      this.posts.set([]);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.service
      .listSavedPosts(productId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: items => this.posts.set(items),
        error: () => this.error.set('Não foi possível carregar os posts salvos deste produto.'),
      });
  }

  async copyCaption(post: ProductInstagramPost): Promise<void> {
    if (!post.caption?.trim()) {
      this.messages?.add({ severity: 'info', summary: 'Sem legenda', detail: 'Este post não possui legenda cadastrada.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(post.caption);
      this.messages?.add({ severity: 'success', summary: 'Legenda copiada', detail: 'Pronta para colar no Instagram.' });
    } catch {
      this.messages?.add({ severity: 'warn', summary: 'Cópia manual', detail: 'Não foi possível copiar automaticamente. Selecione e copie o texto.' });
    }
  }

  downloadImage(post: ProductInstagramPost): void {
    const link = document.createElement('a');
    link.href = post.imageUrl;
    link.download = `post-instagram-produto-${post.productId}-${post.id}.jpg`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  confirmDelete(post: ProductInstagramPost): void {
    if (!this.canEdit()) return;
    if (!this.confirmation) {
      this.deletePost(post);
      return;
    }
    this.confirmation.confirm({
      header: 'Excluir post salvo',
      message: 'Deseja excluir este post salvo? A imagem será removida do armazenamento se não estiver vinculada a outros registros.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.deletePost(post),
    });
  }

  private deletePost(post: ProductInstagramPost): void {
    if (!this.service) return;
    this.deletingId.set(post.id);
    this.service
      .deleteSavedPost(post.productId, post.id)
      .pipe(finalize(() => this.deletingId.set(null)))
      .subscribe({
        next: () => {
          this.posts.update(list => list.filter(item => item.id !== post.id));
          this.messages?.add({ severity: 'success', summary: 'Post excluído', detail: 'O post salvo foi removido.' });
        },
        error: () => {
          this.messages?.add({ severity: 'error', summary: 'Erro', detail: 'Não foi possível excluir o post salvo.' });
        },
      });
  }
}
