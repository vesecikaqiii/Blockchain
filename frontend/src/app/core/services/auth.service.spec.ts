import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('starts unauthenticated', () => {
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.token).toBeNull();
  });

  it('stores the token returned by the development auth endpoint', () => {
    const payload = { userId: 'alice', walletAddress: '0x'.padEnd(42, 'a') };

    service.login(payload).subscribe();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/api/auth/token`);
    expect(request.request.method).toBe('POST');
    request.flush({ accessToken: 'token-123', expiresInMinutes: 60 });

    expect(service.token).toBe('token-123');
    expect(service.isAuthenticated()).toBeTrue();
    expect(service.currentUser()?.userId).toBe('alice');
  });

  it('clears state on logout', () => {
    service.login({ userId: 'alice', walletAddress: '0x'.padEnd(42, 'a') }).subscribe();
    httpMock
      .expectOne(`${environment.apiBaseUrl}/api/auth/token`)
      .flush({ accessToken: 'token-123', expiresInMinutes: 60 });

    service.logout();

    expect(service.isAuthenticated()).toBeFalse();
    expect(service.currentUser()).toBeNull();
  });
});
