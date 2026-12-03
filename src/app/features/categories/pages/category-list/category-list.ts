import { finalize } from 'rxjs';
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { Category, CategoryService } from '../../services/category.service';
import { ConfirmationService, MessageService } from 'primeng/api';

@Component({
  selector: 'app-category-list',
  imports: [TableModule, ButtonModule],
  templateUrl: './category-list.html',
  styleUrl: './category-list.scss',
})
export class CategoryList implements OnInit {
  categories: Category[] = [];
  loading = true;
  deletingId: number | null = null;
  loadFailed = false;

  constructor(
    private readonly categoryService: CategoryService,
    private readonly router: Router,
    private readonly confirmationService: ConfirmationService,
    private readonly messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading = true;
    this.loadFailed = false;

    this.categoryService.findAll().subscribe({
      next: (categories) => {
        this.categories = categories;
        this.loading = false;
      },
      error: (error) => {
        this.loadFailed = true;
        this.loading = false;
      },
    });
  }

  newCategory(): void {
    this.router.navigate(['/categories/new']);
  }

  editCategory(id: number): void {
    this.router.navigate(['/categories', id, 'edit']);
  }

  deleteCategory(id: number): void {
    if (this.deletingId !== null) return;
    this.confirmationService.confirm({
      header: 'Inativar categoria',
      message: 'Tem certeza que deseja inativar esta categoria?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Inativar',
      rejectLabel: 'Cancelar',

      accept: () => {
        if (this.deletingId !== null) return;
        this.deletingId = id;
        this.categoryService.delete(id).pipe(finalize(() => this.deletingId = null)).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Categoria inativada',
            });

            this.loadCategories();
          },
          error: (error) => {
            this.messageService.add({
              severity: 'error',
              summary: 'Falha ao inativar categoria',
              detail: error.status === 409
                ? error.error?.messages?.[0] ?? 'A categoria possui produtos vinculados.'
                : 'Não foi possível inativar a categoria.',
            });
          },
        });
      },
    });
  }
}
