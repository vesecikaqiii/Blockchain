import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenRequestPayload, TokenResponse } from '../models/api-models';

const TOKEN_KEY = 'dn.accessToken';
const USER_KEY = 'dn.user';

export interface AuthenticatedUser {
  userId: string;
  walletAddress: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenSignal = signal<string | null>(this.readToken());
  private readonly userSignal = signal<AuthenticatedUser | null>(this.readUser());

  readonly currentUser = computed(() => this.userSignal());
  readonly isAuthenticated = computed(() => this.tokenSignal() !== null);

  get token(): string | null {
    return this.tokenSignal();
  }

  login(payload: TokenRequestPayload): Observable<TokenResponse> {
    return this.http
      .post<TokenResponse>(`${environment.apiBaseUrl}/api/auth/token`, payload)
      .pipe(
        tap(response => {
          sessionStorage.setItem(TOKEN_KEY, response.accessToken);
          sessionStorage.setItem(USER_KEY, JSON.stringify(payload));
          this.tokenSignal.set(response.accessToken);
          this.userSignal.set({ userId: payload.userId, walletAddress: payload.walletAddress });
        })
      );
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    this.tokenSignal.set(null);
    this.userSignal.set(null);
  }

  private readToken(): string | null {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  private readUser(): AuthenticatedUser | null {
    const raw = sessionStorage.getItem(USER_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as AuthenticatedUser;
    } catch {
      return null;
    }
  }
}
