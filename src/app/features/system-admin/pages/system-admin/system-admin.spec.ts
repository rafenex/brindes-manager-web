import { FormBuilder } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { SystemAdminService, SystemCompany } from '../../services/system-admin.service';
import { SystemAdmin } from './system-admin';

describe('SystemAdmin', () => {
  const company: SystemCompany = {
    id: 1,
    name: 'Empresa Teste',
    userCount: 2,
    pendingAdminInvites: 1,
    createdAt: '2026-12-05T19:00:00',
  };

  let service: jasmine.SpyObj<SystemAdminService>;
  let component: SystemAdmin;

  beforeEach(() => {
    service = jasmine.createSpyObj<SystemAdminService>('SystemAdminService', [
      'listCompanies',
      'createCompanyAndInviteAdmin',
      'inviteAdminForCompany',
      'listAdminInvitations',
      'resendAdminInvitation',
    ]);
    service.listCompanies.and.returnValue(of([company]));
    service.listAdminInvitations.and.returnValue(of([]));
    service.createCompanyAndInviteAdmin.and.returnValue(of({
      company,
      invitation: {
        id: 5,
        email: 'admin@nova.test',
        companyId: 1,
        companyName: 'Empresa Teste',
        role: 'ADMIN',
        status: 'PENDING',
        expired: false,
        createdAt: '2026-12-05T19:00:00',
        expiresAt: '2026-12-06T19:00:00',
        acceptedAt: null,
      },
    }));

    component = new SystemAdmin(new FormBuilder(), service, new MessageService());
    component.ngOnInit();
  });

  it('loads companies and invitations on init', () => {
    expect(service.listCompanies).toHaveBeenCalledTimes(1);
    expect(service.listAdminInvitations).toHaveBeenCalledTimes(1);
    expect(component.companies).toEqual([company]);
  });

  it('creates a company and dispatches the first ADMIN invite in one action', () => {
    component.companyForm.setValue({
      companyName: 'Nova Empresa',
      companyCode: 'NOVA01',
      publicDomain: 'nova.brindes.test',
      adminEmail: 'admin@nova.test',
    });
    component.createCompanyAndInvite();

    expect(service.createCompanyAndInviteAdmin).toHaveBeenCalledOnceWith({
      companyName: 'Nova Empresa',
      companyCode: 'NOVA01',
      publicDomain: 'nova.brindes.test',
      adminEmail: 'admin@nova.test',
    });
  });
});
