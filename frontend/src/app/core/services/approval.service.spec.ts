import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApprovalService } from './approval.service';
import { environment } from '../../../environments/environment';
import { ApprovalRequestDto, ApprovalRequestStatus } from '../models/api-models';

describe('ApprovalService', () => {
  let service: ApprovalService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    service = TestBed.inject(ApprovalService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts only the transaction hash to the confirmation endpoint', () => {
    const approvalId = '11111111-1111-1111-1111-111111111111';
    const transactionHash = `0x${'a'.repeat(64)}`;
    let received: ApprovalRequestDto | undefined;

    service.confirmDecision(approvalId, { transactionHash }).subscribe(result => (received = result));

    const request = http.expectOne(
      `${environment.apiBaseUrl}/api/approvals/${approvalId}/decisions/confirm`
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ transactionHash });

    request.flush({ id: approvalId, status: ApprovalRequestStatus.Pending, decisions: [] });
    expect(received?.status).toBe(ApprovalRequestStatus.Pending);
  });

  it('allows retrying synchronization with the same transaction hash', () => {
    const approvalId = '22222222-2222-2222-2222-222222222222';
    const transactionHash = `0x${'b'.repeat(64)}`;

    service.confirmDecision(approvalId, { transactionHash }).subscribe({ error: () => undefined });
    http
      .expectOne(`${environment.apiBaseUrl}/api/approvals/${approvalId}/decisions/confirm`)
      .flush('sync failed', { status: 500, statusText: 'Server Error' });

    service.confirmDecision(approvalId, { transactionHash }).subscribe();
    const retry = http.expectOne(
      `${environment.apiBaseUrl}/api/approvals/${approvalId}/decisions/confirm`
    );

    expect(retry.request.body).toEqual({ transactionHash });
    retry.flush({ id: approvalId, status: ApprovalRequestStatus.Approved, decisions: [] });
  });
});
