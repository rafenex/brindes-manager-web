import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';

import { AuthService } from './auth.service';
import { superAdminGuard } from './super-admin.guard';

describe('superAdminGuard', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  const dashboardTree = {} as UrlTree;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['isSuperAdmin']);
    router = jasmine.createSpyObj<Router>('Router', ['createUrlTree']);
    router.createUrlTree.and.returnValue(dashboardTree);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
      ],
    });
  });

  it('allows SUPER_ADMIN and blocks ADMIN/USER', () => {
    auth.isSuperAdmin.and.returnValue(true);
    const allowed = TestBed.runInInjectionContext(() =>
      superAdminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    expect(allowed).toBeTrue();

    auth.isSuperAdmin.and.returnValue(false);
    const denied = TestBed.runInInjectionContext(() =>
      superAdminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    expect(denied).toBe(dashboardTree);
  });
});
