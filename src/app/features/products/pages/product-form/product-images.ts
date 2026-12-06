import { Component, inject, input, model } from '@angular/core';
import { finalize } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';

import { ImageInput } from '../../../../shared/components/image-input/image-input';
import { ImageService } from '../../../../shared/services/image.service';

const MAX_IMAGES = 30;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Component({
  selector: 'app-product-images',
  imports: [ButtonModule, TooltipModule, ImageInput],
  template: `
    <fieldset>
      <legend>{{ label() }}</legend>
      @for (url of urls(); track $index; let index = $index) {
        <div class="image-row">
          <div class="image-main">
            <app-image-input
              [label]="index === 0 ? 'Imagem principal' : 'Imagem ' + (index + 1)"
              [inputId]="prefix() + '-' + index"
              [url]="url"
              [compact]="true"
              [allowEmptyRemove]="true"
              (urlChange)="change(index, $event)"
              (removed)="remove(index)"
            />
          </div>
          @if (index > 0) {
            <p-button
              type="button"
              icon="pi pi-star"
              [text]="true"
              ariaLabel="Definir como principal"
              pTooltip="Definir como imagem principal"
              (onClick)="makeMain(index)"
            />
          }
        </div>
      }

      @if (uploadError) {
        <small class="upload-error" role="alert">{{ uploadError }}</small>
      }

      <div class="gallery-actions">
        <input
          #galleryUpload
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          (change)="onDirectUpload($event, galleryUpload)"
        />
        <p-button
          type="button"
          label="Enviar imagem"
          icon="pi pi-upload"
          [outlined]="true"
          size="small"
          [loading]="uploadingNew"
          [disabled]="uploadingNew || urls().length >= maxImages"
          (onClick)="galleryUpload.click()"
        />
        <p-button
          type="button"
          label="Adicionar URL"
          icon="pi pi-plus"
          [text]="true"
          size="small"
          [disabled]="urls().length >= maxImages"
          (onClick)="add()"
        />
      </div>
    </fieldset>
  `,
  styles: [`
    fieldset {
      min-width: 0;
      border: 1px solid var(--p-content-border-color, #ddd);
      border-radius: .5rem;
      padding: .75rem 1rem;
    }
    legend {
      font-weight: 600;
      padding-inline: .35rem;
    }
    .image-row {
      display: flex;
      align-items: center;
      gap: .4rem;
      margin-block: .75rem;
    }
    .image-main {
      flex: 1 1 auto;
      min-width: 0;
    }
    .gallery-actions {
      display: flex;
      align-items: center;
      gap: .5rem;
      flex-wrap: wrap;
      margin-top: .5rem;
    }
    .upload-error {
      display: block;
      color: #dc2626;
      font-size: .85rem;
      margin-bottom: .5rem;
    }
  `],
})
export class ProductImages {
  private readonly imageService = inject(ImageService);

  readonly maxImages = MAX_IMAGES;
  readonly label = input.required<string>();
  readonly prefix = input.required<string>();
  readonly urls = model.required<string[]>();

  uploadingNew = false;
  uploadError = '';

  add(): void {
    if (this.urls().length >= MAX_IMAGES) return;
    this.urls.set([...this.urls(), '']);
  }

  change(index: number, url: string): void {
    this.urls.set(this.urls().map((value, i) => (i === index ? url : value)));
  }

  remove(index: number): void {
    this.urls.set(this.urls().filter((_, i) => i !== index));
  }

  makeMain(index: number): void {
    this.urls.set([this.urls()[index], ...this.urls().filter((_, i) => i !== index)]);
  }

  onDirectUpload(event: Event, fileInput: HTMLInputElement): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    fileInput.value = '';
    if (!file || this.urls().length >= MAX_IMAGES) {
      return;
    }

    this.uploadError = '';
    if (file.size > MAX_FILE_BYTES) {
      this.uploadError = 'A imagem excede o limite máximo de 10 MB.';
      return;
    }
    if (file.type && !ALLOWED_TYPES.has(file.type)) {
      this.uploadError = 'Formato inválido. Utilize JPG, PNG ou WebP.';
      return;
    }

    this.uploadingNew = true;
    this.imageService
      .upload(file)
      .pipe(finalize(() => (this.uploadingNew = false)))
      .subscribe({
        next: (response) => {
          this.urls.set([...this.urls(), response.url]);
        },
        error: (error) => {
          this.uploadError = error.error?.messages?.[0] ?? 'Não foi possível enviar a imagem.';
        },
      });
  }
}
