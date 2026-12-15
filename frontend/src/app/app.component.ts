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
      <div class="header-inner">
        <a class="brand" routerLink="/dashboard" aria-label="Ledger home">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M16 3.5 26 7v8.1c0 6.1-4.1 10.7-10 13.4-5.9-2.7-10-7.3-10-13.4V7l10-3.5Z" stroke="currentColor" stroke-width="1.7" />
              <path d="m11.5 15.8 3.1 3.1 6.2-6.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="brand-copy">
            <strong>Ledger</strong>
            <small>DOCUMENT TRUST · {{ network }}</small>
          </span>
        </a>

        <nav *ngIf="auth.isAuthenticated()" aria-label="Main navigation">
          <a routerLink="/dashboard" routerLinkActive="active">Overview</a>
          <a routerLink="/documents" routerLinkActive="active">Documents</a>
          <a routerLink="/documents/register" routerLinkActive="active">Register</a>
          <a routerLink="/approvals" routerLinkActive="active">Approvals</a>
        </nav>

        <div class="session" *ngIf="auth.isAuthenticated(); else signedOut">
          <span class="avatar" aria-hidden="true">{{ auth.currentUser()?.userId?.slice(0, 1) }}</span>
          <span class="user">
            {{ auth.currentUser()?.userId }}
            <small class="hash">{{ auth.currentUser()?.walletAddress }}</small>
          </span>
          <button type="button" class="btn-secondary" (click)="logout()">Sign out</button>
        </div>
        <ng-template #signedOut>
          <a class="btn-secondary signin" routerLink="/login">Sign in</a>
        </ng-template>
      </div>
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
        padding: 10px 14px;
        border-radius: 10px;
        z-index: 100;
        box-shadow: var(--shadow);
      }

      .app-header {
        position: sticky;
        top: 0;
        z-index: 20;
        border-bottom: 1px solid rgba(221, 230, 221, 0.8);
        background: rgba(255, 255, 255, 0.9);
        backdrop-filter: blur(18px);
      }

      .header-inner {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 24px;
        width: min(100% - 48px, 1360px);
        min-height: 78px;
        margin: 0 auto;
      }

      .brand {
        display: inline-flex;
        align-items: center;
        gap: 11px;
        width: fit-content;
        color: var(--color-text);
        text-decoration: none;
      }

      .brand-mark {
        display: grid;
        width: 42px;
        height: 42px;
        place-items: center;
        color: #fff;
        border-radius: 14px;
        background: linear-gradient(145deg, #388e70, #1d604a);
        box-shadow: 0 6px 14px rgba(36, 111, 83, 0.2);
      }

      .brand-mark svg {
        width: 27px;
        height: 27px;
      }

      .brand-copy strong {
        display: block;
        font-size: 1.06rem;
        letter-spacing: -0.03em;
      }

      .brand-copy small {
        display: block;
        margin-top: 2px;
        color: var(--color-muted);
        font-size: 0.61rem;
        font-weight: 700;
        letter-spacing: 0.095em;
      }

      nav {
        display: flex;
        align-items: center;
        gap: 3px;
        padding: 5px;
        border: 1px solid #edf1ec;
        border-radius: 14px;
        background: #f7f9f6;
      }

      nav a {
        padding: 8px 13px;
        border-radius: 10px;
        text-decoration: none;
        color: var(--color-muted);
        font-size: 0.88rem;
        font-weight: 600;
        transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
      }

      nav a.active,
      nav a:hover {
        color: var(--color-accent-dark);
        background: #fff;
        box-shadow: 0 2px 7px rgba(28, 54, 39, 0.08);
      }

      .session {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
      }

      .avatar {
        display: grid;
        width: 36px;
        height: 36px;
        place-items: center;
        border-radius: 50%;
        background: #e5f1e8;
        color: var(--color-accent-dark);
        font-size: 0.9rem;
        font-weight: 700;
        text-transform: uppercase;
      }

      .user {
        display: flex;
        flex-direction: column;
        max-width: 160px;
        font-size: 0.84rem;
        font-weight: 650;
      }

      .user .hash {
        overflow: hidden;
        color: var(--color-muted);
        font-size: 0.69rem;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .signin {
        grid-column: -2;
        justify-self: end;
        text-decoration: none;
      }

      .app-main {
        flex: 1;
        width: 100%;
        max-width: 1360px;
        margin: 0 auto;
        padding: 38px 32px 52px;
      }

      .app-footer {
        padding: 20px 24px;
        color: var(--color-muted);
        font-size: 0.78rem;
        text-align: center;
        border-top: 1px solid rgba(221, 230, 221, 0.8);
        background: rgba(255, 255, 255, 0.72);
      }

      @media (max-width: 980px) {
        .header-inner {
          grid-template-columns: 1fr auto;
          gap: 12px;
          padding: 12px 0;
        }

        nav {
          grid-column: 1 / -1;
          grid-row: 2;
          justify-content: center;
          width: 100%;
        }
      }

      @media (max-width: 600px) {
        .header-inner {
          width: calc(100% - 28px);
          gap: 10px;
        }

        .brand-mark {
          width: 38px;
          height: 38px;
        }

        .brand-copy small {
          font-size: 0.54rem;
        }

        .user,
        .avatar {
          display: none;
        }

        .session {
          gap: 6px;
        }

        .session button {
          padding: 8px 10px;
          font-size: 0.78rem;
        }

        nav {
          justify-content: flex-start;
          overflow-x: auto;
        }

        nav a {
          padding: 8px 10px;
          font-size: 0.8rem;
          white-space: nowrap;
        }

        .app-main {
          padding: 26px 16px 36px;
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
