import { finalize } from 'rxjs';
import { Component, OnInit } from '@angular/core';

import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Customer, CustomerService } from '../../services/customer.service';

@Component({
  selector: 'app-customer-list',
  imports: [TableModule, ButtonModule],
  templateUrl: './customer-list.html',
  styleUrl: './customer-list.scss',
})
export class CustomerList implements OnInit {
  customers: Customer[] = [];
  loading = true;
  deletingId: number | null = null;
  loadFailed = false;

  constructor(
    private readonly customerService: CustomerService,
    private readonly router: Router,
    private readonly confirmationService: ConfirmationService,
    private readonly messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.loadCustomers();
  }

  newCustomer(): void {
    this.router.navigate(['/customers/new']);
  }

  loadCustomers(): void {
    this.loading = true;
    this.loadFailed = false;

    this.customerService.findAll().subscribe({
      next: (customers) => {
        this.customers = customers;
        this.loading = false;
      },
      error: (error) => {
        this.loadFailed = true;
        this.loading = false;
      },
    });
  }

  editCustomer(id: number): void {
    this.router.navigate(['/customers', id, 'edit']);
  }

  deleteCustomer(id: number): void {
    if (this.deletingId !== null) return;
    this.confirmationService.confirm({
      header: 'Excluir cliente',
      message: 'Tem certeza que deseja excluir este cliente?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',

      accept: () => {
        if (this.deletingId !== null) return;
        this.deletingId = id;
        this.customerService.delete(id).pipe(finalize(() => this.deletingId = null)).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Cliente excluído',
            });

            this.loadCustomers();
          },
          error: (error) => {
            console.error('Erro ao excluir cliente:', error);

            this.messageService.add({
              severity: 'error',
              summary: 'Falha ao excluir cliente',
              detail: 'Não foi possível excluir o cliente.',
            });
          },
        });
      },
    });
  }
}
