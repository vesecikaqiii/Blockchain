import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgIf } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NgIf, RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#main-content">Skip to main content</a>

    <header class="app-header">
      <div class="brand">
        <span class="logo" aria-hidden="true">&#9939;</span>
        <div>
          <strong>Document Notarization</strong>
          <small>{{ network }}</small>
        </div>
      </div>

      <nav *ngIf="auth.isAuthenticated()" aria-label="Main navigation">
        <a routerLink="/dashboard" routerLinkActive="active">Dashboard</a>
        <a routerLink="/documents" routerLinkActive="active">Documents</a>
        <a routerLink="/documents/register" routerLinkActive="active">Register</a>
        <a routerLink="/approvals" routerLinkActive="active">Approvals</a>
      </nav>

      <div class="session" *ngIf="auth.isAuthenticated(); else signedOut">
        <span class="user">
          {{ auth.currentUser()?.userId }}
          <small class="hash">{{ auth.currentUser()?.walletAddress }}</small>
        </span>
        <button type="button" class="btn-secondary" (click)="logout()">Sign out</button>
      </div>
      <ng-template #signedOut>
        <a class="btn-secondary signin" routerLink="/login">Sign in</a>
      </ng-template>
    </header>

    <main id="main-content" class="app-main">
      <router-outlet></router-outlet>
    </main>

    <footer class="app-footer">
      Document contents remain off-chain in secure backend storage. Only SHA-256 hashes and
      approval records are submitted to the blockchain.
    </footer>
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        min-height: 100vh;
      }

      .skip-link {
        position: absolute;
        left: -999px;
      }

      .skip-link:focus {
        left: 12px;
        top: 12px;
        background: #fff;
        padding: 8px 12px;
        border-radius: 8px;
        z-index: 100;
      }

      .app-header {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        justify-content: space-between;
        padding: 12px 24px;
        background: var(--color-surface);
        border-bottom: 1px solid var(--color-border);
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .brand small {
        display: block;
        color: var(--color-muted);
        font-size: 0.75rem;
      }

      .logo {
        font-size: 1.4rem;
        color: var(--color-accent);
      }

      nav {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }

      nav a {
        padding: 8px 12px;
        border-radius: 8px;
        text-decoration: none;
        color: var(--color-muted);
        font-weight: 600;
      }

      nav a.active,
      nav a:hover {
        background: #e0ecff;
        color: var(--color-accent-dark);
      }

      .session {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .user {
        display: flex;
        flex-direction: column;
        font-size: 0.85rem;
        font-weight: 600;
      }

      .signin {
        text-decoration: none;
        padding: 9px 14px;
        border: 1px solid var(--color-border);
        border-radius: 8px;
        color: var(--color-text);
        font-weight: 600;
      }

      .app-main {
        flex: 1;
        width: 100%;
        max-width: 1180px;
        margin: 0 auto;
        padding: 24px;
      }

      .app-footer {
        padding: 16px 24px;
        color: var(--color-muted);
        font-size: 0.82rem;
        border-top: 1px solid var(--color-border);
        background: var(--color-surface);
      }

      @media (max-width: 720px) {
        .app-header {
          padding: 12px 16px;
        }

        .app-main {
          padding: 16px;
        }
      }
    `
  ]
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly network = environment.blockchainNetwork;

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
