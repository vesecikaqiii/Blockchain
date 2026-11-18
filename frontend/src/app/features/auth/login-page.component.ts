import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertComponent } from '../../shared/components/alert.component';
import { LoadingIndicatorComponent } from '../../shared/components/loading-indicator.component';
import { AuthService } from '../../core/services/auth.service';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, AlertComponent, LoadingIndicatorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="login-layout">
      <section class="card">
        <h1>Sign in</h1>
        <p class="hint">
          Authentication uses the backend development endpoint
          <code>POST /api/auth/token</code>, which issues a JWT from the user id and wallet address
          you provide.
        </p>

        <app-alert
          type="info"
          message="Development-only authentication: the issued token does NOT prove ownership of the Ethereum wallet address. No private key is entered or stored in the browser. This endpoint is disabled outside the backend Development environment."
        ></app-alert>

        <app-alert type="error" [message]="error()"></app-alert>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="form-field">
            <label for="userId">User id</label>
            <input id="userId" formControlName="userId" autocomplete="username" required />
            @if (form.controls.userId.touched && form.controls.userId.invalid) {
              <span class="field-error">A user id is required.</span>
            }
          </div>

          <div class="form-field">
            <label for="walletAddress">Ethereum wallet address</label>
            <input
              id="walletAddress"
              formControlName="walletAddress"
              placeholder="0x..."
              aria-describedby="walletHelp"
              required
            />
            <span id="walletHelp" class="hint">
              Must be a 42-character hex address (0x + 40 hex characters). Use an approver address
              from the Hardhat demo accounts to exercise the approval workflow.
            </span>
            @if (form.controls.walletAddress.touched && form.controls.walletAddress.invalid) {
              <span class="field-error">Enter a valid 0x-prefixed 40 hex character address.</span>
            }
          </div>

          @if (loading()) {
            <app-loading-indicator message="Requesting development token…"></app-loading-indicator>
          }

          <button type="submit" class="btn-primary" [disabled]="loading()">Sign in</button>
        </form>
      </section>
    </div>
  `,
  styles: [
    `
      .login-layout {
        max-width: 560px;
        margin: 24px auto;
      }

      code {
        font-family: 'Cascadia Mono', Consolas, monospace;
      }
    `
  ]
})
export class LoginPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    userId: ['', [Validators.required, Validators.maxLength(128)]],
    walletAddress: ['', [Validators.required, Validators.pattern(/^0x[a-fA-F0-9]{40}$/)]]
  });

  submit(): void {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard';
        void this.router.navigateByUrl(returnUrl);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(extractErrorMessage(err));
      }
    });
  }
}
