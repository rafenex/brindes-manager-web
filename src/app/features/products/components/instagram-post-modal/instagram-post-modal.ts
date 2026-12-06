import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  InstagramPostContext,
  InstagramPostQuota,
  InstagramPostScenario,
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
  postDetails: string;
  captionWarning: string | null;
  saved: boolean;
}

@Component({
  selector: 'app-instagram-post-modal',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    TextareaModule,
  ],
  templateUrl: './instagram-post-modal.html',
  styleUrl: './instagram-post-modal.scss',
})
export class InstagramPostModal {
  private readonly service = inject(InstagramPostService);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);

  readonly productId = input<number | null>(null);
  readonly closed = output<void>();
  readonly postSaved = output<ProductInstagramPost>();

  readonly loadingContext = signal(false);
  readonly contextError = signal('');
  readonly context = signal<InstagramPostContext | null>(null);

  readonly selectedPhotoUrl = signal<string | null>(null);
  readonly selectedScenarioId = signal<number | null>(null);
  readonly postDetails = signal('');

  readonly scenarios = signal<InstagramPostScenario[]>([]);
  readonly quota = signal<InstagramPostQuota | null>(null);

  // Formulário inline de cenário personalizado (+ Adicionar / Editar)
  readonly scenarioFormOpen = signal(false);
  readonly editingScenarioId = signal<number | null>(null);
  readonly scenarioNameDraft = signal('');
  readonly scenarioDescriptionDraft = signal('');
  readonly savingScenario = signal(false);
  readonly deletingScenario = signal(false);
  readonly scenarioError = signal('');

  // Geração / prévia
  readonly generating = signal(false);
  readonly regeneratingImage = signal(false);
  readonly savingPost = signal(false);
  readonly generationError = signal('');
  readonly preview = signal<PostPreviewState | null>(null);
  readonly captionDraft = signal('');

  readonly selectedScenario = computed(() => {
    const id = this.selectedScenarioId();
    return this.scenarios().find(item => item.id === id) ?? null;
  });

  readonly quotaExhausted = computed(() => {
    const q = this.quota();
    return q !== null && q.remainingToday <= 0;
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
      this.selectedScenarioId() !== null &&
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
          this.scenarios.set(ctx.scenarios);
          this.quota.set(ctx.quota);
          this.selectedPhotoUrl.set(ctx.catalogPhotos[0]?.url ?? null);
          this.selectedScenarioId.set(ctx.scenarios[0]?.id ?? null);
        },
        error: err => {
          this.contextError.set(this.extractError(err, 'Não foi possível carregar os dados para criar o post.'));
        },
      });
  }

  openNewScenarioForm(): void {
    this.editingScenarioId.set(null);
    this.scenarioNameDraft.set('');
    this.scenarioDescriptionDraft.set('');
    this.scenarioError.set('');
    this.scenarioFormOpen.set(true);
  }

  openEditScenarioForm(): void {
    const current = this.selectedScenario();
    if (!current || current.isDefault) return;
    this.editingScenarioId.set(current.id);
    this.scenarioNameDraft.set(current.name);
    this.scenarioDescriptionDraft.set(current.description);
    this.scenarioError.set('');
    this.scenarioFormOpen.set(true);
  }

  cancelScenarioForm(): void {
    this.scenarioFormOpen.set(false);
    this.editingScenarioId.set(null);
    this.scenarioError.set('');
  }

  saveScenario(): void {
    const name = this.scenarioNameDraft().trim();
    const description = this.scenarioDescriptionDraft().trim();
    if (name.length < 2) {
      this.scenarioError.set('Informe um nome para o cenário (mínimo 2 caracteres).');
      return;
    }
    if (description.length < 5) {
      this.scenarioError.set('Informe a descrição da cena (mínimo 5 caracteres).');
      return;
    }

    this.savingScenario.set(true);
    this.scenarioError.set('');
    const editId = this.editingScenarioId();
    const request$ = editId
      ? this.service.updateScenario(editId, { name, description })
      : this.service.createScenario({ name, description });

    request$.pipe(finalize(() => this.savingScenario.set(false))).subscribe({
      next: saved => {
        if (editId) {
          this.scenarios.update(list => list.map(item => (item.id === saved.id ? saved : item)));
          this.messages.add({ severity: 'success', summary: 'Cenário atualizado', detail: `"${saved.name}" foi salvo.` });
        } else {
          this.scenarios.update(list => [...list, saved]);
          this.selectedScenarioId.set(saved.id);
          this.messages.add({
            severity: 'success',
            summary: 'Cenário adicionado',
            detail: `"${saved.name}" foi salvo e selecionado para uso da equipe.`,
          });
        }
        this.scenarioFormOpen.set(false);
        this.editingScenarioId.set(null);
      },
      error: err => {
        this.scenarioError.set(this.extractError(err, 'Não foi possível salvar o cenário.'));
      },
    });
  }

  confirmDeleteScenario(): void {
    const current = this.selectedScenario();
    if (!current || current.isDefault) return;
    this.confirmation.confirm({
      header: 'Excluir cenário personalizado',
      message: `Deseja excluir o cenário "${current.name}"? Posts já salvos não serão alterados.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.deleteScenario(current),
    });
  }

  private deleteScenario(scenario: InstagramPostScenario): void {
    this.deletingScenario.set(true);
    this.service
      .deleteScenario(scenario.id)
      .pipe(finalize(() => this.deletingScenario.set(false)))
      .subscribe({
        next: () => {
          this.scenarios.update(list => list.filter(item => item.id !== scenario.id));
          this.selectedScenarioId.set(this.scenarios()[0]?.id ?? null);
          this.messages.add({ severity: 'success', summary: 'Cenário excluído', detail: `"${scenario.name}" foi removido.` });
        },
        error: err => {
          this.messages.add({
            severity: 'error',
            summary: 'Erro',
            detail: this.extractError(err, 'Não foi possível excluir o cenário.'),
          });
        },
      });
  }

  generate(): void {
    const id = this.productId();
    const photoUrl = this.selectedPhotoUrl();
    const scenarioId = this.selectedScenarioId();
    if (!id || !photoUrl || !scenarioId || !this.canGenerate()) return;

    this.generating.set(true);
    this.generationError.set('');
    const details = this.postDetails().trim();

    this.service
      .generate(id, {
        referenceImageUrl: photoUrl,
        scenarioId,
        postDetails: details || null,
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
            scenarioId: res.scenarioId,
            scenarioName: res.scenarioName,
            referenceImageUrl: res.referenceImageUrl,
            postDetails: details,
            captionWarning: res.captionWarning,
            saved: false,
          });
        },
        error: err => {
          this.generationError.set(
            this.extractError(err, 'Não foi possível gerar o post agora. Nenhuma geração foi descontada.')
          );
        },
      });
  }

  regenerateImage(): void {
    const id = this.productId();
    const photoUrl = this.selectedPhotoUrl();
    const scenarioId = this.selectedScenarioId();
    const currentPreview = this.preview();
    if (!id || !photoUrl || !scenarioId || !currentPreview || this.quotaExhausted()) return;

    this.regeneratingImage.set(true);
    this.generationError.set('');
    const details = this.postDetails().trim();

    this.service
      .regenerateImage(id, {
        referenceImageUrl: photoUrl,
        scenarioId,
        postDetails: details || null,
      })
      .pipe(finalize(() => this.regeneratingImage.set(false)))
      .subscribe({
        next: res => {
          this.quota.set(res.quota);
          const scenarioName = this.selectedScenario()?.name ?? currentPreview.scenarioName;
          // Preserva integralmente captionDraft (incluindo edições manuais)
          this.preview.set({
            ...currentPreview,
            imageBase64: res.imageBase64,
            imageContentType: res.imageContentType || 'image/jpeg',
            width: res.width,
            height: res.height,
            scenarioId,
            scenarioName,
            referenceImageUrl: photoUrl,
            postDetails: details,
            saved: false,
          });
        },
        error: err => {
          // Em falha, mantém a imagem anterior na prévia e não consome cota
          this.generationError.set(
            this.extractError(err, 'Não foi possível gerar outra imagem. A imagem anterior foi mantida e sua cota não foi consumida.')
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
        scenarioName: p.scenarioName,
        referenceImageUrl: p.referenceImageUrl,
        postDetails: p.postDetails || null,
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
    this.selectedScenarioId.set(null);
    this.postDetails.set('');
    this.scenarios.set([]);
    this.quota.set(null);
    this.scenarioFormOpen.set(false);
    this.editingScenarioId.set(null);
    this.scenarioNameDraft.set('');
    this.scenarioDescriptionDraft.set('');
    this.scenarioError.set('');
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
