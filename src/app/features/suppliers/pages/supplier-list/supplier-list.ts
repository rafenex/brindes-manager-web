import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { Supplier, SupplierService } from '../../services/supplier.service';

@Component({
  selector: 'app-supplier-list',
  imports: [ButtonModule, TableModule, RouterLink],
  templateUrl: './supplier-list.html',
  styleUrl: './supplier-list.scss',
})
export class SupplierList implements OnInit {
  private readonly service = inject(SupplierService);
  private readonly messages = inject(MessageService);
  readonly suppliers = signal<Supplier[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly changing = signal<ReadonlySet<number>>(new Set());

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.findAll().pipe(finalize(() => this.loading.set(false))).subscribe({
      next: suppliers => this.suppliers.set(suppliers),
      error: () => this.loadFailed.set(true),
    });
  }

  changeStatus(supplier: Supplier): void {
    if (supplier.integrationType !== 'MANUAL' || (supplier.active && supplier.hasProducts)
      || this.changing().has(supplier.id)) return;

    this.changing.update(ids => new Set([...ids, supplier.id]));
    this.service.updateStatus(supplier.id, !supplier.active).pipe(finalize(() => {
      this.changing.update(ids => new Set([...ids].filter(id => id !== supplier.id)));
    })).subscribe({
      next: updated => {
        this.suppliers.update(items => items.map(item => item.id === updated.id ? updated : item));
        this.messages.add({
          severity: 'success',
          summary: 'Sucesso',
          detail: updated.active ? 'Fornecedor reativado.' : 'Fornecedor desativado.',
        });
      },
      error: error => this.messages.add({
        severity: 'error',
        summary: 'Erro',
        detail: this.service.errorMessage(error, 'Não foi possível alterar a situação do fornecedor.'),
      }),
    });
  }
}
