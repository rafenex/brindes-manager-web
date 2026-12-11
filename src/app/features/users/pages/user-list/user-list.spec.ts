import { Router } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { User, UserService } from '../../services/user.service';
import { UserList } from './user-list';

describe('UserList', () => {
  const self: User = { id: 1, name: 'Admin', email: 'admin@example.test', role: 'ADMIN', active: true };
  const peer: User = { ...self, id: 2, name: 'Outro admin', email: 'peer@example.test' };
  let users: jasmine.SpyObj<UserService>;
  let auth: jasmine.SpyObj<AuthService>;
  let confirmation: jasmine.SpyObj<ConfirmationService>;
  let list: UserList;

  beforeEach(() => {
    users = jasmine.createSpyObj('UserService', ['findAll', 'delete', 'listInvitations', 'inviteUser', 'resendInvitation']);
    auth = jasmine.createSpyObj('AuthService', ['isAdmin', 'isSuperAdmin', 'getUserId']);
    confirmation = jasmine.createSpyObj('ConfirmationService', ['confirm']);
    auth.isAdmin.and.returnValue(true);
    auth.isSuperAdmin.and.returnValue(false);
    auth.getUserId.and.returnValue(self.id);
    users.findAll.and.returnValue(of([self]));
    users.delete.and.returnValue(of(undefined));
    users.listInvitations.and.returnValue(of([]));
    list = new UserList(users, jasmine.createSpyObj<Router>('Router', ['navigate']), auth, confirmation, new MessageService());
    list.users = [self, peer];
  });

  it('offers actions for another admin in the list and hides actions for self or a non-admin session', () => {
    expect(list.canManage(self)).toBeFalse();
    expect(list.canManage(peer)).toBeTrue();
    auth.isAdmin.and.returnValue(false);
    expect(list.canManage(peer)).toBeFalse();
  });

  it('does not send a deletion if permission is lost while confirmation is open', () => {
    list.deleteUser(peer);
    auth.isAdmin.and.returnValue(false);
    confirmation.confirm.calls.mostRecent().args[0].accept?.();
    expect(users.delete).not.toHaveBeenCalled();
  });

  it('identifies the account and reloads the list only after confirmation', () => {
    list.deleteUser(self);
    expect(confirmation.confirm).not.toHaveBeenCalled();

    list.deleteUser(peer);
    const dialog: Confirmation = confirmation.confirm.calls.mostRecent().args[0];
    expect(dialog.message).toContain(peer.email);
    expect(users.delete).not.toHaveBeenCalled();
    expect(list.users).toEqual([self, peer]);

    dialog.accept?.();
    expect(users.delete).toHaveBeenCalledOnceWith(peer.id);
    expect(users.findAll).toHaveBeenCalledTimes(1);
    expect(list.users).toEqual([self]);
  });

  it('prevents ADMIN from managing SUPER_ADMIN accounts and invites common users by email only', () => {
    const superAdmin: User = { id: 99, name: 'Dono', email: 'dvr.rafa@gmail.com', role: 'SUPER_ADMIN', active: true };
    expect(list.canManage(superAdmin)).toBeFalse();

    users.inviteUser.and.returnValue(of({
      id: 7,
      email: 'novo@empresa.test',
      companyId: 1,
      companyName: 'Empresa',
      role: 'USER',
      status: 'PENDING',
      expired: false,
      createdAt: '2026-12-05T20:00:00',
      expiresAt: '2026-12-06T20:00:00',
      acceptedAt: null,
    }));

    list.inviteEmail.setValue('novo@empresa.test');
    list.inviteUser();
    expect(users.inviteUser).toHaveBeenCalledOnceWith('novo@empresa.test');
  });
});
