import { finalize } from 'rxjs';
import { Component, Optional } from '@angular/core';
import { MessageService } from 'primeng/api';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';

import { CategoryService } from '../../services/category.service';
import { ImageInput } from '../../../../shared/components/image-input/image-input';

@Component({
  selector: 'app-category-form',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    TextareaModule,
    ImageInput
  ],
  templateUrl: './category-form.html',
  styleUrl: './category-form.scss'
})
export class CategoryForm {

  form;
  loading = false;
  saving = false;
  loadFailed = false;
  saveError = '';
  categoryId: number | null = null;
  imageUrl = '';

  constructor(
    private readonly fb: FormBuilder,
    private readonly categoryService: CategoryService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    @Optional() private readonly messages?: MessageService,
  ) {
    this.form = this.fb.nonNullable.group({
      name: ['', Validators.required],
      description: ['']
    });

    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.categoryId = Number(id);
      this.loadCategory();
    }
  }

  loadCategory(): void {
    if (!this.categoryId) {
      return;
    }

    this.loading = true;

    this.categoryService.findById(this.categoryId).subscribe({
      next: category => {
        this.form.patchValue({
          name: category.name,
          description: category.description ?? ''
        });
        this.imageUrl = category.imageUrl ?? '';

        this.loading = false;
      },
      error: () => {
        this.loadFailed = true;
        this.loading = false;
      }
    });
  }

  save(): void {
    if (this.saving || this.loadFailed || this.loading || this.form.invalid) {
      return;
    }

    this.saving = true;

    const request = {
      ...this.form.getRawValue(),
      imageUrl: this.imageUrl.trim() || null
    };

    this.saveError = '';
    const operation = this.categoryId ? this.categoryService.update(this.categoryId, request)
      : this.categoryService.create(request);
    operation.pipe(finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.messages?.add({ severity: 'success', summary: 'Categoria salva' });
        this.router.navigate(['/categories']);
      },
      error: error => this.saveError = error.error?.messages?.[0] ?? 'Não foi possível salvar a categoria.',
    });
  }

  cancel(): void {
    this.router.navigate(['/categories']);
  }
}