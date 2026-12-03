import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';

@Component({
  selector: 'app-product-images',
  imports: [FormsModule, ButtonModule, InputTextModule],
  template: `
    <fieldset>
      <legend>{{ label() }}</legend>
      @for (url of urls(); track $index; let index = $index) {
        <div class="image">
          @if (preview(url) && requestedImages.has(url)) {
            <img [src]="url" alt="Prévia da imagem" referrerpolicy="no-referrer"
              (error)="failedImages.add(url)" />
          } @else if (preview(url)) {
            <p-button type="button" icon="pi pi-image" [text]="true" ariaLabel="Carregar prévia"
              (onClick)="requestedImages.add(url)" />
          }
          <div class="image-field">
            <label [for]="prefix() + '-' + index">{{ index === 0 ? 'Imagem principal' : 'Imagem ' + (index + 1) }}</label>
            <input pInputText type="url" [id]="prefix() + '-' + index" [ngModel]="url"
              [ngModelOptions]="{ standalone: true }" (ngModelChange)="change(index, $event)"
              placeholder="https://…" />
          </div>
          @if (index > 0) {
            <p-button type="button" icon="pi pi-star" [text]="true" ariaLabel="Definir como principal"
              (onClick)="makeMain(index)" />
          }
          <p-button type="button" icon="pi pi-trash" [text]="true" severity="danger" ariaLabel="Remover imagem"
            (onClick)="remove(index)" />
        </div>
      }
      <p-button type="button" label="Adicionar URL" icon="pi pi-plus" [text]="true" [disabled]="urls().length >= 30"
        (onClick)="add()" />
    </fieldset>
  `,
  styles: [`
    fieldset { min-width: 0; border: 1px solid var(--p-content-border-color, #ddd); border-radius: .5rem; }
    legend { font-weight: 600; }
    .image { display: flex; align-items: end; flex-wrap: wrap; gap: .5rem; margin-block: .75rem; }
    .image img { width: 4rem; height: 4rem; object-fit: contain; align-self: center; }
    .image-field { display: grid; gap: .25rem; flex: 1 1 15rem; }
    .image-field input { width: 100%; }
  `],
})
export class ProductImages {
  readonly label = input.required<string>();
  readonly prefix = input.required<string>();
  readonly urls = model.required<string[]>();
  readonly requestedImages = new Set<string>();
  readonly failedImages = new Set<string>();

  preview(url: string): boolean {
    return /^https?:\/\//i.test(url) && !this.failedImages.has(url);
  }

  add(): void {
    this.urls.set([...this.urls(), '']);
  }

  change(index: number, url: string): void {
    this.urls.set(this.urls().map((value, i) => i === index ? url : value));
  }

  remove(index: number): void {
    this.urls.set(this.urls().filter((_, i) => i !== index));
  }

  makeMain(index: number): void {
    this.urls.set([this.urls()[index], ...this.urls().filter((_, i) => i !== index)]);
  }
}
