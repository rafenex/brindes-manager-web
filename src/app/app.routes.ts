import { PublicHome } from './features/public/public-home';
import { PrivacyPolicy } from './features/public/privacy-policy';
import { TermsOfService } from './features/public/terms-of-service';
import { QuoteList } from './features/quotes/pages/quote-list/quote-list';
import { CatalogList } from './features/catalog/pages/catalog-list/catalog-list';
import { Routes } from '@angular/router';

import { authGuard } from './core/auth/auth.guard';

import { MainLayout } from './layout/main-layout/main-layout';

import { Login } from './features/auth/pages/login/login';
import { Dashboard } from './features/dashboard/pages/dashboard/dashboard';
import { CustomerList } from './features/customers/pages/customer-list/customer-list';
import { CustomerForm } from './features/customers/pages/customer-form/customer-form';
import { CategoryList } from './features/categories/pages/category-list/category-list';
import { CategoryForm } from './features/categories/pages/category-form/category-form';
import { ProductForm } from './features/products/pages/product-form/product-form';
import { OrderList } from './features/orders/pages/order-list/order-list';
import { OrderForm } from './features/orders/pages/order-form/order-form';
import { Register } from './features/auth/pages/register/register';
import { AcceptInvitation } from './features/auth/pages/accept-invitation/accept-invitation';
import { adminGuard } from './core/auth/admin.guard';
import { superAdminGuard } from './core/auth/super-admin.guard';
import { SystemAdmin } from './features/system-admin/pages/system-admin/system-admin';
import { UserForm } from './features/users/pages/user-form/user-form';
import { UserList } from './features/users/pages/user-list/user-list';
import { CompanySettings } from './features/company/pages/company-settings/company-settings';
import { MySitePage } from './features/my-site/pages/my-site/my-site';
import { SupplierList } from './features/suppliers/pages/supplier-list/supplier-list';
import { SupplierForm } from './features/suppliers/pages/supplier-form/supplier-form';

import { Integrations } from './features/integrations/integrations';
import { NotificationList } from './features/notifications/pages/notification-list/notification-list';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: PublicHome,
  },
  {
    path: 'privacidade',
    component: PrivacyPolicy,
  },
  {
    path: 'termos',
    component: TermsOfService,
  },
  {
    path: 'esqueci-senha',
    loadComponent: () => import('./features/auth/pages/password-reset/password-reset').then(m => m.PasswordReset),
  },
  {
    path: 'redefinir-senha',
    data: { reset: true },
    loadComponent: () => import('./features/auth/pages/password-reset/password-reset').then(m => m.PasswordReset),
  },
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'register',
    component: Register,
  },
  {
    path: 'convite/:token',
    component: AcceptInvitation,
  },
  {
    path: '',
    component: MainLayout,
    canActivate: [authGuard],
    children: [
      {
        path: 'system-admin',
        component: SystemAdmin,
        canActivate: [superAdminGuard],
      },
      {
        path: 'company',
        component: CompanySettings,
        canActivate: [adminGuard],
      },
      {
        path: 'my-site',
        component: MySitePage,
        canActivate: [adminGuard],
      },
      {
        path: 'users/new',
        component: UserForm,
        canActivate: [adminGuard],
      },
      {
        path: 'users/:id/edit',
        component: UserForm,
        canActivate: [adminGuard],
      },
      {
        path: 'users',
        component: UserList,
        canActivate: [adminGuard],
      },
      {
        path: 'integrations',
        component: Integrations,
        canActivate: [adminGuard],
      },
      {
        path: 'dashboard',
        component: Dashboard,
      },
      {
        path: 'notifications',
        component: NotificationList,
      },
      {
        path: 'customers/new',
        component: CustomerForm,
      },
      {
        path: 'customers/:id/edit',
        component: CustomerForm,
      },
      {
        path: 'customers',
        component: CustomerList,
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
      {
        path: 'suppliers/new',
        component: SupplierForm,
      },
      {
        path: 'suppliers/:id/edit',
        component: SupplierForm,
      },
      {
        path: 'suppliers/:id',
        component: SupplierForm,
        data: { readOnly: true },
      },
      {
        path: 'suppliers',
        component: SupplierList,
      },
      {
        path: 'categories/new',
        component: CategoryForm,
      },
      {
        path: 'categories/:id/edit',
        component: CategoryForm,
      },
      {
        path: 'categories',
        component: CategoryList,
      },
      {
        path: 'xbz-catalog',
        redirectTo: 'products',
        pathMatch: 'full',
      },
      {
        path: 'products/new',
        component: ProductForm,
          canActivate: [adminGuard],
      },
      {
        path: 'products/:id/edit',
        component: ProductForm,
          canActivate: [adminGuard],
      },
      {
        path: 'products',
        component: CatalogList,
      },
      {
        path: 'quotes',
        component: QuoteList,
      },
      {
        path: 'orders/imports',
        redirectTo: 'quotes',
        pathMatch: 'full',
      },
      {
        path: 'orders/new',
        component: OrderForm,
      },
      {
        path: 'orders/:id/edit',
        component: OrderForm,
      },
      {
        path: 'orders',
        component: OrderList,
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
