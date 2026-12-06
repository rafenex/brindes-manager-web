import { Component, inject, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';

import { ImageService } from '../../services/image.service';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Component({
  selector: 'app-image-input',
  imports: [FormsModule, ButtonModule, InputTextModule, TooltipModule],
  template: `
    <div class="image-input">
      <div class="preview-box" [class.has-image]="hasValidPreview()">
        @if (hasValidPreview()) {
          <img
            [src]="url()"
            [alt]="label() || 'Prévia da imagem'"
            referrerpolicy="no-referrer"
            (error)="onPreviewError()"
          />
        } @else {
          <i class="pi pi-image" aria-hidden="true"></i>
        }
      </div>

      <div class="controls">
        @if (label()) {
          <label [for]="inputId()">{{ label() }}</label>
        }

        <div class="input-row">
          <input
            pInputText
            type="url"
            [id]="inputId()"
            [ngModel]="url()"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="onUrlChange($event)"
            [placeholder]="placeholder()"
            [disabled]="disabled() || uploading"
          />

          <input
            #fileInput
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            (change)="onFileSelected($event, fileInput)"
          />

          <p-button
            type="button"
            icon="pi pi-upload"
            [label]="compact() ? '' : 'Enviar'"
            [ariaLabel]="'Enviar imagem para ' + (label() || 'este campo')"
            pTooltip="Enviar arquivo (JPG, PNG ou WebP até 10 MB)"
            severity="secondary"
            [outlined]="true"
            [loading]="uploading"
            [disabled]="disabled() || uploading"
            (onClick)="fileInput.click()"
          />

          @if (showRemove()) {
            <p-button
              type="button"
              icon="pi pi-trash"
              ariaLabel="Remover imagem"
              pTooltip="Remover imagem"
              severity="danger"
              [text]="true"
              [disabled]="disabled() || uploading || (!allowEmptyRemove() && !url())"
              (onClick)="onRemove()"
            />
          }
        </div>

        @if (errorMessage) {
          <small class="error-text" role="alert">{{ errorMessage }}</small>
        }
      </div>
    </div>
  `,
  styles: [`
    .image-input {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      width: 100%;
    }
    .preview-box {
      width: 4.25rem;
      height: 4.25rem;
      flex-shrink: 0;
      border-radius: 8px;
      border: 1px solid var(--app-border, #ddd);
      background: var(--app-bg, #f8fafc);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      color: var(--app-muted, #64748b);
    }
    .preview-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .controls {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
    }
    .controls label {
      font-weight: 500;
      font-size: 0.9rem;
    }
    .input-row {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
    .input-row input[type="url"] {
      flex: 1 1 14rem;
      min-width: 0;
    }
    .error-text {
      color: #dc2626;
      font-size: 0.85rem;
    }
  `],
})
export class ImageInput {
  private readonly imageService = inject(ImageService);

  readonly label = input<string>('');
  readonly inputId = input<string>('image-input');
  readonly placeholder = input<string>('https://… ou envie uma imagem');
  readonly disabled = input<boolean>(false);
  readonly compact = input<boolean>(false);
  readonly showRemove = input<boolean>(true);
  readonly allowEmptyRemove = input<boolean>(false);

  readonly url = model<string>('');
  readonly removed = output<void>();
  readonly uploaded = output<string>();

  uploading = false;
  errorMessage = '';
  private failedUrl: string | null = null;

  hasValidPreview(): boolean {
    const current = (this.url() ?? '').trim();
    return /^https?:\/\//i.test(current) && this.failedUrl !== current;
  }

  onUrlChange(value: string): void {
    this.errorMessage = '';
    this.failedUrl = null;
    this.url.set(value);
  }

  onPreviewError(): void {
    this.failedUrl = (this.url() ?? '').trim();
  }

  onFileSelected(event: Event, fileInput: HTMLInputElement): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    fileInput.value = '';
    if (!file) {
      return;
    }

    this.errorMessage = '';
    if (file.size > MAX_FILE_BYTES) {
      this.errorMessage = 'A imagem excede o limite máximo de 10 MB.';
      return;
    }
    if (file.type && !ALLOWED_TYPES.has(file.type)) {
      this.errorMessage = 'Formato inválido. Utilize JPG, PNG ou WebP.';
      return;
    }

    this.uploading = true;
    this.imageService
      .upload(file)
      .pipe(finalize(() => (this.uploading = false)))
      .subscribe({
        next: (response) => {
          this.failedUrl = null;
          this.url.set(response.url);
          this.uploaded.emit(response.url);
        },
        error: (error) => {
          this.errorMessage =
            error.error?.messages?.[0] ?? 'Não foi possível enviar a imagem.';
        },
      });
  }

  onRemove(): void {
    this.errorMessage = '';
    this.failedUrl = null;
    this.url.set('');
    this.removed.emit();
  }
}
