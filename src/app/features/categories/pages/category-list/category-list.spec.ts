import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { throwError } from 'rxjs';
import { CategoryService } from '../../services/category.service';
import { CategoryList } from './category-list';

describe('CategoryList', () => {
  it('shows the reason why a linked category cannot be inactivated', () => {
    const categories = jasmine.createSpyObj<CategoryService>('CategoryService', ['delete', 'findAll']);
    const confirmation = jasmine.createSpyObj<ConfirmationService>('ConfirmationService', ['confirm']);
    const messages = jasmine.createSpyObj<MessageService>('MessageService', ['add']);
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    const message = 'Não é possível inativar a categoria porque ela possui produtos vinculados.';
    categories.delete.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { messages: [message] },
    })));

    new CategoryList(categories, router, confirmation, messages).deleteCategory(42);
    confirmation.confirm.calls.mostRecent().args[0].accept?.();

    expect(categories.delete).toHaveBeenCalledOnceWith(42);
    expect(messages.add).toHaveBeenCalledOnceWith(jasmine.objectContaining({ severity: 'error', detail: message }));
    expect(categories.findAll).not.toHaveBeenCalled();
  });
});
