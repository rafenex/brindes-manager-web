import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService, InvitationMetadata } from '../../../../core/auth/auth.service';
import { AcceptInvitation } from './accept-invitation';

describe('AcceptInvitation', () => {
  const metadata: InvitationMetadata = {
    email: 'novo@empresa.test',
    companyName: 'Empresa Alpha',
    role: 'USER',
    expiresAt: '2026-12-06T20:00:00',
  };

  let auth: jasmine.SpyObj<AuthService>;
  let component: AcceptInvitation;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['getInvitation', 'acceptInvitation']);
    auth.getInvitation.and.returnValue(of(metadata));
    auth.acceptInvitation.and.returnValue(of({
      userId: 10,
      name: 'Maria Silva',
      email: metadata.email,
      role: 'USER',
      companyName: metadata.companyName,
    }));

    const route = { snapshot: { paramMap: convertToParamMap({ token: 'tok-123' }) } } as ActivatedRoute;
    component = new AcceptInvitation(new FormBuilder(), route, auth);
    component.ngOnInit();
  });

  it('loads invitation metadata and rejects non-4-digit or mismatched passwords', () => {
    expect(component.invitation).toEqual(metadata);
    expect(component.roleLabel).toBe('Usuário');

    component.form.setValue({ name: 'Maria Silva', password: '12ab', confirmPassword: '12ab' });
    expect(component.form.invalid).toBeTrue();

    component.form.setValue({ name: 'Maria Silva', password: '123456', confirmPassword: '123456' });
    expect(component.form.invalid).toBeTrue();

    component.form.setValue({ name: 'Maria Silva', password: '1234', confirmPassword: '4321' });
    expect(component.form.hasError('passwordMismatch')).toBeTrue();

    component.concluirCadastro();
    expect(auth.acceptInvitation).not.toHaveBeenCalled();
  });

  it('submits valid 4-digit numeric password with matching confirmation', () => {
    component.form.setValue({ name: 'Maria Silva', password: '2468', confirmPassword: '2468' });
    expect(component.form.valid).toBeTrue();

    component.concluirCadastro();
    expect(auth.acceptInvitation).toHaveBeenCalledOnceWith('tok-123', {
      name: 'Maria Silva',
      password: '2468',
      confirmPassword: '2468',
    });
    expect(component.completed).toBeTrue();
  });

  it('shows clear error when invitation token is invalid or expired', () => {
    auth.getInvitation.and.returnValue(throwError(() => ({ error: { messages: ['Este convite expirou.'] } })));
    const route = { snapshot: { paramMap: convertToParamMap({ token: 'expired-tok' }) } } as ActivatedRoute;
    const expiredComponent = new AcceptInvitation(new FormBuilder(), route, auth);
    expiredComponent.ngOnInit();

    expect(expiredComponent.invitation).toBeNull();
    expect(expiredComponent.loadError).toBe('Este convite expirou.');
  });
});
