import { Injector, runInInjectionContext } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { authInterceptor } from '../../../../core/auth/auth.interceptor';
import { HttpClient, HttpRequest, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { PasswordReset } from './password-reset';

describe('Recuperação de senha', () => {
  const token = 'a'.repeat(43);
  let post: jasmine.Spy;

  it('não anexa a sessão atual às duas operações públicas', () => {
    const injector = Injector.create({ providers: [
      { provide: AuthService, useValue: { getToken: () => 'existing' } },
      { provide: Router, useValue: {} },
    ] });
    for (const action of ['forgot-password', 'reset-password']) {
      const request = new HttpRequest('POST', '/api/auth/' + action, {});
      runInInjectionContext(injector, () => authInterceptor(request, outgoing => {
        expect(outgoing.headers.has('Authorization')).toBeFalse();
        return of(new HttpResponse());
      })).subscribe();
    }
  });

  function page(reset: boolean, fragment = '') {
    post = jasmine.createSpy('post').and.returnValue(of(null));
    const injector = Injector.create({ providers: [
      { provide: AuthService, useValue: new AuthService({ post } as unknown as HttpClient) },
      { provide: ActivatedRoute, useValue: { snapshot: { data: { reset }, fragment } } },
    ] });
    return runInInjectionContext(injector, () => new PasswordReset());
  }

  it('solicita uma vez com e-mail válido', () => {
    const form = page(false);
    form.email.setValue('inválido');
    form.submit();
    expect(post).not.toHaveBeenCalled();
    form.email.setValue('teste@example.com');
    form.submit();
    form.submit();
    expect(post).toHaveBeenCalledOnceWith('/api/auth/forgot-password', { email: 'teste@example.com' });
    expect(form.done()).toBeTrue();
  });

  it('bloqueia link incompleto', () => {
    const form = page(true, 'abc');
    form.passwords.setValue({ password: '1234', confirmPassword: '1234' });
    form.submit();
    expect(post).not.toHaveBeenCalled();
    expect(form.missingLink).toBeTrue();
  });

  for (const password of ['1234', 'Senha#2026']) {
    it('exige confirmação e apaga a senha após sucesso com ' + password.length + ' caracteres', () => {
      const form = page(true, token);
      form.passwords.setValue({ password, confirmPassword: 'outra' });
      form.submit();
      expect(post).not.toHaveBeenCalled();
      form.passwords.controls.confirmPassword.setValue(password);
      form.submit();
      expect(post).toHaveBeenCalledOnceWith('/api/auth/reset-password', { token, password, confirmPassword: password });
      expect(form.passwords.controls.password.value).toBe('');
      expect(form.done()).toBeTrue();
    });
  }

  it('exibe erro recuperável para link expirado', () => {
    const form = page(true, token);
    post.and.returnValue(throwError(() => ({ status: 400 })));
    form.passwords.setValue({ password: '1234', confirmPassword: '1234' });
    form.submit();
    expect(form.done()).toBeFalse();
    expect(form.busy()).toBeFalse();
    expect(form.error()).toContain('expirou');
  });
});
