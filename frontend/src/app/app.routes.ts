import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () =>
      import('./features/auth/login-page.component').then(m => m.LoginPageComponent)
  },
  {
    path: 'dashboard',
    title: 'Dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/dashboard/dashboard-page.component').then(m => m.DashboardPageComponent)
  },
  {
    path: 'documents',
    title: 'Documents',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/documents/documents-page.component').then(m => m.DocumentsPageComponent)
  },
  {
    path: 'documents/register',
    title: 'Register document',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/documents/register-document-page.component').then(
        m => m.RegisterDocumentPageComponent
      )
  },
  {
    path: 'documents/:id',
    title: 'Document details',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/documents/document-details-page.component').then(
        m => m.DocumentDetailsPageComponent
      )
  },
  {
    path: 'approvals',
    title: 'Approvals',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/approvals/approvals-page.component').then(m => m.ApprovalsPageComponent)
  },
  {
    path: 'approvals/:id',
    title: 'Approval details',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/approvals/approval-details-page.component').then(
        m => m.ApprovalDetailsPageComponent
      )
  },
  { path: '**', redirectTo: 'dashboard' }
];
